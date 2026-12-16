/**
 * Seed the sales/product showcase instructor (direct-link only, noindex).
 *
 * Usage:
 *   PRODUCT_DEMO_STRIPE_CONNECT_ACCOUNT_ID=acct_... npx tsx scripts/seed-product-demo-profile.ts
 *
 * Safe to re-run: upserts listing, onboarding catalog, Prisma vendor, and sessions.
 */
import { config } from "dotenv";
config({ path: ".env.local" });

import { PrismaClient } from "@prisma/client";
import { poolSafeDatabaseUrl } from "../src/lib/db";
import {
  PRODUCT_DEMO_CLASS_KEYS,
  PRODUCT_DEMO_EMAIL,
  PRODUCT_DEMO_LISTING_ID,
  PRODUCT_DEMO_PHONE,
  PRODUCT_DEMO_VANITY_SLUG,
  PRODUCT_DEMO_VENDOR_NAME,
  productDemoCanonicalSlug,
} from "../src/lib/product-demo-profile";
import { DEFAULT_WHAT_TO_BRING_ITEMS } from "../src/lib/what-to-bring";
import { clearVanityRedirectCache } from "../src/lib/vanity-redirect";

const COUNTY = "san-diego";
const CITY = "San Diego";
const STATE = "CA";
const ADDRESS = "4520 Mission Gorge Place, San Diego, CA 92120";
const WEBSITE = "https://getcarryclass.com";

const PHOTO_URL =
  "https://images.unsplash.com/photo-1595590424283-b8f17842773f?w=800&h=800&fit=crop";
const GALLERY_URLS = [
  "https://images.unsplash.com/photo-1595590424283-b8f17842773f?w=1200&h=800&fit=crop",
  "https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?w=1200&h=800&fit=crop",
  "https://images.unsplash.com/photo-1544532396-cd7b2dc7f390?w=1200&h=800&fit=crop",
  "https://images.unsplash.com/photo-1557597774-9d273605dfa9?w=1200&h=800&fit=crop",
];

const BIO = `This is a fully built CarryClass product demo — not a real training business.

Use this profile to walk through the student experience end to end: class catalog with group and 1:1 options, fixed schedule checkout, schedule-after-booking for private lessons, packing list, gallery, pass-through fees, and Book Now with Stripe Connect.

San Diego County CCW Initial and Renewal classes are listed with fixed dates. Basic Pistol is a fixed-schedule foundational course. Private 1:1 CCW Initial and 1:1 CCW Renewal can be purchased now; the instructor confirms your date and time after booking.`;

const PRICES = {
  initial: 350,
  renewal: 250,
  basicPistol: 200,
  oneOnOneInitial: 450,
  oneOnOneRenewal: 350,
} as const;

function laDate(daysFromNow: number, hour: number, minute = 0): Date {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  // Store as local wall time components in America/Los_Angeles-ish local machine time.
  // Seed machines for this project are typically PT; Prisma stores timestamptz.
  d.setHours(hour, minute, 0, 0);
  return d;
}

