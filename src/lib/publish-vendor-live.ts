/**
 * Publish bridge: onboarding profile → public listing + Prisma booking vendor.
 * Listing writes always go through DATABASE_URL (see vendor-data rules).
 */
import { prisma } from "@/lib/db";
import {
  getCalendarClasses,
  getClassTypes,
  listPublishedVendorProfiles,
  type VendorCalendarClass,
  type VendorClassType,
  type VendorProfile,
} from "@/lib/onboarding-db";
import {
  buildListingPatch,
  buildPrismaVendorData,
  calendarClassesToSessions,
  isSlugAllowedForPublishLiveSync,
  parsePublishLiveSlugAllowlist,
  type SessionScaffoldInput,
} from "@/lib/publish-vendor-live-map";
import {
  revalidateInstructorSchedulePaths,
  revalidatePublishedVendorPaths,
} from "@/lib/publish-vendor-revalidate";
import { resolveCountyContact } from "@/lib/county-contacts";
import { ensureVanitySlugForProfile } from "@/lib/vanity-assign";
import {
  findCarryClassSourceRowsForSlug,
  getVendorBySlug,
  updateCarryClassVendorListingRows,
} from "@/lib/vendors-db";

export {
  acceptsBookingsFromStripe,
  buildListingPatch,
  buildPrismaVendorData,
  calendarClassesToSessions,
  deriveClassPricing,
  isSlugAllowedForPublishLiveSync,
  listingWebsiteOrNull,
  parsePublishLiveSlugAllowlist,
} from "@/lib/publish-vendor-live-map";
export type {
  BookableClassType,
  CarryClassListingPublishPatch,
  DerivedClassPricing,
  PrismaVendorPublishData,
  SessionScaffoldInput,
} from "@/lib/publish-vendor-live-map";

function sessionMatchKey(startsAt: Date, classType: string): string {
  return `${startsAt.getTime()}|${classType}`;
}

async function upsertClassSessionsForVendor(
  vendorId: string,
  sessions: SessionScaffoldInput[]
): Promise<{ created: number; updated: number; removed: number }> {
  let created = 0;
  let updated = 0;
  let removed = 0;

  const keepKeys = new Set(
    sessions.map((s) => sessionMatchKey(s.startsAt, s.classType))
  );

  for (const session of sessions) {
    const existing = await prisma.classSession.findFirst({
      where: {
        vendorId,
        startsAt: session.startsAt,
        classType: session.classType,
      },
      select: { id: true },
    });

    if (existing) {
      await prisma.classSession.update({
        where: { id: existing.id },
        data: {
          endsAt: session.endsAt,
          title: session.title,
          priceCents: session.priceCents,
          capacity: session.capacity,
          dayIndex: session.dayIndex ?? null,
          timezone: "America/Los_Angeles",
        },
      });
      updated += 1;
    } else {
      await prisma.classSession.create({
        data: {
          vendorId,
          startsAt: session.startsAt,
          endsAt: session.endsAt,
          title: session.title,
          classType: session.classType,
          priceCents: session.priceCents,
          capacity: session.capacity,
          dayIndex: session.dayIndex ?? null,
          enrolled: 0,
          timezone: "America/Los_Angeles",
        },
      });
      created += 1;
    }
  }

  // Drop future sessions that left the active calendar and have no bookings.
  const now = new Date();
  const existingFuture = await prisma.classSession.findMany({
    where: { vendorId, startsAt: { gt: now } },
    select: {
      id: true,
      startsAt: true,
      classType: true,
      enrolled: true,
      _count: { select: { bookings: true, bookingSessions: true } },
    },
  });
  for (const row of existingFuture) {
    if (keepKeys.has(sessionMatchKey(row.startsAt, row.classType))) continue;
    if (row.enrolled > 0 || row._count.bookings > 0 || row._count.bookingSessions > 0) {
      continue;
    }
    await prisma.classSession.delete({ where: { id: row.id } });
    removed += 1;
  }

  return { created, updated, removed };
}

