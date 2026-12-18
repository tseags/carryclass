/**
 * Pure mapping helpers for the publish → live bridge (no DB imports).
 */
import type { Vendor } from "@/types";
import { expandClassOccurrences } from "@/lib/expand-recurrence";
import { isCustomClassKey } from "@/lib/instructor-catalog";
import type {
  VendorCalendarClass,
  VendorClassType,
  VendorProfile,
} from "@/lib/onboarding-db";
import { normalizePrimaryLocation } from "@/lib/normalize-primary-location";

/** Patch applied to claimed `carry_class_vendor_data` rows on instructor publish. */
export type CarryClassListingPublishPatch = {
  vendor_description: string | null;
  phone: string | null;
  email: string | null;
  website_url: string | null;
  address: string | null;
  price_16hr_full: string | null;
  price_8hr_renewal: string | null;
  price_add_a_gun: string | null;
  logo_path: string | null;
  accepts_bookings: boolean;
  stripe_connect_account_id: string | null;
  profile_slug?: string | null;
};

export type BookableClassType = "initial" | "renewal";

export type DerivedClassPricing = {
  priceInitial: number | null;
  priceRenewal: number | null;
  priceAddGun: number | null;
  priceMin: number | null;
  priceMax: number | null;
  classTypes: Array<"initial" | "renewal" | "both">;
  price_16hr_full: string | null;
  price_8hr_renewal: string | null;
  price_add_a_gun: string | null;
};

export type SessionScaffoldInput = {
  startsAt: Date;
  endsAt: Date | null;
  title: string | null;
  /** Canonical CCW key or a stable `custom_…` key. */
  classType: string;
  priceCents: number;
  capacity: number;
  /** Optional Initial day label: 1 | 2. */
  dayIndex?: number | null;
};

export type PrismaVendorPublishData = {
  slug: string;
  name: string;
  type: string;
  city: string;
  county: string;
  state: string;
  countiesServed: string[];
  classTypes: string[];
  formats: string[];
  priceMin: number | null;
  priceMax: number | null;
  priceInitial: number | null;
  priceRenewal: number | null;
  priceAddGun: number | null;
  address: string | null;
  website: string | null;
  phone: string | null;
  email: string | null;
  description: string | null;
  imageUrl: string | null;
  photos: string[];
  acceptsBookings: boolean;
  stripeConnectAccountId: string | null;
};

function trimOrNull(value: string | null | undefined): string | null {
  const t = value?.trim();
  return t ? t : null;
}

/**
 * Hosts that must never be written onto a directory listing `website_url`.
 * Merge groups by website host first — publishing the platform URL would collapse
 * unrelated instructors into one canonical slug and break claim/book links.
 */
const LISTING_WEBSITE_HOST_BLOCKLIST = new Set([
  "getcarryclass.com",
  "www.getcarryclass.com",
  "localhost",
  "127.0.0.1",
]);

/** Return a listing website, or null when missing / blocked platform host. */
export function listingWebsiteOrNull(
  value: string | null | undefined
): string | null {
  const trimmed = trimOrNull(value);
  if (!trimmed) return null;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const host = new URL(withProto).hostname.toLowerCase().replace(/^www\./, "");
    if (
      LISTING_WEBSITE_HOST_BLOCKLIST.has(host) ||
      host === "getcarryclass.com" ||
      host.endsWith(".getcarryclass.com")
    ) {
      return null;
    }
  } catch {
    return null;
  }
  return trimmed;
}

function dollarsToCents(dollars: number): number {
  return Math.round(dollars * 100);
}

function priceString(n: number | null): string | null {
  if (n == null || !Number.isFinite(n) || n < 0) return null;
  return String(n);
}

