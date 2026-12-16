import type { Vendor } from "@/types";
import { isProductDemoDirectLinkOnly } from "@/lib/product-demo-profile";

/** Who may see a vendor row: public directory pages vs authenticated claim flows. */
export type VendorAudience = "public" | "claim";

/**
 * Slug-resolvable for public pages (profile URL works).
 * Product demo is direct-link-only: resolvable by slug, but omitted from browse lists.
 */
export function isVendorVisibleToAudience(
  vendor: Vendor,
  audience: VendorAudience = "public"
): boolean {
  if (audience === "claim") return true;
  if (isProductDemoDirectLinkOnly(vendor)) return true;
  return !vendor.hiddenFromDirectory;
}

/**
 * Browse / directory / sitemap / related lists.
 * Drops hidden rows and direct-link-only product demos for public consumers.
 */
export function filterVendorsByAudience(
  vendors: Vendor[],
  audience: VendorAudience = "public"
): Vendor[] {
  if (audience === "claim") return vendors;
  return vendors.filter((v) => {
    if (isProductDemoDirectLinkOnly(v)) return false;
    return !v.hiddenFromDirectory;
  });
}
