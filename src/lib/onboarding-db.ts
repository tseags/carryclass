/**
 * Server-only database helpers for the instructor onboarding flow.
 * All operations are authenticated via Clerk userId before reaching Supabase.
 */
import type { NormalizedClassType, NormalizedFee } from "./instructor-catalog";
import { isCustomClassKey } from "./instructor-catalog";
import { supabaseAdmin } from "./supabase-admin";

export interface VendorProfile {
  id: string;
  clerk_user_id: string | null;
  canonical_name: string;
  normalized_name: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  address: string | null;
  county: string | null;
  counties_served: string[] | null;
  /**
   * Optional per-county contact overrides keyed by county slug.
   * Empty / missing fields inherit primary address / phone / email.
   */
  county_contacts: Record<string, { address?: string; phone?: string; email?: string }> | null;
  bio: string | null;
  photo_url: string | null;
  gallery_urls: string[] | null;
  badge_tags: string[] | null;
  cancellation_policy: string | null;
  cancellation_hours: number | null;
  cancellation_refund_percent: number | null;
  stripe_account_id: string | null;
  is_published: boolean;
  onboarding_step: number;
  calendar_type: string | null;
  ical_feed_url: string | null;
  google_calendar_id: string | null;
  google_refresh_token: string | null;
  /** Null until the instructor saves a packing list. Public profile then uses the defaults. */
  what_to_bring: string[] | null;
  /** Legacy flag; checkout always requires the application-timing acknowledgment. */
  require_application_ack: boolean;
  /**
   * When true (default), email the instructor on each paid online booking.
   * Missing/null from older rows is treated as enabled at send time.
   */
  booking_notification_enabled: boolean;
  /**
   * Optional override recipients for booking alerts. Null/empty → profile email.
   */
  booking_notification_emails: string[] | null;
  slug: string | null;
  created_at: string;
  updated_at: string;
}

export type ClassSchedulingMode = "fixed_slot" | "instructor_contacts";

export interface VendorClassType {
  id: string;
  vendor_id: string;
  class_type: string;
  price: number;
  is_active: boolean;
  /** Instructor-facing name for classes other than CCW. Null on canonical types. */
  display_name?: string | null;
  /** Short student-facing description for other classes. */
  description?: string | null;
  sort_order?: number | null;
  /**
   * How students book this class:
   * - fixed_slot: pick a dated session at checkout (default)
   * - instructor_contacts: pay now; instructor confirms date/time after booking
   */
  scheduling_mode?: ClassSchedulingMode;
}

export interface VendorCheckoutFee {
  id: string;
  vendor_id: string;
  name: string;
  amount: number;
  note: string | null;
  applies_to_all: boolean;
  class_types: string[];
  is_active: boolean;
  sort_order: number;
}

/** Per-gun pricing for "Add a Gun" classes. Stored as jsonb. */
export interface GunPricing {
  rangeFee: number | null;
  gun2: number | null;
  gun3: number | null;
  gun4: number | null;
  gun5: number | null;
  gun6: number | null;
  sameForAll: boolean;
}

export interface VendorCalendarClass {
  id: string;
  vendor_id: string;
  external_event_id: string | null;
  class_type: string | null;
  title: string | null;
  description: string | null;
  location: string | null;
  range_location: string | null;
  start_time: string;
  end_time: string;
  is_recurring: boolean;
  recurrence_rule: string | null;
  max_students: number | null;
  price: number | null;
  gun_pricing: GunPricing | null;
  is_active: boolean;
  /** Optional Initial day label: 1 = Day 1, 2 = Day 2. */
  day_index?: number | null;
}

export interface VendorEmailTemplate {
  id: string;
  vendor_id: string;
  type: string;
  subject: string | null;
  body: string | null;
  is_active: boolean;
  send_timing: string | null;
  /** 'relative' (offset via send_timing) or 'scheduled' (explicit scheduled_at). */
  send_mode: string | null;
  /** Explicit date+time the instructor wants this email sent (ISO string). */
  scheduled_at: string | null;
  /** Instructor-chosen "send from" address (falls back to a verified default). */
  from_email: string | null;
}

/**
 * Coerce a raw request payload into a normalized GunPricing object (or null).
 * Empty strings / nullish values become null; numbers are parsed defensively.
 */
