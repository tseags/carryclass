import { describe, expect, it } from "vitest";
import {
  isAreaOnlyLocation,
  normalizeCountyField,
  normalizePrimaryLocation,
} from "@/lib/normalize-primary-location";

describe("normalizePrimaryLocation", () => {
  it("formats bare city names as City, CA", () => {
    expect(normalizePrimaryLocation("oceanside")).toEqual({
      kind: "area",
      display: "Oceanside, CA",
      city: "Oceanside",
      countySlug: null,
      streetAddress: null,
    });
  });

  it("formats county names as Name, CA and sets countySlug", () => {
    expect(normalizePrimaryLocation("san diego")).toEqual({
      kind: "area",
      display: "San Diego, CA",
      city: "San Diego",
      countySlug: "san-diego",
      streetAddress: null,
    });
  });

  it("strips County / California suffixes before formatting", () => {
    expect(normalizePrimaryLocation("San Diego County")).toMatchObject({
      kind: "area",
      display: "San Diego, CA",
      countySlug: "san-diego",
    });
    expect(normalizePrimaryLocation("oceanside, california")).toMatchObject({
      kind: "area",
      display: "Oceanside, CA",
    });
  });

  it("keeps dedicated street addresses intact", () => {
    const street = "4520 Mission Gorge Place, San Diego, CA 92120";
    expect(normalizePrimaryLocation(street)).toEqual({
      kind: "street",
      display: street,
      city: null,
      countySlug: null,
      streetAddress: street,
    });
  });

  it("treats numbered street lines as street pins", () => {
    expect(normalizePrimaryLocation("123 Main St")).toMatchObject({
      kind: "street",
      display: "123 Main St",
      streetAddress: "123 Main St",
    });
  });
});

describe("isAreaOnlyLocation", () => {
  it("detects city/county-only values", () => {
    expect(isAreaOnlyLocation("Oceanside, CA")).toBe(true);
    expect(isAreaOnlyLocation("123 Main St")).toBe(false);
  });
});

describe("normalizeCountyField", () => {
  it("maps free text to the county display name", () => {
    expect(normalizeCountyField("san diego")).toBe("San Diego");
    expect(normalizeCountyField("LOS ANGELES COUNTY")).toBe("Los Angeles");
  });
});