/** Derive listing/Prisma prices and classTypes from active onboarding class types. */
export function deriveClassPricing(classTypes: VendorClassType[]): DerivedClassPricing {
  const active = classTypes.filter((ct) => ct.is_active);
  const byType = new Map(active.map((ct) => [ct.class_type, Number(ct.price)]));

  const priceInitial =
    byType.has("initial") && Number.isFinite(byType.get("initial"))
      ? (byType.get("initial") as number)
      : null;
  const priceRenewal =
    byType.has("renewal") && Number.isFinite(byType.get("renewal"))
      ? (byType.get("renewal") as number)
      : null;
  const priceAddGun =
    byType.has("add_a_gun") && Number.isFinite(byType.get("add_a_gun"))
      ? (byType.get("add_a_gun") as number)
      : null;

  const hasInitial = priceInitial != null;
  const hasRenewal = priceRenewal != null;
  let classTypesOut: Array<"initial" | "renewal" | "both"> = [];
  if (hasInitial && hasRenewal) classTypesOut = ["both"];
  else if (hasInitial) classTypesOut = ["initial"];
  else if (hasRenewal) classTypesOut = ["renewal"];
  else classTypesOut = ["initial", "renewal", "both"];

  const priced = [priceInitial, priceRenewal, priceAddGun].filter(
    (n): n is number => n != null && Number.isFinite(n)
  );

  return {
    priceInitial,
    priceRenewal,
    priceAddGun,
    priceMin: priced.length ? Math.min(...priced) : null,
    priceMax: priced.length ? Math.max(...priced) : null,
    classTypes: classTypesOut,
    price_16hr_full: priceString(priceInitial),
    price_8hr_renewal: priceString(priceRenewal),
    price_add_a_gun: priceString(priceAddGun),
  };
}

/** Book Now is enabled only when Stripe Connect is linked on the onboarding profile. */
export function acceptsBookingsFromStripe(
  stripeAccountId: string | null | undefined
): boolean {
  return trimOrNull(stripeAccountId) != null;
}

/**
 * Parse `PUBLISH_LIVE_SLUG_ALLOWLIST`.
 * - Empty / unset → `null` (full go-live: sync every publish).
 * - Non-empty → trimmed, lowercased claimed slugs that may sync.
 */
export function parsePublishLiveSlugAllowlist(
  raw: string | undefined | null = process.env.PUBLISH_LIVE_SLUG_ALLOWLIST
): string[] | null {
  if (raw == null) return null;
  const slugs = raw
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return slugs.length > 0 ? slugs : null;
}

export function isSlugAllowedForPublishLiveSync(
  slug: string,
  allowlist: string[] | null = parsePublishLiveSlugAllowlist()
): boolean {
  if (allowlist === null) return true;
  const normalized = slug.trim().toLowerCase();
  return allowlist.includes(normalized);
}

/** Map onboarding profile + class types onto carry_class_vendor_data columns. */
export function buildListingPatch(
  profile: Pick<
    VendorProfile,
    | "bio"
    | "phone"
    | "email"
    | "website"
    | "address"
    | "photo_url"
    | "stripe_account_id"
  > &
    Partial<Pick<VendorProfile, "slug">>,
  classTypes: VendorClassType[]
): CarryClassListingPublishPatch {
  const pricing = deriveClassPricing(classTypes);
  const stripeConnectAccountId = trimOrNull(profile.stripe_account_id);
  const location = normalizePrimaryLocation(profile.address);
  // Area-only values (city/county) stay stored so the profile map can center
  // on that place — they are demoted away from street-pin geocoding at read time.
  const address =
    location?.kind === "area"
      ? location.display
      : trimOrNull(profile.address);
  return {
    vendor_description: trimOrNull(profile.bio),
    phone: trimOrNull(profile.phone),
    email: trimOrNull(profile.email),
    website_url: listingWebsiteOrNull(profile.website),
    address,
    price_16hr_full: pricing.price_16hr_full,
    price_8hr_renewal: pricing.price_8hr_renewal,
    price_add_a_gun: pricing.price_add_a_gun,
    logo_path: trimOrNull(profile.photo_url),
    accepts_bookings: acceptsBookingsFromStripe(stripeConnectAccountId),
    stripe_connect_account_id: stripeConnectAccountId,
    profile_slug: trimOrNull(profile.slug),
  };
}