export type PublishLiveResult = {
  slug: string;
  /** True when allowlist blocked listing/Prisma/session writes. */
  skipped: boolean;
  listingRowsUpdated: number;
  prismaVendorId: string | null;
  sessionsCreated: number;
  sessionsUpdated: number;
  sessionsRemoved: number;
  /** Short link segment when assigned (e.g. mcbride). */
  vanitySlug: string | null;
};

/**
 * Sync a claimed onboarding vendor into the public directory + booking system.
 * Does not set onboarding `is_published` — caller does that after success
 * (including when live sync is skipped by the slug allowlist).
 */
export async function syncPublishedVendorToLive(input: {
  profile: VendorProfile;
  classTypes: VendorClassType[];
  calendarClasses: VendorCalendarClass[];
}): Promise<PublishLiveResult> {
  const slug = input.profile.slug?.trim();
  if (!slug) {
    throw new Error("Cannot publish without a claimed listing slug.");
  }

  const allowlist = parsePublishLiveSlugAllowlist();
  if (allowlist !== null) {
    console.warn(
      `[publish-vendor-live] ⚠ PUBLISH_LIVE_SLUG_ALLOWLIST is ACTIVE (${allowlist.length} slug(s): ${allowlist.join(", ")}). NOT full go-live — clear this env to sync every publish.`
    );
    if (!isSlugAllowedForPublishLiveSync(slug, allowlist)) {
      console.warn(
        `[publish-vendor-live] Skipping live sync for slug "${slug}" (not on allowlist). Caller may still set onboarding is_published.`
      );
      // Still try to assign a short vanity so welcome/share links work.
      let vanitySlug: string | null = null;
      try {
        const rows = await findCarryClassSourceRowsForSlug(slug);
        vanitySlug = await ensureVanitySlugForProfile({
          profileSlug: slug,
          displayName:
            input.profile.name || input.profile.canonical_name || slug,
          rowIds: rows.map((r) => r.id),
        });
      } catch (err) {
        console.warn("[publish-vendor-live] vanity assign on skip failed", err);
      }
      return {
        slug,
        skipped: true,
        listingRowsUpdated: 0,
        prismaVendorId: null,
        sessionsCreated: 0,
        sessionsUpdated: 0,
        sessionsRemoved: 0,
        vanitySlug,
      };
    }
  }

  const listing = await getVendorBySlug(slug, { audience: "claim" });
  if (!listing) {
    throw new Error(`Claimed listing not found for slug: ${slug}`);
  }

  const sourceRows = await findCarryClassSourceRowsForSlug(slug);
  if (sourceRows.length === 0) {
    throw new Error(
      `No carry_class_vendor_data rows found for claimed slug: ${slug}`
    );
  }

  const listingPatch = buildListingPatch(input.profile, input.classTypes);
  const primaryContact = {
    address: listingPatch.address ?? undefined,
    phone: listingPatch.phone ?? undefined,
    email: listingPatch.email ?? undefined,
  };
  let listingRowsUpdated = 0;
  for (const row of sourceRows) {
    const resolved = resolveCountyContact(
      row.county,
      primaryContact,
      input.profile.county_contacts
    );
    const rowPatch = {
      ...listingPatch,
      address: resolved.address ?? null,
      phone: resolved.phone ?? null,
      email: resolved.email ?? null,
      profile_slug: slug,
    };
    listingRowsUpdated += await updateCarryClassVendorListingRows(
      [row.id],
      rowPatch
    );
  }
  if (listingRowsUpdated < 1) {
    throw new Error(
      `Failed to update carry_class_vendor_data rows for slug: ${slug}`
    );
  }

  const vendorData = buildPrismaVendorData(
    input.profile,
    listing,
    input.classTypes
  );

  const prismaVendor = await prisma.vendor.upsert({
    where: { slug: vendorData.slug },
    create: vendorData,
    update: {
      name: vendorData.name,
      type: vendorData.type,
      city: vendorData.city,
      county: vendorData.county,
      state: vendorData.state,
      countiesServed: vendorData.countiesServed,
      classTypes: vendorData.classTypes,
      formats: vendorData.formats,
      priceMin: vendorData.priceMin,
      priceMax: vendorData.priceMax,
      priceInitial: vendorData.priceInitial,
      priceRenewal: vendorData.priceRenewal,
      priceAddGun: vendorData.priceAddGun,
      address: vendorData.address,
      website: vendorData.website,
      phone: vendorData.phone,
      email: vendorData.email,
      description: vendorData.description,
      imageUrl: vendorData.imageUrl,
      photos: vendorData.photos,
      acceptsBookings: vendorData.acceptsBookings,
      stripeConnectAccountId: vendorData.stripeConnectAccountId,
    },
    select: { id: true },
  });

  // No Stripe Connect ⇒ no bookable inventory. Sessions are scaffolded on the
  // re-sync that runs once the instructor connects (stripe-connect/callback).
  const sessions = vendorData.acceptsBookings
    ? calendarClassesToSessions(input.calendarClasses, input.classTypes)
    : [];
  const { created, updated, removed } = await upsertClassSessionsForVendor(
    prismaVendor.id,
    sessions
  );

  const vanitySlug = await ensureVanitySlugForProfile({
    profileSlug: slug,
    displayName:
      input.profile.name ||
      input.profile.canonical_name ||
      listing.name ||
      slug,
    rowIds: sourceRows.map((r) => r.id),
  });

  return {
    slug: vendorData.slug,
    skipped: false,
    listingRowsUpdated,
    prismaVendorId: prismaVendor.id,
    sessionsCreated: created,
    sessionsUpdated: updated,
    sessionsRemoved: removed,
    vanitySlug,
  };
}

