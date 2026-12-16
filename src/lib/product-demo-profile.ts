import { createHash } from "crypto";
import type { Vendor } from "@/types";
import { NOINDEX_ROBOTS } from "@/lib/seo";
import type { Metadata } from "next";

/** Stable display name for the sales/product showcase listing. */
export const PRODUCT_DEMO_VENDOR_NAME = "CarryClass Product Demo";

/** Short link: getcarryclass.com/product-demo → /instructors/{profile_slug} */
export const PRODUCT_DEMO_VANITY_SLUG = "product-demo";

/** Contact identity used for fingerprint + seed (do not change after first seed). */
export const PRODUCT_DEMO_EMAIL = "product-demo@getcarryclass.com";
export const PRODUCT_DEMO_PHONE = "(619) 555-0142";

/**
 * Listing UUID in carry_class_vendor_data (set on first seed; keep stable).
 * Also listed in VENDOR_MERGE_OVERRIDES.forceSeparate so the demo never collapses
 * if a website is later added to the listing row.
 */
export const PRODUCT_DEMO_LISTING_ID = "14eeaa42-5c65-40f2-b7f6-46a030fe9cd6";

/** Fixed custom class keys so seed + docs stay reproducible. */
export const PRODUCT_DEMO_CLASS_KEYS = {
  basicPistol: "custom_b4a51c01",
  oneOnOneInitial: "custom_11ccw001",
  oneOnOneRenewal: "custom_11ccw002",
} as const;

function slugifyName(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64);
}

/**
 * Group key used by merge-canonical-vendors when the listing has no website
 * (seed keeps `website_url` null so this stays email-based and deploy-independent).
 */
export function productDemoGroupKey(): string {
  return `email:${PRODUCT_DEMO_EMAIL.toLowerCase()}`;
}

/**
 * Public /instructors/[slug] after canonical merge.
 * Must match merge-canonical-vendors `canonicalSlug(name, groupKey)`.
 */
export function productDemoCanonicalSlug(): string {
  const base = slugifyName(PRODUCT_DEMO_VENDOR_NAME) || "vendor";
  const hash = createHash("sha256")
    .update(productDemoGroupKey())
    .digest("hex")
    .slice(0, 10);
  return `${base}-${hash}`;
}

export function isProductDemoDirectLinkOnly(
  vendor: Pick<Vendor, "name" | "slug"> | { name?: string | null; slug?: string | null }
): boolean {
  const name = (vendor.name ?? "").trim();
  const slug = (vendor.slug ?? "").trim().toLowerCase();
  if (name === PRODUCT_DEMO_VENDOR_NAME) return true;
  if (slug.startsWith("carryclass-product-demo-")) return true;
  return false;
}

export function productDemoRobots(): Metadata["robots"] {
  return NOINDEX_ROBOTS;
}
