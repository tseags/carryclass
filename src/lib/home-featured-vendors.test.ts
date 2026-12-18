import { describe, expect, it } from "vitest";
import type { Vendor } from "@/types";
import {
  HOME_FEATURED_VENDOR_SLUGS,
  pickHomePopularVendors,
} from "@/lib/home-featured-vendors";

function makeVendor(
  slug: string,
  overrides: Partial<Vendor> & { name: string; county: string }
): Vendor {
  return {
    id: slug,
    slug,
    type: "instructor",
    city: "Test City",
    state: "CA",
    countiesServed: [overrides.county],
    classTypes: ["both"],
    formats: ["in-person"],
    createdAt: "2026-01-01",
    ...overrides,
  };
}

describe("pickHomePopularVendors", () => {
  it("picks featured vendors first in HOME_FEATURED_VENDOR_SLUGS order even without Google reviews", () => {
    const [mcbrideSlug, paladinSlug, clubbSlug] = HOME_FEATURED_VENDOR_SLUGS;

    const vendors: Vendor[] = [
      makeVendor("alpha-sd", {
        name: "Alpha San Diego CCW",
        county: "san-diego",
        priceInitial: 200,
        priceRenewal: 100,
        description: "Has Google reviews and pricing",
        googlePlaceId: "place-sd",
      }),
      makeVendor("alpha-riv", {
        name: "Alpha Riverside CCW",
        county: "riverside",
        priceInitial: 200,
        priceRenewal: 100,
        description: "Has Google reviews and pricing",
        googlePlaceId: "place-riv",
      }),
      makeVendor("alpha-la", {
        name: "Alpha LA CCW",
        county: "los-angeles",
        priceInitial: 200,
        priceRenewal: 100,
        description: "Has Google reviews and pricing",
        googlePlaceId: "place-la",
      }),
      makeVendor(clubbSlug, {
        name: "Clubb 1 Investigations LLC",
        county: "riverside",
        priceInitial: 299,
        priceRenewal: 199,
        description: "Claimed Riverside instructor",
        featured: true,
        acceptsBookings: true,
      }),
      makeVendor(paladinSlug, {
        name: "Paladin Defense Group",
        county: "los-angeles",
        priceInitial: 600,
        priceRenewal: 400,
        description: "Claimed LA instructor",
        featured: true,
        acceptsBookings: true,
      }),
      makeVendor(mcbrideSlug, {
        name: "McBride's Firearms Safety & Proficiency Training",
        county: "san-diego",
        priceInitial: 200,
        priceRenewal: 200,
        description: "Claimed San Diego instructor",
        featured: true,
        acceptsBookings: true,
      }),
    ];

    const picked = pickHomePopularVendors(vendors);
    expect(picked.map((v) => v.slug)).toEqual([
      mcbrideSlug,
      paladinSlug,
      clubbSlug,
    ]);
  });

  it("fills remaining slots with county-based popular fallback when fewer than 3 vendors are featured", () => {
    const [mcbrideSlug] = HOME_FEATURED_VENDOR_SLUGS;

    const vendors: Vendor[] = [
      makeVendor(mcbrideSlug, {
        name: "McBride's Firearms Safety & Proficiency Training",
        county: "san-diego",
        priceInitial: 200,
        priceRenewal: 200,
        description: "Claimed San Diego instructor",
        featured: true,
      }),
      makeVendor("other-sd", {
        name: "Another San Diego CCW",
        county: "san-diego",
        priceInitial: 250,
        priceRenewal: 150,
        description: "San Diego vendor with Google",
        googlePlaceId: "place-sd-2",
      }),
      makeVendor("riv-popular", {
        name: "Riverside CCW",
        county: "riverside",
        priceInitial: 200,
        priceRenewal: 100,
        description: "Riverside vendor with Google",
        googlePlaceId: "place-riv",
      }),
      makeVendor("la-popular", {
        name: "LA CCW",
        county: "los-angeles",
        priceInitial: 200,
        priceRenewal: 100,
        description: "LA vendor with Google",
        googlePlaceId: "place-la",
      }),
    ];

    const picked = pickHomePopularVendors(vendors);
    expect(picked.map((v) => v.slug)).toEqual([
      mcbrideSlug,
      "riv-popular",
      "la-popular",
    ]);
  });

  it("falls back to county-based popular vendors when none are featured", () => {
    const vendors: Vendor[] = [
      makeVendor("sd-b", {
        name: "Bravo SD",
        county: "san-diego",
        priceInitial: 200,
        priceRenewal: 100,
        description: "Desc",
        googlePlaceId: "p1",
      }),
      makeVendor("sd-a", {
        name: "Alpha SD",
        county: "san-diego",
        priceInitial: 200,
        priceRenewal: 100,
        description: "Desc",
        googlePlaceId: "p2",
      }),
      makeVendor("riv-a", {
        name: "Alpha Riverside",
        county: "riverside",
        priceInitial: 200,
        priceRenewal: 100,
        description: "Desc",
        googlePlaceId: "p3",
      }),
      makeVendor("la-a", {
        name: "Alpha LA",
        county: "los-angeles",
        priceInitial: 200,
        priceRenewal: 100,
        description: "Desc",
        googlePlaceId: "p4",
      }),
    ];

    const picked = pickHomePopularVendors(vendors);
    expect(picked.map((v) => v.slug)).toEqual(["sd-a", "riv-a", "la-a"]);
  });
});