/**
 * After dashboard schedule edits, push active calendar classes into Prisma
 * bookable sessions for already-published vendors. No-op when unpublished.
 */
export async function syncLiveScheduleForPublishedVendor(
  profile: VendorProfile
): Promise<PublishLiveResult | null> {
  if (!profile.is_published || !profile.slug?.trim()) return null;

  const [classTypes, calendarClasses] = await Promise.all([
    getClassTypes(profile.id),
    getCalendarClasses(profile.id),
  ]);
  const result = await syncPublishedVendorToLive({
    profile,
    classTypes,
    calendarClasses,
  });
  revalidatePublishedVendorPaths(profile.slug);
  return result;
}

/**
 * Rebuild bookable sessions from stored schedules, including later dates on
 * open-ended recurring classes. Does not rewrite the public listing.
 */
async function refreshBookingSessions(profile: VendorProfile): Promise<void> {
  const slug = profile.slug?.trim();
  if (!profile.is_published || !slug) return;

  const bookingVendor = await prisma.vendor.findUnique({
    where: { slug },
    select: { id: true, acceptsBookings: true },
  });
  if (!bookingVendor?.acceptsBookings) return;

  const [classTypes, calendarClasses] = await Promise.all([
    getClassTypes(profile.id),
    getCalendarClasses(profile.id),
  ]);
  await upsertClassSessionsForVendor(
    bookingVendor.id,
    calendarClassesToSessions(calendarClasses, classTypes)
  );
  revalidateInstructorSchedulePaths(slug);
}

/**
 * Keep every published instructor's booking calendar current.
 * The daily cron calls this so an ongoing series still shows dates after the
 * previous window rolls forward.
 */
export async function refreshPublishedLiveSchedules(): Promise<{
  vendors: number;
  errors: number;
}> {
  const profiles = await listPublishedVendorProfiles();
  let errors = 0;
  for (const profile of profiles) {
    try {
      await refreshBookingSessions(profile);
    } catch (error) {
      errors += 1;
      console.error(
        `[publish-vendor-live] schedule refresh failed for ${profile.slug ?? profile.id}:`,
        error
      );
    }
  }
  return { vendors: profiles.length, errors };
}