async function main() {
  const stripeAccountId =
    process.env.PRODUCT_DEMO_STRIPE_CONNECT_ACCOUNT_ID?.trim() ||
    process.env.DEMO_VENDOR_STRIPE_CONNECT_ACCOUNT_ID?.trim() ||
    null;
  const acceptsBookings = Boolean(stripeAccountId?.startsWith("acct_"));

  const prisma = new PrismaClient({
    datasources: { db: { url: poolSafeDatabaseUrl(process.env.DATABASE_URL) } },
  });

  // 1) Listing row (publish only UPDATEs existing rows)
  const existingListing = await prisma.$queryRawUnsafe<Array<{ id: string }>>(
    `SELECT id::text AS id
     FROM carry_class_vendor_data
     WHERE id = $1::uuid
        OR vendor_name = $2
        OR email = $3
        OR vanity_slug = $4
     LIMIT 1`,
    PRODUCT_DEMO_LISTING_ID,
    PRODUCT_DEMO_VENDOR_NAME,
    PRODUCT_DEMO_EMAIL,
    PRODUCT_DEMO_VANITY_SLUG
  );

  const listingId = existingListing[0]?.id ?? PRODUCT_DEMO_LISTING_ID;
  const profileSlug = productDemoCanonicalSlug();

  console.log("Product demo seed");
  console.log("─────────────────");
  console.log(`listing id:   ${listingId}`);
  console.log(`profile slug: ${profileSlug}`);
  console.log(`vanity:       /${PRODUCT_DEMO_VANITY_SLUG}`);
  console.log(
    `stripe:       ${acceptsBookings ? stripeAccountId : "(none — Book Now will stay off)"}`
  );

  if (existingListing[0]?.id) {
    await prisma.$executeRawUnsafe(
      `UPDATE carry_class_vendor_data SET
         county = $2,
         vendor_name = $3,
         instructor_names = $4,
         email = $5,
         phone = $6,
         website_url = $7,
         city = $8,
         state = $9,
         address = $10,
         price_16hr_full = $11,
         price_8hr_renewal = $12,
         price_add_a_gun = $13,
         vendor_description = $14,
         crawl_status = 'success',
         enrichment_confidence = 'high',
         logo_path = $15,
         training_image_paths = $16,
         enriched_at = now(),
         updated_at = now(),
         hidden_from_directory = false,
         accepts_bookings = $17,
         stripe_connect_account_id = $18,
         vanity_slug = $19,
         profile_slug = $20
       WHERE id = $1::uuid`,
      listingId,
      COUNTY,
      PRODUCT_DEMO_VENDOR_NAME,
      "Alex Rivera",
      PRODUCT_DEMO_EMAIL,
      PRODUCT_DEMO_PHONE,
      null, // keep listing website null so merge group key stays email-based
      CITY,
      STATE,
      ADDRESS,
      String(PRICES.initial),
      String(PRICES.renewal),
      "75",
      BIO,
      PHOTO_URL,
      GALLERY_URLS.join(","),
      acceptsBookings,
      stripeAccountId,
      PRODUCT_DEMO_VANITY_SLUG,
      profileSlug
    );
    console.log(`listing: updated ${listingId}`);
  } else {
    await prisma.$executeRawUnsafe(
      `INSERT INTO carry_class_vendor_data (
         id, county, vendor_name, instructor_names, email, phone, website_url,
         city, state, address, price_16hr_full, price_8hr_renewal, price_add_a_gun,
         vendor_description, crawl_status, enrichment_confidence, logo_path,
         training_image_paths, enriched_at, hidden_from_directory, accepts_bookings,
         stripe_connect_account_id, vanity_slug, profile_slug
       ) VALUES (
         $1::uuid,$2,$3,$4,$5,$6,$7,
         $8,$9,$10,$11,$12,$13,
         $14,'success','high',$15,
         $16, now(), false, $17,
         $18, $19, $20
       )`,
      PRODUCT_DEMO_LISTING_ID,
      COUNTY,
      PRODUCT_DEMO_VENDOR_NAME,
      "Alex Rivera",
      PRODUCT_DEMO_EMAIL,
      PRODUCT_DEMO_PHONE,
      null,
      CITY,
      STATE,
      ADDRESS,
      String(PRICES.initial),
      String(PRICES.renewal),
      "75",
      BIO,
      PHOTO_URL,
      GALLERY_URLS.join(","),
      acceptsBookings,
      stripeAccountId,
      PRODUCT_DEMO_VANITY_SLUG,
      profileSlug
    );
    console.log(`listing: inserted ${PRODUCT_DEMO_LISTING_ID}`);
  }

  // 2) Onboarding profile
  const existingOnboarding = await prisma.$queryRawUnsafe<Array<{ id: string }>>(
    `SELECT id::text AS id FROM vendors
     WHERE slug = $1 OR email = $2 OR slug LIKE 'carryclass-product-demo-%'
     LIMIT 1`,
    profileSlug,
    PRODUCT_DEMO_EMAIL
  );

  let onboardingId = existingOnboarding[0]?.id;
  if (onboardingId) {
    await prisma.$executeRawUnsafe(
      `UPDATE vendors SET
         canonical_name = $2,
         normalized_name = $3,
         name = $2,
         phone = $4,
         email = $5,
         website = $6,
         website_url = $6,
         address = $7,
         county = $8,
         counties_served = $9::text[],
         bio = $10,
         photo_url = $11,
         gallery_urls = $12::text[],
         badge_tags = $13::text[],
         cancellation_policy = $14,
         cancellation_hours = 48,
         cancellation_refund_percent = 100,
         stripe_account_id = $15,
         is_published = true,
         onboarding_step = 6,
         calendar_type = 'manual',
         what_to_bring = $16::text[],
         booking_notification_enabled = true,
         booking_notification_emails = ARRAY[$5]::text[],
         slug = $17,
         hq_city = $18,
         updated_at = now()
       WHERE id = $1::uuid`,
      onboardingId,
      PRODUCT_DEMO_VENDOR_NAME,
      PRODUCT_DEMO_VENDOR_NAME.toLowerCase(),
      PRODUCT_DEMO_PHONE,
      PRODUCT_DEMO_EMAIL,
      WEBSITE,
      ADDRESS,
      COUNTY,
      [COUNTY],
      BIO,
      PHOTO_URL,
      GALLERY_URLS,
      ["NRA Instructor", "USCCA Certified", "San Diego County Approved"],
      "Cancel or reschedule at least 48 hours before class for a full refund of tuition. Range fees are non-refundable within 48 hours.",
      stripeAccountId,
      [...DEFAULT_WHAT_TO_BRING_ITEMS],
      profileSlug,
      CITY
    );
    console.log(`onboarding: updated ${onboardingId}`);
  } else {
    const inserted = await prisma.$queryRawUnsafe<Array<{ id: string }>>(
      `INSERT INTO vendors (
         canonical_name, normalized_name, name, phone, email, website, website_url,
         address, county, counties_served, bio, photo_url, gallery_urls, badge_tags,
         cancellation_policy, cancellation_hours, cancellation_refund_percent,
         stripe_account_id, is_published, onboarding_step, calendar_type, what_to_bring,
         booking_notification_enabled, booking_notification_emails, slug, hq_city, status
       ) VALUES (
         $1,$2,$1,$3,$4,$5,$5,
         $6,$7,$8::text[],$9,$10,$11::text[],$12::text[],
         $13,48,100,
         $14,true,6,'manual',$15::text[],
         true,ARRAY[$4]::text[],$16,$17,'new'
       )
       RETURNING id::text AS id`,
      PRODUCT_DEMO_VENDOR_NAME,
      PRODUCT_DEMO_VENDOR_NAME.toLowerCase(),
      PRODUCT_DEMO_PHONE,
      PRODUCT_DEMO_EMAIL,
      WEBSITE,
      ADDRESS,
      COUNTY,
      [COUNTY],
      BIO,
      PHOTO_URL,
      GALLERY_URLS,
      ["NRA Instructor", "USCCA Certified", "San Diego County Approved"],
      "Cancel or reschedule at least 48 hours before class for a full refund of tuition. Range fees are non-refundable within 48 hours.",
      stripeAccountId,
      [...DEFAULT_WHAT_TO_BRING_ITEMS],
      profileSlug,
      CITY
    );
    onboardingId = inserted[0]?.id;
    console.log(`onboarding: inserted ${onboardingId}`);
  }

  if (!onboardingId) {
    throw new Error("Failed to resolve onboarding vendor id");
  }

  // 3) Class types
  const classTypes: Array<{
    key: string;
    price: number;
    displayName: string | null;
    description: string | null;
    sortOrder: number;
    schedulingMode: "fixed_slot" | "instructor_contacts";
  }> = [
    {
      key: "initial",
      price: PRICES.initial,
      displayName: null,
      description: null,
      sortOrder: 0,
      schedulingMode: "fixed_slot",
    },
    {
      key: "renewal",
      price: PRICES.renewal,
      displayName: null,
      description: null,
      sortOrder: 1,
      schedulingMode: "fixed_slot",
    },
    {
      key: PRODUCT_DEMO_CLASS_KEYS.basicPistol,
      price: PRICES.basicPistol,
      displayName: "Basic Pistol",
      description:
        "Foundational handgun safety and marksmanship. Ideal before starting your CCW application.",
      sortOrder: 2,
      schedulingMode: "fixed_slot",
    },
    {
      key: PRODUCT_DEMO_CLASS_KEYS.oneOnOneInitial,
      price: PRICES.oneOnOneInitial,
      displayName: "1:1 CCW Initial",
      description:
        "Private initial CCW course. Pay now — we confirm your date and time after booking.",
      sortOrder: 3,
      schedulingMode: "instructor_contacts",
    },
    {
      key: PRODUCT_DEMO_CLASS_KEYS.oneOnOneRenewal,
      price: PRICES.oneOnOneRenewal,
      displayName: "1:1 CCW Renewal",
      description:
        "Private renewal course. Pay now — we confirm your date and time after booking.",
      sortOrder: 4,
      schedulingMode: "instructor_contacts",
    },
  ];

  for (const ct of classTypes) {
    await prisma.$executeRawUnsafe(
      `INSERT INTO vendor_class_types (
         vendor_id, class_type, price, is_active, display_name, description, sort_order, scheduling_mode
       ) VALUES ($1::uuid, $2, $3, true, $4, $5, $6, $7)
       ON CONFLICT (vendor_id, class_type) DO UPDATE SET
         price = EXCLUDED.price,
         is_active = true,
         display_name = EXCLUDED.display_name,
         description = EXCLUDED.description,
         sort_order = EXCLUDED.sort_order,
         scheduling_mode = EXCLUDED.scheduling_mode`,
      onboardingId,
      ct.key,
      ct.price,
      ct.displayName,
      ct.description,
      ct.sortOrder,
      ct.schedulingMode
    );
  }
  console.log(`class types: ${classTypes.length}`);

  // 4) Checkout fee (pass-through)
  await prisma.$executeRawUnsafe(
    `DELETE FROM vendor_checkout_fees WHERE vendor_id = $1::uuid AND name = 'Range fee'`,
    onboardingId
  );
  await prisma.$executeRawUnsafe(
    `INSERT INTO vendor_checkout_fees (
       vendor_id, name, amount, note, applies_to_all, class_types, is_active, sort_order
     ) VALUES (
       $1::uuid, 'Range fee', 25, 'Paid to the range on class day; collected at checkout for convenience.',
       true, '{}', true, 0
     )`,
    onboardingId
  );

  // 5) Calendar classes for fixed-slot offerings
  await prisma.$executeRawUnsafe(
    `DELETE FROM vendor_calendar_classes WHERE vendor_id = $1::uuid`,
    onboardingId
  );

  const calendarSeeds: Array<{
    classType: string;
    title: string;
    daysFromNow: number;
    startHour: number;
    durationHours: number;
    price: number;
    dayIndex?: 1 | 2;
    maxStudents: number;
  }> = [
    {
      classType: "initial",
      title: "CCW Initial — Day 1",
      daysFromNow: 21,
      startHour: 9,
      durationHours: 8,
      price: PRICES.initial,
      dayIndex: 1,
      maxStudents: 12,
    },
    {
      classType: "initial",
      title: "CCW Initial — Day 2",
      daysFromNow: 22,
      startHour: 9,
      durationHours: 8,
      price: PRICES.initial,
      dayIndex: 2,
      maxStudents: 12,
    },
    {
      classType: "initial",
      title: "CCW Initial — Day 1",
      daysFromNow: 42,
      startHour: 9,
      durationHours: 8,
      price: PRICES.initial,
      dayIndex: 1,
      maxStudents: 12,
    },
    {
      classType: "initial",
      title: "CCW Initial — Day 2",
      daysFromNow: 43,
      startHour: 9,
      durationHours: 8,
      price: PRICES.initial,
      dayIndex: 2,
      maxStudents: 12,
    },
    {
      classType: "renewal",
      title: "CCW Renewal (8hr)",
      daysFromNow: 28,
      startHour: 8,
      durationHours: 8,
      price: PRICES.renewal,
      maxStudents: 12,
    },
    {
      classType: "renewal",
      title: "CCW Renewal (8hr)",
      daysFromNow: 49,
      startHour: 8,
      durationHours: 8,
      price: PRICES.renewal,
      maxStudents: 12,
    },
    {
      classType: PRODUCT_DEMO_CLASS_KEYS.basicPistol,
      title: "Basic Pistol",
      daysFromNow: 14,
      startHour: 10,
      durationHours: 4,
      price: PRICES.basicPistol,
      maxStudents: 8,
    },
    {
      classType: PRODUCT_DEMO_CLASS_KEYS.basicPistol,
      title: "Basic Pistol",
      daysFromNow: 35,
      startHour: 10,
      durationHours: 4,
      price: PRICES.basicPistol,
      maxStudents: 8,
    },
  ];

  for (const row of calendarSeeds) {
    const start = laDate(row.daysFromNow, row.startHour);
    const end = new Date(start);
    end.setHours(end.getHours() + row.durationHours);
    await prisma.$executeRawUnsafe(
      `INSERT INTO vendor_calendar_classes (
         vendor_id, class_type, title, location, start_time, end_time,
         is_recurring, max_students, price, is_active, day_index, range_location
       ) VALUES (
         $1::uuid, $2, $3, $4, $5::timestamptz, $6::timestamptz,
         false, $7, $8, true, $9, $4
       )`,
      onboardingId,
      row.classType,
      row.title,
      ADDRESS,
      start.toISOString(),
      end.toISOString(),
      row.maxStudents,
      row.price,
      row.dayIndex ?? null
    );
  }
  console.log(`calendar classes: ${calendarSeeds.length}`);

  // 6) Prisma booking Vendor + ClassSession inventory
  // Drop stale demo vendors from earlier seed slug algorithms.
  await prisma.vendor.deleteMany({
    where: {
      AND: [
        { slug: { startsWith: "carryclass-product-demo-" } },
        { slug: { not: profileSlug } },
      ],
    },
  });

  const prismaVendor = await prisma.vendor.upsert({
    where: { slug: profileSlug },
    create: {
      slug: profileSlug,
      name: PRODUCT_DEMO_VENDOR_NAME,
      type: "instructor",
      city: CITY,
      county: COUNTY,
      state: STATE,
      countiesServed: [COUNTY],
      classTypes: ["both"],
      formats: ["in-person"],
      priceMin: PRICES.basicPistol,
      priceMax: PRICES.oneOnOneInitial,
      priceInitial: PRICES.initial,
      priceRenewal: PRICES.renewal,
      priceAddGun: 75,
      address: ADDRESS,
      website: WEBSITE,
      phone: PRODUCT_DEMO_PHONE,
      email: PRODUCT_DEMO_EMAIL,
      description: BIO,
      imageUrl: PHOTO_URL,
      photos: GALLERY_URLS,
      featured: false,
      acceptsBookings,
      stripeConnectAccountId: stripeAccountId,
    },
    update: {
      name: PRODUCT_DEMO_VENDOR_NAME,
      type: "instructor",
      city: CITY,
      county: COUNTY,
      state: STATE,
      countiesServed: [COUNTY],
      classTypes: ["both"],
      formats: ["in-person"],
      priceMin: PRICES.basicPistol,
      priceMax: PRICES.oneOnOneInitial,
      priceInitial: PRICES.initial,
      priceRenewal: PRICES.renewal,
      priceAddGun: 75,
      address: ADDRESS,
      website: WEBSITE,
      phone: PRODUCT_DEMO_PHONE,
      email: PRODUCT_DEMO_EMAIL,
      description: BIO,
      imageUrl: PHOTO_URL,
      photos: GALLERY_URLS,
      featured: false,
      acceptsBookings,
      stripeConnectAccountId: stripeAccountId,
    },
  });

  // Replace demo sessions so re-seed stays clean
  await prisma.classSession.deleteMany({ where: { vendorId: prismaVendor.id } });

  if (acceptsBookings) {
    for (const row of calendarSeeds) {
      const startsAt = laDate(row.daysFromNow, row.startHour);
      const endsAt = new Date(startsAt);
      endsAt.setHours(endsAt.getHours() + row.durationHours);
      await prisma.classSession.create({
        data: {
          vendorId: prismaVendor.id,
          startsAt,
          endsAt,
          title: row.title,
          classType: row.classType,
          dayIndex: row.dayIndex ?? null,
          priceCents: row.price * 100,
          capacity: row.maxStudents,
          enrolled: 0,
          timezone: "America/Los_Angeles",
        },
      });
    }
    console.log(`prisma sessions: ${calendarSeeds.length}`);
  } else {
    console.log("prisma sessions: skipped (no Stripe Connect account)");
  }

  clearVanityRedirectCache();

  // 7) Optional production cache bust
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "");
  const cronSecret = process.env.CRON_SECRET;
  if (appUrl && cronSecret) {
    try {
      const res = await fetch(`${appUrl}/api/revalidate-vendors`, {
        method: "POST",
        headers: { Authorization: `Bearer ${cronSecret}` },
      });
      console.log(`revalidate: ${res.status}`);
    } catch (err) {
      console.warn("revalidate failed:", err);
    }
  } else {
    console.log("revalidate: skipped (NEXT_PUBLIC_APP_URL / CRON_SECRET not set)");
  }

  console.log("\nDone.");
  console.log(`Share: ${appUrl ?? "https://getcarryclass.com"}/${PRODUCT_DEMO_VANITY_SLUG}`);
  console.log(
    `Profile: ${appUrl ?? "https://getcarryclass.com"}/instructors/${profileSlug}`
  );
  if (!acceptsBookings) {
    console.log(
      "\nTo enable Book Now, re-run with:\n  PRODUCT_DEMO_STRIPE_CONNECT_ACCOUNT_ID=acct_... npx tsx scripts/seed-product-demo-profile.ts"
    );
  }

  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error(err);
  process.exit(1);
});
