import type { Vendor } from "@/types";

/**
 * Preferred order for featured vendors on the home page.
 * Vendors flagged `featured` in the database are picked first (in this order
 * when listed here, then remaining featured vendors by acceptsBookings and
 * name A–Z) before falling back to county-based popular criteria.
 */
export const HOME_FEATURED_VENDOR_SLUGS = [
  "mcbride-s-firearms-safety-proficiency-training-13d8ceb198",
  "paladin-defense-group-5195cb82fd",
  "clubb-1-investigations-llc-287cb947fd",
] as const;

/** Fallback counties for the home page “Popular CCW courses” grid when fewer than 3 vendors are featured. */
export const HOME_POPULAR_COUNTY_ORDER = [
  "san-diego",
  "riverside",
  "los-angeles",
] as const;

const HOME_FEATURED_SLUG_RANK = new Map<string, number>(
  HOME_FEATURED_VENDOR_SLUGS.map((slug, index) => [slug, index])
);

function featuredSlugRank(slug: string): number {
  return HOME_FEATURED_SLUG_RANK.get(slug) ?? Number.POSITIVE_INFINITY;
}

function vendorMatchesPopularListingCriteria(v: Vendor): boolean {
  const hasPricing = v.priceInitial != null && v.priceRenewal != null;
  const hasDesc = Boolean(v.description?.trim() || v.listingCardText?.trim());
  const hasGoogle = Boolean(v.googlePlaceId?.trim() || v.googleReviewsUrl?.trim());
  return hasPricing && hasDesc && hasGoogle;
}

function vendorServesCounty(v: Vendor, countySlug: string): boolean {
  return v.county === countySlug || v.countiesServed.includes(countySlug);
}

/**
 * Picks up to three vendors for the home page:
 *  1. Vendors flagged `featured` (ordered by {@link HOME_FEATURED_VENDOR_SLUGS},
 *     then `acceptsBookings`, then alphabetical by name).
 *  2. Remaining slots filled via {@link HOME_POPULAR_COUNTY_ORDER} (skipping
 *     counties already covered) and popular listing criteria.
 *  3. Final fallback across all vendors matching popular listing criteria.
 */
export function pickHomePopularVendors(allVendors: Vendor[]): Vendor[] {
  const picked: Vendor[] = [];
  const usedSlugs = new Set<string>();

  const featuredPool = allVendors
    .filter((v) => v.featured === true)
    .sort((a, b) => {
      const rankDiff = featuredSlugRank(a.slug) - featuredSlugRank(b.slug);
      if (rankDiff !== 0) return rankDiff;

      const bookingDiff =
        Number(b.acceptsBookings ?? false) - Number(a.acceptsBookings ?? false);
      if (bookingDiff !== 0) return bookingDiff;

      return a.name.localeCompare(b.name);
    });

  for (const v of featuredPool) {
    if (picked.length >= 3) break;
    if (usedSlugs.has(v.slug)) continue;
    picked.push(v);
    usedSlugs.add(v.slug);
  }

  if (picked.length >= 3) return picked;

  for (const countySlug of HOME_POPULAR_COUNTY_ORDER) {
    if (picked.length >= 3) break;
    if (picked.some((v) => vendorServesCounty(v, countySlug))) continue;
    const pool = allVendors.filter(
      (v) =>
        vendorServesCounty(v, countySlug) &&
        vendorMatchesPopularListingCriteria(v) &&
        !usedSlugs.has(v.slug)
    );
    pool.sort((a, b) => a.name.localeCompare(b.name));
    const choice = pool[0];
    if (choice) {
      picked.push(choice);
      usedSlugs.add(choice.slug);
    }
  }

  if (picked.length >= 3) return picked;

  const fallback = [...allVendors]
    .filter(
      (v) => vendorMatchesPopularListingCriteria(v) && !usedSlugs.has(v.slug)
    )
    .sort((a, b) => a.name.localeCompare(b.name));

  for (const v of fallback) {
    if (picked.length >= 3) break;
    picked.push(v);
    usedSlugs.add(v.slug);
  }

  return picked;
}
