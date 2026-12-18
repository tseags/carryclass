/**
 * Silent-failure watchdog for the instructor funnel and booking emails.
 *
 * Catches issues that leave no thrown error in a request (e.g., a serverless
 * invocation freezing before an email finishes, a missed live-listing sync, or
 * a paid booking whose confirmation/instructor alert never went out).
 *
 * Read-only against the DB; emails ADMIN_NOTIFY_EMAIL only when issues exist.
 */
import { prisma } from "@/lib/db";
import { supabaseAdmin } from "@/lib/supabase-admin";
import {
  sendAdminErrorAlertEmail,
  type AdminErrorAlertItem,
} from "@/lib/admin-error-alert-email";
import { isProductDemoDirectLinkOnly } from "@/lib/product-demo-profile";

const GRACE_WINDOW_MS = 5 * 60 * 1000;
const FAILED_EMAIL_LOOKBACK_MS = 24 * 60 * 60 * 1000;
const PAID_BOOKING_LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000;

export type WatchdogIssue = {
  code:
    | "missing_welcome_email"
    | "missing_prisma_vendor"
    | "missing_listing_sync"
    | "missing_vanity_slug"
    | "stripe_bookings_mismatch"
    | "failed_email_event"
    | "booking_missing_emails";
  label: string;
  detail: string;
};

export type WatchdogRunResult = {
  ok: boolean;
  checkedPublishedVendors: number;
  issues: WatchdogIssue[];
  alertSent: boolean;
};

function isInternalOrDemoVendor(vendor: {
  name?: string | null;
  slug?: string | null;
}): boolean {
  if (isProductDemoDirectLinkOnly(vendor)) return true;
  const slug = (vendor.slug ?? "").trim().toLowerCase();
  const name = (vendor.name ?? "").trim().toUpperCase();
  if (slug.startsWith("internal-claim-funnel-test-")) return true;
  if (name.startsWith("INTERNAL —") || name.startsWith("TEST —")) return true;
  return false;
}