export function normalizeGunPricing(raw: unknown): GunPricing | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const num = (v: unknown): number | null => {
    if (v === "" || v == null) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };
  return {
    rangeFee: num(r.rangeFee),
    gun2: num(r.gun2),
    gun3: num(r.gun3),
    gun4: num(r.gun4),
    gun5: num(r.gun5),
    gun6: num(r.gun6),
    sameForAll: Boolean(r.sameForAll),
  };
}

/** Find or create a vendor profile row for the given Clerk user. */
export async function getOrCreateVendorProfile(
  clerkUserId: string,
  initialData?: { name?: string; email?: string }
): Promise<VendorProfile> {
  const db = supabaseAdmin();

  const { data: existing } = await db
    .from("vendors")
    .select("*")
    .eq("clerk_user_id", clerkUserId)
    .maybeSingle();

  if (existing) return existing as VendorProfile;

  const displayName = initialData?.name ?? "New Instructor";
  const uniqueSuffix = clerkUserId.slice(-8);
  const normalizedName = `clerk_${uniqueSuffix}`;

  const { data: created, error } = await db
    .from("vendors")
    .insert({
      clerk_user_id: clerkUserId,
      canonical_name: displayName,
      normalized_name: normalizedName,
      name: initialData?.name ?? null,
      email: initialData?.email ?? null,
      onboarding_step: 1,
      is_published: false,
    })
    .select()
    .single();

  if (error) {
    const hint =
      /invalid api key/i.test(error.message)
        ? " Check SUPABASE_SERVICE_ROLE_KEY matches the project in NEXT_PUBLIC_SUPABASE_URL, then restart the dev server."
        : "";
    throw new Error(`Failed to create vendor profile: ${error.message}.${hint}`);
  }
  return created as VendorProfile;
}

/** Shape of the public enriched directory listing we merge from. */
interface EnrichedListing {
  vendor_name: string | null;
  email: string | null;
  phone: string | null;
  website_url: string | null;
  address: string | null;
  city: string | null;
  county: string | null;
  vendor_description: string | null;
  price_16hr_full: string | null;
  price_8hr_renewal: string | null;
  price_add_a_gun: string | null;
  logo_path: string | null;
  instructor_image_paths: string | null;
  training_image_paths: string | null;
}

function normalizeName(value: string): string {
  return value.trim().toLowerCase();
}