/** Build Prisma Vendor create/update payload keyed by claimed slug. */
export function buildPrismaVendorData(
  profile: VendorProfile,
  listing: Vendor,
  classTypes: VendorClassType[]
): PrismaVendorPublishData {
  const pricing = deriveClassPricing(classTypes);
  const name =
    trimOrNull(profile.name) ??
    trimOrNull(profile.canonical_name) ??
    listing.name;
  const slug = profile.slug?.trim() || listing.slug;
  const stripeConnectAccountId = trimOrNull(profile.stripe_account_id);
  const location = normalizePrimaryLocation(profile.address);
  const city =
    location?.kind === "area" && location.city
      ? location.city
      : listing.city || "";
  const county =
    location?.kind === "area" && location.countySlug
      ? location.countySlug
      : listing.county || "";
  // Area-only locations are not dedicated classroom pins.
  const address =
    location?.kind === "area"
      ? null
      : trimOrNull(profile.address) ?? listing.address ?? null;

  return {
    slug,
    name,
    type: listing.type === "company" ? "company" : "instructor",
    city,
    county,
    state: listing.state || "CA",
    countiesServed:
      listing.countiesServed?.length > 0
        ? listing.countiesServed
        : county
          ? [county]
          : [],
    classTypes: pricing.classTypes,
    formats: listing.formats?.length ? listing.formats : ["in-person"],
    priceMin: pricing.priceMin,
    priceMax: pricing.priceMax,
    priceInitial: pricing.priceInitial,
    priceRenewal: pricing.priceRenewal,
    priceAddGun: pricing.priceAddGun,
    address,
    website: trimOrNull(profile.website) ?? listing.website ?? null,
    phone: trimOrNull(profile.phone) ?? listing.phone ?? null,
    email: trimOrNull(profile.email) ?? listing.email ?? null,
    description: trimOrNull(profile.bio) ?? listing.description ?? null,
    imageUrl: trimOrNull(profile.photo_url) ?? listing.imageUrl ?? null,
    photos: (profile.gallery_urls ?? []).filter((u) => Boolean(u?.trim())),
    acceptsBookings: acceptsBookingsFromStripe(stripeConnectAccountId),
    stripeConnectAccountId,
  };
}

/**
 * Map active onboarding calendar classes to Prisma ClassSession scaffolds.
 * Initial, renewal, and active custom classes. Add-a-Gun stays on gun_pricing
 * and is not turned into a standard tuition session. Price falls back to the
 * class-type dollars.
 *
 * Recurring classes become one session per occurrence: through the end date
 * on the rule, or for the next two years when the instructor leaves it open.
 */
export function calendarClassesToSessions(
  calendarClasses: VendorCalendarClass[],
  classTypes: VendorClassType[],
  now = new Date()
): SessionScaffoldInput[] {
  const pricing = deriveClassPricing(classTypes);
  const typePriceCents: Record<string, number> = {
    initial:
      pricing.priceInitial != null ? dollarsToCents(pricing.priceInitial) : 0,
    renewal:
      pricing.priceRenewal != null ? dollarsToCents(pricing.priceRenewal) : 0,
  };
  for (const type of classTypes) {
    if (!type.is_active || !isCustomClassKey(type.class_type)) continue;
    const dollars = Number(type.price);
    if (Number.isFinite(dollars)) typePriceCents[type.class_type] = dollarsToCents(dollars);
  }

  const out: SessionScaffoldInput[] = [];
  const seen = new Set<string>();
  for (const cls of calendarClasses) {
    if (!cls.is_active) continue;
    const rawType = (cls.class_type ?? "").trim().toLowerCase();
    const custom = isCustomClassKey(rawType);
    if (rawType !== "initial" && rawType !== "renewal" && !custom) continue;
    if (custom && typePriceCents[rawType] == null) continue;

    const startsAt = new Date(cls.start_time);
    if (!Number.isFinite(startsAt.getTime())) continue;
    const endsAt = cls.end_time ? new Date(cls.end_time) : null;
    const endsAtValid =
      endsAt && Number.isFinite(endsAt.getTime()) ? endsAt : null;

    const priceCents =
      cls.price != null && Number.isFinite(Number(cls.price))
        ? dollarsToCents(Number(cls.price))
        : (typePriceCents[rawType] ?? 0);

    const capacity =
      cls.max_students != null &&
      Number.isFinite(Number(cls.max_students)) &&
      Number(cls.max_students) > 0
        ? Math.floor(Number(cls.max_students))
        : 12;

    const occurrences = expandClassOccurrences({
      start: startsAt,
      end: endsAtValid,
      recurrenceRule: cls.is_recurring ? cls.recurrence_rule : null,
      now,
    });

    for (const occurrence of occurrences) {
      const key = `${occurrence.startsAt.getTime()}|${rawType}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const dayIndex =
        cls.day_index === 1 || cls.day_index === 2 ? cls.day_index : null;

      out.push({
        startsAt: occurrence.startsAt,
        endsAt: occurrence.endsAt,
        title: trimOrNull(cls.title),
        classType: rawType,
        priceCents,
        capacity,
        dayIndex,
      });
    }
  }
  return out;
}