function vendorDbTable(): string {
  const raw =
    process.env.NEXT_PUBLIC_SUPABASE_VENDORS_TABLE?.trim() ||
    "carry_class_vendor_data";
  if (raw === "CarryClass Vendor Data") return "carry_class_vendor_data";
  return raw.replace(/"/g, "") || "carry_class_vendor_data";
}

type PublishedVendorRow = {
  id: string;
  name: string | null;
  canonical_name: string | null;
  slug: string | null;
  email: string | null;
  stripe_account_id: string | null;
  created_at: string;
  updated_at: string;
};

type EmailEventRow = {
  id: string;
  vendor_id: string;
  template_type: string | null;
  recipient: string | null;
  status: string | null;
  is_test: boolean | null;
  created_at: string;
};

export async function runOpsFunnelWatchdog(options?: {
  now?: Date;
  sendAlert?: boolean;
}): Promise<WatchdogRunResult> {
  const now = options?.now ?? new Date();
  const shouldSendAlert = options?.sendAlert ?? true;
  const graceCutoff = new Date(now.getTime() - GRACE_WINDOW_MS);
  const failedCutoff = new Date(now.getTime() - FAILED_EMAIL_LOOKBACK_MS);
  const bookingCutoff = new Date(now.getTime() - PAID_BOOKING_LOOKBACK_MS);

  const db = supabaseAdmin();
  const issues: WatchdogIssue[] = [];

  // 1. Load published onboarding vendors (excluding internal/demo fixtures).
  const { data: publishedRaw, error: publishedErr } = await db
    .from("vendors")
    .select(
      "id, name, canonical_name, slug, email, stripe_account_id, created_at, updated_at"
    )
    .eq("is_published", true);

  if (publishedErr) {
    throw new Error(`Watchdog failed to load published vendors: ${publishedErr.message}`);
  }

  const publishedVendors = ((publishedRaw ?? []) as PublishedVendorRow[]).filter(
    (v) => !isInternalOrDemoVendor(v)
  );

  // Vendors old enough to be past the in-flight publish grace window.
  const settledVendors = publishedVendors.filter((v) => {
    const created = Date.parse(v.created_at);
    return Number.isNaN(created) || created <= graceCutoff.getTime();
  });

  if (settledVendors.length > 0) {
    const vendorIds = settledVendors.map((v) => v.id);
    const slugs = settledVendors
      .map((v) => v.slug?.trim())
      .filter((s): s is string => Boolean(s));

    // 1a. Check instructor_welcome events.
    const { data: welcomeRows, error: welcomeErr } = await db
      .from("vendor_email_events")
      .select("vendor_id, status")
      .in("vendor_id", vendorIds)
      .eq("template_type", "instructor_welcome")
      .eq("status", "sent");

    if (welcomeErr) {
      throw new Error(`Watchdog failed to load welcome events: ${welcomeErr.message}`);
    }

    const welcomedVendorIds = new Set(
      ((welcomeRows ?? []) as Array<{ vendor_id: string }>).map((r) => r.vendor_id)
    );

    // 1b. Check Prisma Vendor rows.
    const prismaVendors =
      slugs.length > 0
        ? await prisma.vendor.findMany({
            where: { slug: { in: slugs } },
            select: { slug: true, acceptsBookings: true, stripeConnectAccountId: true },
          })
        : [];
    const prismaBySlug = new Map(prismaVendors.map((v) => [v.slug, v]));

    // 1c. Check carry_class_vendor_data listing rows + vanity_slug.
    const listingRows =
      slugs.length > 0
        ? await prisma.$queryRawUnsafe<
            Array<{ profile_slug: string | null; vanity_slug: string | null }>
          >(
            `SELECT profile_slug, vanity_slug
             FROM public."${vendorDbTable()}"
             WHERE profile_slug = ANY($1::text[])`,
            slugs
          )
        : [];

    const listingBySlug = new Map<string, { rows: number; hasVanity: boolean }>();
    for (const row of listingRows) {
      const slug = row.profile_slug?.trim();
      if (!slug) continue;
      const prev = listingBySlug.get(slug) ?? { rows: 0, hasVanity: false };
      listingBySlug.set(slug, {
        rows: prev.rows + 1,
        hasVanity: prev.hasVanity || Boolean(row.vanity_slug?.trim()),
      });
    }

    for (const vendor of settledVendors) {
      const displayName = vendor.name || vendor.canonical_name || vendor.slug || vendor.id;
      const slug = vendor.slug?.trim() || "";

      if (vendor.email?.trim() && !welcomedVendorIds.has(vendor.id)) {
        issues.push({
          code: "missing_welcome_email",
          label: `${displayName} — welcome email missing`,
          detail: `Published (slug: ${slug || "none"}) with email ${vendor.email}, but no sent instructor_welcome event in vendor_email_events.`,
        });
      }

      if (!slug) continue;

      const prismaVendor = prismaBySlug.get(slug);
      if (!prismaVendor) {
        issues.push({
          code: "missing_prisma_vendor",
          label: `${displayName} — Prisma Vendor missing`,
          detail: `Published onboarding vendor (slug: ${slug}) has no matching row in Prisma "Vendor".`,
        });
      } else if (vendor.stripe_account_id?.trim() && !prismaVendor.acceptsBookings) {
        issues.push({
          code: "stripe_bookings_mismatch",
          label: `${displayName} — Stripe connected but Book Now is off`,
          detail: `Onboarding has stripe_account_id=${vendor.stripe_account_id}, but Prisma Vendor.acceptsBookings is false for slug ${slug}.`,
        });
      }

      const listing = listingBySlug.get(slug);
      if (!listing || listing.rows === 0) {
        issues.push({
          code: "missing_listing_sync",
          label: `${displayName} — directory listing not synced`,
          detail: `No carry_class_vendor_data row has profile_slug="${slug}".`,
        });
      } else if (!listing.hasVanity) {
        issues.push({
          code: "missing_vanity_slug",
          label: `${displayName} — short vanity URL missing`,
          detail: `Synced listing rows for ${slug} have no vanity_slug assigned.`,
        });
      }
    }
  }

  // 2. Check recent failed non-test email events (last 24h).
  const { data: failedEmails, error: failedErr } = await db
    .from("vendor_email_events")
    .select("id, vendor_id, template_type, recipient, status, is_test, created_at")
    .eq("status", "failed")
    .eq("is_test", false)
    .gte("created_at", failedCutoff.toISOString())
    .order("created_at", { ascending: false })
    .limit(20);

  if (failedErr) {
    throw new Error(`Watchdog failed to load failed email events: ${failedErr.message}`);
  }

  for (const ev of (failedEmails ?? []) as EmailEventRow[]) {
    issues.push({
      code: "failed_email_event",
      label: `Failed ${ev.template_type ?? "email"} send`,
      detail: `Recipient ${ev.recipient ?? "(unknown)"} (vendor ${ev.vendor_id}) failed at ${ev.created_at}.`,
    });
  }

  // 3. Check recent PAID bookings missing student confirmation emails.
  // (Instructor booking alerts can legitimately be opted out per vendor; actual
  // instructor-alert send failures are caught by the failed_email_event check above.)
  const bookingsMissingEmails = await prisma.booking.findMany({
    where: {
      status: "PAID",
      paidAt: {
        gte: bookingCutoff,
        lte: graceCutoff,
      },
      confirmationEmailSentAt: null,
    },
    select: {
      id: true,
      confirmationCode: true,
      customerEmail: true,
      paidAt: true,
      vendor: { select: { name: true, slug: true } },
    },
    take: 20,
  });

  for (const booking of bookingsMissingEmails) {
    issues.push({
      code: "booking_missing_emails",
      label: `Booking ${booking.confirmationCode ?? booking.id} — missing student confirmation email`,
      detail: `Paid at ${booking.paidAt?.toISOString() ?? "unknown"} for ${booking.vendor.name} (${booking.customerEmail}).`,
    });
  }

  let alertSent = false;
  if (issues.length > 0 && shouldSendAlert) {
    const items: AdminErrorAlertItem[] = issues.map((issue) => ({
      label: issue.label,
      detail: issue.detail,
    }));
    alertSent = await sendAdminErrorAlertEmail({
      area: "ops/watchdog",
      title: `Funnel watchdog found ${issues.length} issue${issues.length === 1 ? "" : "s"}`,
      context: {
        "Published vendors checked": settledVendors.length,
      },
      items,
    });
  }

  return {
    ok: issues.length === 0,
    checkedPublishedVendors: settledVendors.length,
    issues,
    alertSent,
  };
}