/** Parse a free-form price string ("$150", "150.00", "150/class") into a number. */
function parsePrice(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const match = String(raw).replace(/,/g, "").match(/\d+(\.\d+)?/);
  if (!match) return null;
  const n = Number(match[0]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Treat a value as an already-usable image if it is an absolute http(s) URL. */
function absoluteUrls(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return String(raw)
    .split(/[\n,|]/)
    .map((s) => s.trim())
    .filter((s) => /^https?:\/\//i.test(s));
}

/**
 * Look up canonical/enriched directory data for a freshly-created onboarding
 * vendor and merge it into empty profile fields. Never overwrites values the
 * user has already entered. Matches by email first, then by normalized name.
 *
 * Returns the (possibly updated) vendor plus a flag indicating whether any
 * fields were pre-filled, so the UI can surface a subtle hint.
 */
export async function prefillVendorFromEnriched(
  vendor: VendorProfile
): Promise<{ vendor: VendorProfile; prefilled: boolean }> {
  // Only attempt while the profile is still largely empty (first visit to step 1).
  const looksEmpty =
    !vendor.bio && !vendor.phone && !vendor.website && !vendor.address;
  if (!looksEmpty) return { vendor, prefilled: false };

  const db = supabaseAdmin();
  let listing: EnrichedListing | null = null;

  const columns =
    "vendor_name, email, phone, website_url, address, city, county, vendor_description, price_16hr_full, price_8hr_renewal, price_add_a_gun, logo_path, instructor_image_paths, training_image_paths";

  // 1) Match by email (most reliable signal a row belongs to this account).
  if (vendor.email) {
    const { data } = await db
      .from("enriched_vendor_county_listings")
      .select(columns)
      .ilike("email", vendor.email)
      .limit(1)
      .maybeSingle();
    listing = (data as EnrichedListing | null) ?? null;
  }

  // 2) Fall back to a normalized business-name match.
  if (!listing && vendor.canonical_name) {
    const { data } = await db
      .from("enriched_vendor_county_listings")
      .select(columns)
      .eq("normalized_vendor_name", normalizeName(vendor.canonical_name))
      .limit(1)
      .maybeSingle();
    listing = (data as EnrichedListing | null) ?? null;
  }

  if (!listing) return { vendor, prefilled: false };

  // Build a patch that only fills fields the user has not set yet.
  const patch: Partial<VendorProfile> = {};
  if (!vendor.bio && listing.vendor_description) patch.bio = listing.vendor_description;
  if (!vendor.email && listing.email) patch.email = listing.email;
  if (!vendor.phone && listing.phone) patch.phone = listing.phone;
  if (!vendor.website && listing.website_url) patch.website = listing.website_url;
  if (!vendor.address && listing.address) patch.address = listing.address;
  if (!vendor.county && listing.county) patch.county = listing.county;

  if (!vendor.photo_url) {
    const logo = absoluteUrls(listing.logo_path)[0];
    if (logo) patch.photo_url = logo;
  }
  if (!vendor.gallery_urls || vendor.gallery_urls.length === 0) {
    const gallery = [
      ...absoluteUrls(listing.instructor_image_paths),
      ...absoluteUrls(listing.training_image_paths),
    ].slice(0, 5);
    if (gallery.length) patch.gallery_urls = gallery;
  }

  // Seed class-type pricing defaults if the vendor has none yet.
  const existingTypes = await getClassTypes(vendor.id);
  if (existingTypes.length === 0) {
    const seeds: Array<{ class_type: string; price: number; is_active: boolean }> = [];
    const initial = parsePrice(listing.price_16hr_full);
    const renewal = parsePrice(listing.price_8hr_renewal);
    const addGun = parsePrice(listing.price_add_a_gun);
    if (initial) seeds.push({ class_type: "initial", price: initial, is_active: false });
    if (renewal) seeds.push({ class_type: "renewal", price: renewal, is_active: false });
    if (addGun) seeds.push({ class_type: "add_a_gun", price: addGun, is_active: false });
    if (seeds.length) await upsertClassTypes(vendor.id, seeds);
  }

  const prefilled = Object.keys(patch).length > 0;
  if (prefilled) {
    await updateVendorProfile(vendor.id, patch);
    return { vendor: { ...vendor, ...patch }, prefilled: true };
  }

  return { vendor, prefilled: false };
}

/** Fetch the vendor profile for a Clerk user. Returns null if not found. */
export async function getVendorProfile(
  clerkUserId: string
): Promise<VendorProfile | null> {
  const { data } = await supabaseAdmin()
    .from("vendors")
    .select("*")
    .eq("clerk_user_id", clerkUserId)
    .maybeSingle();
  return (data as VendorProfile | null) ?? null;
}

/** Fetch onboarding vendor profile by primary key (team access, invites). */
export async function getVendorProfileById(
  vendorId: string
): Promise<VendorProfile | null> {
  const trimmed = vendorId.trim();
  if (!trimmed) return null;
  const { data } = await supabaseAdmin()
    .from("vendors")
    .select("*")
    .eq("id", trimmed)
    .maybeSingle();
  return (data as VendorProfile | null) ?? null;
}

/** Published instructors whose live booking calendar should stay in sync. */
export async function listPublishedVendorProfiles(): Promise<VendorProfile[]> {
  const { data, error } = await supabaseAdmin()
    .from("vendors")
    .select("*")
    .eq("is_published", true);
  if (error) throw new Error(`Failed to list published vendors: ${error.message}`);
  return (data ?? []) as VendorProfile[];
}

/** Fetch onboarding vendor profile by claimed listing slug. */
export async function getVendorProfileBySlug(
  slug: string
): Promise<VendorProfile | null> {
  const trimmed = slug.trim();
  if (!trimmed) return null;
  const { data } = await supabaseAdmin()
    .from("vendors")
    .select("*")
    .eq("slug", trimmed)
    .maybeSingle();
  return (data as VendorProfile | null) ?? null;
}

/** Patch the vendor profile. */
export async function updateVendorProfile(
  vendorId: string,
  updates: Partial<VendorProfile>
): Promise<void> {
  const { error } = await supabaseAdmin()
    .from("vendors")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", vendorId);
  if (error) throw new Error(`Failed to update vendor: ${error.message}`);
}

/** Advance the onboarding step (only forward, never backward). */
export async function advanceOnboardingStep(
  vendorId: string,
  targetStep: number
): Promise<void> {
  const db = supabaseAdmin();
  const { data } = await db
    .from("vendors")
    .select("onboarding_step")
    .eq("id", vendorId)
    .single();
  const current = (data as { onboarding_step: number } | null)?.onboarding_step ?? 1;
  if (targetStep > current) {
    await db
      .from("vendors")
      .update({ onboarding_step: targetStep, updated_at: new Date().toISOString() })
      .eq("id", vendorId);
  }
}

// ── Class types ──────────────────────────────────────────────────────────────

function mapSchedulingMode(raw: unknown): ClassSchedulingMode {
  return raw === "instructor_contacts" ? "instructor_contacts" : "fixed_slot";
}

function mapClassType(row: Record<string, unknown>): VendorClassType {
  return {
    id: String(row.id),
    vendor_id: String(row.vendor_id),
    class_type: String(row.class_type),
    price: Number(row.price),
    is_active: Boolean(row.is_active),
    display_name: row.display_name == null ? null : String(row.display_name),
    description: row.description == null ? null : String(row.description),
    sort_order: row.sort_order == null ? 0 : Number(row.sort_order),
    scheduling_mode: mapSchedulingMode(row.scheduling_mode),
  };
}

function mapCheckoutFee(row: Record<string, unknown>): VendorCheckoutFee {
  const classTypes = Array.isArray(row.class_types)
    ? row.class_types.filter((key): key is string => typeof key === "string")
    : [];
  return {
    id: String(row.id),
    vendor_id: String(row.vendor_id),
    name: String(row.name ?? ""),
    amount: Number(row.amount),
    note: row.note == null ? null : String(row.note),
    applies_to_all: Boolean(row.applies_to_all),
    class_types: classTypes,
    is_active: row.is_active == null ? true : Boolean(row.is_active),
    sort_order: row.sort_order == null ? 0 : Number(row.sort_order),
  };
}

export async function getClassTypes(vendorId: string): Promise<VendorClassType[]> {
  const { data } = await supabaseAdmin()
    .from("vendor_class_types")
    .select("*")
    .eq("vendor_id", vendorId)
    .order("sort_order", { ascending: true });
  return ((data ?? []) as Record<string, unknown>[]).map(mapClassType);
}

export async function getCheckoutFees(vendorId: string): Promise<VendorCheckoutFee[]> {
  const { data, error } = await supabaseAdmin()
    .from("vendor_checkout_fees")
    .select("*")
    .eq("vendor_id", vendorId)
    .order("sort_order", { ascending: true });
  if (error) throw new Error(`Failed to load checkout fees: ${error.message}`);
  return ((data ?? []) as Record<string, unknown>[]).map(mapCheckoutFee);
}

export class UpcomingSessionsBlockDeleteError extends Error {
  classNames: string[];

  constructor(classNames: string[]) {
    const message =
      classNames.length === 1
        ? `${classNames[0]} has upcoming sessions. Turn the class off, or remove those sessions, before deleting it.`
        : `These classes have upcoming sessions: ${classNames.join(", ")}. Turn them off, or remove those sessions, before deleting them.`;
    super(message);
    this.name = "UpcomingSessionsBlockDeleteError";
    this.classNames = classNames;
  }
}

/**
 * Save the full class-type list. Canonical rows are updated in place.
 * Custom rows missing from `types` are deleted when `replaceCustom` is set,
 * unless they still have an upcoming active session.
 */
export async function saveClassTypes(
  vendorId: string,
  types: NormalizedClassType[],
  replaceCustom: boolean
): Promise<VendorClassType[]> {
  const db = supabaseAdmin();
  const existing = await getClassTypes(vendorId);
  const nextKeys = new Set(types.map((type) => type.class_type));

  if (replaceCustom) {
    const removed = existing.filter(
      (row) => isCustomClassKey(row.class_type) && !nextKeys.has(row.class_type)
    );
    if (removed.length) {
      const { data: upcoming, error: upcomingError } = await db
        .from("vendor_calendar_classes")
        .select("class_type")
        .eq("vendor_id", vendorId)
        .eq("is_active", true)
        .gt("start_time", new Date().toISOString())
        .in(
          "class_type",
          removed.map((row) => row.class_type)
        );
      if (upcomingError) {
        throw new Error(`Failed to check upcoming sessions: ${upcomingError.message}`);
      }
      const blockedKeys = new Set(
        ((upcoming ?? []) as Array<{ class_type: string | null }>)
          .map((row) => row.class_type)
          .filter((key): key is string => Boolean(key))
      );
      const blocked = removed.filter((row) => blockedKeys.has(row.class_type));
      if (blocked.length) {
        throw new UpcomingSessionsBlockDeleteError(
          blocked.map((row) => row.display_name?.trim() || "This class")
        );
      }
      const { error: deleteError } = await db
        .from("vendor_class_types")
        .delete()
        .eq("vendor_id", vendorId)
        .in(
          "id",
          removed.map((row) => row.id)
        );
      if (deleteError) throw new Error(`Failed to delete class: ${deleteError.message}`);
    }
  }

  const existingByKey = new Map(existing.map((row) => [row.class_type, row]));
  for (const type of types) {
    const current = existingByKey.get(type.class_type);
    const fields = {
      price: type.price,
      is_active: type.is_active,
      display_name: type.display_name,
      description: type.description,
      sort_order: type.sort_order,
      scheduling_mode: type.scheduling_mode,
    };
    if (current) {
      const { error } = await db.from("vendor_class_types").update(fields).eq("id", current.id);
      if (error) throw new Error(`Failed to update class type: ${error.message}`);
    } else {
      const { error } = await db.from("vendor_class_types").insert({
        vendor_id: vendorId,
        class_type: type.class_type,
        ...fields,
      });
      if (error) throw new Error(`Failed to add class type: ${error.message}`);
    }
  }

  return getClassTypes(vendorId);
}

/** Replace the instructor's checkout fees. Saving does not require Stripe. */
export async function saveCheckoutFees(
  vendorId: string,
  fees: NormalizedFee[]
): Promise<VendorCheckoutFee[]> {
  const db = supabaseAdmin();
  const existing = await getCheckoutFees(vendorId);
  const keptIds = new Set(fees.map((fee) => fee.id).filter((id): id is string => Boolean(id)));
  const removedIds = existing.map((fee) => fee.id).filter((id) => !keptIds.has(id));
  if (removedIds.length) {
    const { error } = await db
      .from("vendor_checkout_fees")
      .delete()
      .eq("vendor_id", vendorId)
      .in("id", removedIds);
    if (error) throw new Error(`Failed to delete checkout fee: ${error.message}`);
  }

  const existingIds = new Set(existing.map((fee) => fee.id));
  for (const fee of fees) {
    const fields = {
      name: fee.name,
      amount: fee.amount,
      note: fee.note,
      applies_to_all: fee.applies_to_all,
      class_types: fee.class_types,
      is_active: fee.is_active,
      sort_order: fee.sort_order,
    };
    if (fee.id && existingIds.has(fee.id)) {
      const { error } = await db.from("vendor_checkout_fees").update(fields).eq("id", fee.id);
      if (error) throw new Error(`Failed to update checkout fee: ${error.message}`);
    } else {
      const { error } = await db.from("vendor_checkout_fees").insert({
        vendor_id: vendorId,
        ...fields,
      });
      if (error) throw new Error(`Failed to add checkout fee: ${error.message}`);
    }
  }

  return getCheckoutFees(vendorId);
}

export async function upsertClassTypes(
  vendorId: string,
  types: Array<{ class_type: string; price: number; is_active: boolean }>
): Promise<void> {
  const db = supabaseAdmin();
  const { data: existing } = await db
    .from("vendor_class_types")
    .select("id, class_type")
    .eq("vendor_id", vendorId);

  const existingMap = new Map(
    ((existing as VendorClassType[]) ?? []).map((r) => [r.class_type, r.id])
  );

  for (const t of types) {
    const existingId = existingMap.get(t.class_type);
    if (existingId) {
      await db
        .from("vendor_class_types")
        .update({ price: t.price, is_active: t.is_active })
        .eq("id", existingId);
    } else {
      await db.from("vendor_class_types").insert({
        vendor_id: vendorId,
        class_type: t.class_type,
        price: t.price,
        is_active: t.is_active,
      });
    }
  }
}

/**
 * Ensure a single class type is present and active for a vendor without
 * clobbering an existing price. Used when an instructor adds a class of a type
 * they didn't enable during onboarding.
 *
 * - No row yet: insert one with is_active=true seeded from `price`.
 * - Row exists but inactive: flip is_active on, preserving the existing price.
 * - Row exists and active: no-op.
 */
export async function ensureClassTypeActive(
  vendorId: string,
  class_type: string,
  price: number
): Promise<void> {
  const db = supabaseAdmin();
  const { data: existing } = await db
    .from("vendor_class_types")
    .select("id, is_active")
    .eq("vendor_id", vendorId)
    .eq("class_type", class_type)
    .maybeSingle();

  if (!existing) {
    await db.from("vendor_class_types").insert({
      vendor_id: vendorId,
      class_type,
      price,
      is_active: true,
    });
    return;
  }

  const row = existing as { id: string; is_active: boolean };
  if (!row.is_active) {
    // Only flip the flag — never overwrite an existing (possibly non-null) price.
    await db
      .from("vendor_class_types")
      .update({ is_active: true })
      .eq("id", row.id);
  }
}

// ── Calendar classes ──────────────────────────────────────────────────────────

export async function getCalendarClasses(
  vendorId: string
): Promise<VendorCalendarClass[]> {
  const { data } = await supabaseAdmin()
    .from("vendor_calendar_classes")
    .select("*")
    .eq("vendor_id", vendorId)
    .eq("is_active", true)
    .order("start_time");
  return (data ?? []) as VendorCalendarClass[];
}

export function normalizeDayIndex(raw: unknown): number | null {
  if (raw === "" || raw == null) return null;
  const n = Number(raw);
  if (n === 1 || n === 2) return n;
  return null;
}

export async function insertCalendarClasses(
  vendorId: string,
  classes: Array<{
    external_event_id?: string | null;
    class_type?: string | null;
    title?: string | null;
    location?: string | null;
    start_time: string;
    end_time: string;
    max_students?: number | null;
    price?: number | null;
    gun_pricing?: GunPricing | null;
    is_recurring?: boolean;
    recurrence_rule?: string | null;
    day_index?: number | null;
  }>
): Promise<void> {
  if (!classes.length) return;
  const rows = classes.map((c) => ({
    vendor_id: vendorId,
    ...c,
    day_index: normalizeDayIndex(c.day_index),
  }));
  const { error } = await supabaseAdmin()
    .from("vendor_calendar_classes")
    .insert(rows);
  if (error) throw new Error(`Failed to insert calendar classes: ${error.message}`);
}

export async function createCalendarClass(
  vendorId: string,
  cls: {
    class_type?: string | null;
    title?: string | null;
    description?: string | null;
    location?: string | null;
    range_location?: string | null;
    start_time: string;
    end_time: string;
    max_students?: number | null;
    price?: number | null;
    gun_pricing?: GunPricing | null;
    is_recurring?: boolean;
    recurrence_rule?: string | null;
    day_index?: number | null;
  }
): Promise<VendorCalendarClass> {
  const { data, error } = await supabaseAdmin()
    .from("vendor_calendar_classes")
    .insert({ vendor_id: vendorId, is_active: true, ...cls })
    .select("*")
    .single();
  if (error) throw new Error(`Failed to create calendar class: ${error.message}`);
  return data as VendorCalendarClass;
}

/** Update a single calendar class (scoped to its owning vendor). */
export async function updateCalendarClass(
  classId: string,
  vendorId: string,
  fields: {
    title?: string | null;
    description?: string | null;
    location?: string | null;
    range_location?: string | null;
    start_time?: string;
    end_time?: string;
    max_students?: number | null;
    price?: number | null;
    gun_pricing?: GunPricing | null;
    day_index?: number | null;
  }
): Promise<VendorCalendarClass | null> {
  const { data, error } = await supabaseAdmin()
    .from("vendor_calendar_classes")
    .update(fields)
    .eq("id", classId)
    .eq("vendor_id", vendorId)
    .select("*")
    .single();
  if (error) throw new Error(`Failed to update calendar class: ${error.message}`);
  return (data as VendorCalendarClass) ?? null;
}

/** Cancel (soft-delete) a calendar class by flipping is_active off. */
export async function cancelCalendarClass(
  classId: string,
  vendorId: string
): Promise<void> {
  const { error } = await supabaseAdmin()
    .from("vendor_calendar_classes")
    .update({ is_active: false })
    .eq("id", classId)
    .eq("vendor_id", vendorId);
  if (error) throw new Error(`Failed to cancel calendar class: ${error.message}`);
}

export async function syncCalendarClasses(
  vendorId: string,
  incoming: Array<{
    external_event_id: string;
    title: string;
    start_time: string;
    end_time: string;
    is_recurring: boolean;
    recurrence_rule?: string | null;
  }>
): Promise<{ inserted: number; updated: number; deactivated: number }> {
  const db = supabaseAdmin();
  const { data: existing } = await db
    .from("vendor_calendar_classes")
    .select("*")
    .eq("vendor_id", vendorId);

  const existingMap = new Map(
    ((existing as VendorCalendarClass[]) ?? []).map((r) => [r.external_event_id, r])
  );
  const incomingIds = new Set(incoming.map((e) => e.external_event_id));

  let inserted = 0;
  let updated = 0;
  let deactivated = 0;

  // Insert new + update changed
  for (const event of incoming) {
    const current = existingMap.get(event.external_event_id);
    if (!current) {
      await db.from("vendor_calendar_classes").insert({
        vendor_id: vendorId,
        external_event_id: event.external_event_id,
        title: event.title,
        start_time: event.start_time,
        end_time: event.end_time,
        is_recurring: event.is_recurring,
        recurrence_rule: event.recurrence_rule ?? null,
        is_active: true,
        class_type: null,
        last_synced_at: new Date().toISOString(),
      });
      inserted++;
    } else if (
      current.start_time !== event.start_time ||
      current.end_time !== event.end_time
    ) {
      await db
        .from("vendor_calendar_classes")
        .update({
          start_time: event.start_time,
          end_time: event.end_time,
          last_synced_at: new Date().toISOString(),
        })
        .eq("id", current.id);
      updated++;
    }
  }

  // Deactivate removed events
  for (const [extId, row] of existingMap) {
    if (extId && !incomingIds.has(extId) && row.is_active) {
      await db
        .from("vendor_calendar_classes")
        .update({ is_active: false, last_synced_at: new Date().toISOString() })
        .eq("id", row.id);
      deactivated++;
    }
  }

  return { inserted, updated, deactivated };
}

// ── Email templates ───────────────────────────────────────────────────────────

export async function getEmailTemplates(
  vendorId: string
): Promise<VendorEmailTemplate[]> {
  const { data } = await supabaseAdmin()
    .from("vendor_email_templates")
    .select("*")
    .eq("vendor_id", vendorId);
  return (data ?? []) as VendorEmailTemplate[];
}

export async function upsertEmailTemplate(
  vendorId: string,
  type: string,
  fields: Partial<
    Pick<
      VendorEmailTemplate,
      "subject" | "body" | "is_active" | "send_timing" | "send_mode" | "scheduled_at" | "from_email"
    >
  >
): Promise<void> {
  const db = supabaseAdmin();
  const { data: existing } = await db
    .from("vendor_email_templates")
    .select("id")
    .eq("vendor_id", vendorId)
    .eq("type", type)
    .maybeSingle();

  if (existing) {
    await db
      .from("vendor_email_templates")
      .update(fields)
      .eq("id", (existing as { id: string }).id);
  } else {
    await db.from("vendor_email_templates").insert({
      vendor_id: vendorId,
      type,
      ...fields,
    });
  }
}

// ── Email events / send log ─────────────────────────────────────────────────

/**
 * Append a row to the email send log. Best-effort: logging must never break the
 * actual send, so failures are swallowed (and surfaced in server logs only).
 */
export async function recordEmailEvent(event: {
  vendorId: string;
  templateType?: string | null;
  recipient?: string | null;
  subject?: string | null;
  status?: string;
  isTest?: boolean;
  resendId?: string | null;
}): Promise<void> {
  try {
    await supabaseAdmin().from("vendor_email_events").insert({
      vendor_id: event.vendorId,
      template_type: event.templateType ?? null,
      recipient: event.recipient ?? null,
      subject: event.subject ?? null,
      status: event.status ?? "sent",
      is_test: event.isTest ?? false,
      resend_id: event.resendId ?? null,
    });
  } catch (error) {
    console.error("[onboarding-db] recordEmailEvent", error);
  }
}
