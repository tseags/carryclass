import { describe, expect, it } from "vitest";
import type { Vendor } from "@/types";
import {
  filterVendorsByAudience,
  isVendorVisibleToAudience,
} from "./vendor-audience";

function makeVendor(partial: Partial<Vendor> & Pick<Vendor, "id" | "name" | "slug">): Vendor {
  const { id, name, slug } = partial;
  return {
    type: "instructor",
    city: "Test City",
    county: "alpine",
    state: "CA",
    countiesServed: ["alpine"],
    classTypes: ["both"],
    formats: ["in-person"],
    createdAt: "2026-01-01",
    ...partial,
    id,
    name,
    slug,
  };
}

describe("filterVendorsByAudience", () => {
  const visible = makeVendor({ id: "1", name: "Public Instructor", slug: "public-alpine-abc" });
  const hidden = makeVendor({
    id: "2",
    name: "INTERNAL — Claim Funnel Test",
    slug: "internal-alpine-def",
    hiddenFromDirectory: true,
  });
  const productDemo = makeVendor({
    id: "3",
    name: "CarryClass Product Demo",
    slug: "carryclass-product-demo-san-diego-abcdef0123",
  });

  it("excludes hidden rows for public audience", () => {
    expect(filterVendorsByAudience([visible, hidden], "public")).toEqual([visible]);
  });

  it("excludes product demo from public browse lists", () => {
    expect(filterVendorsByAudience([visible, productDemo], "public")).toEqual([visible]);
  });

  it("includes hidden rows for claim audience", () => {
    expect(filterVendorsByAudience([visible, hidden], "claim")).toEqual([visible, hidden]);
  });

  it("includes product demo for claim audience", () => {
    expect(filterVendorsByAudience([visible, productDemo], "claim")).toEqual([
      visible,
      productDemo,
    ]);
  });

  it("defaults to public audience", () => {
    expect(filterVendorsByAudience([visible, hidden])).toEqual([visible]);
  });
});

describe("isVendorVisibleToAudience", () => {
  const hidden = makeVendor({
    id: "2",
    name: "INTERNAL — Claim Funnel Test",
    slug: "internal-alpine-def",
    hiddenFromDirectory: true,
  });
  const productDemo = makeVendor({
    id: "3",
    name: "CarryClass Product Demo",
    slug: "carryclass-product-demo-san-diego-abcdef0123",
  });

  it("hides directory-hidden vendors from public slug lookup", () => {
    expect(isVendorVisibleToAudience(hidden, "public")).toBe(false);
  });

  it("allows claim flows to resolve hidden vendors", () => {
    expect(isVendorVisibleToAudience(hidden, "claim")).toBe(true);
  });

  it("allows product demo slug lookup for public (direct-link only)", () => {
    expect(isVendorVisibleToAudience(productDemo, "public")).toBe(true);
  });
});
