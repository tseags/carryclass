import {
  CALIFORNIA_COUNTIES,
  COUNTY_DISPLAY_NAMES,
  countySlugFromClassLocation,
  type CaliforniaCountySlug,
} from "@/data/counties";

export type PrimaryLocationKind = "street" | "area";

export interface NormalizedPrimaryLocation {
  kind: PrimaryLocationKind;
  /** Value to store/show in the primary address field. */
  display: string;
  /** City / place name when kind is area. */
  city: string | null;
  /** County slug when the text uniquely names a CA county. */
  countySlug: string | null;
  /** Street line for geocoding when kind is street; null for area-only. */
  streetAddress: string | null;
}

const STREET_HINT =
  /\b(st|street|ave|avenue|blvd|boulevard|rd|road|dr|drive|ln|lane|way|ct|court|pl|place|hwy|highway|pkwy|parkway|cir|circle|ter|terrace|trl|trail|sq|square|ste|suite|apt|apartment|unit|bldg|building|#)\b/i;

const ZIP_HINT = /\b\d{5}(?:-\d{4})?\b/;
const LEADING_STREET_NUMBER = /^\s*\d{1,6}[a-zA-Z]?\s+/;
const STATE_SUFFIX =
  /(?:,?\s*)(?:\bca\b|\bcalifornia\b)(?:\s*,?\s*(?:usa|united states(?: of america)?))?\.?\s*$/i;
const COUNTY_SUFFIX = /\s+county\.?\s*$/i;
const USA_SUFFIX = /(?:,?\s*)(?:usa|united states(?: of america)?)\.?\s*$/i;

function titleCasePlace(value: string): string {
  return value
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      if (/^[A-Za-z]+(?:'[A-Za-z]+)?$/.test(word)) {
        return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
      }
      return word;
    })
    .join(" ");
}

function stripAreaDecorations(raw: string): string {
  return raw
    .trim()
    .replace(USA_SUFFIX, "")
    .replace(STATE_SUFFIX, "")
    .replace(COUNTY_SUFFIX, "")
    .replace(/,+\s*$/g, "")
    .trim();
}

function looksLikeStreetAddress(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (LEADING_STREET_NUMBER.test(trimmed)) return true;
  if (ZIP_HINT.test(trimmed)) return true;
  if (STREET_HINT.test(trimmed)) return true;
  // Full Places-style lines usually have 3+ comma parts (street, city, state).
  const parts = trimmed.split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 3) return true;
  return false;
}

function matchCountySlug(name: string): string | null {
  const fromHelper = countySlugFromClassLocation(name);
  if (fromHelper) return fromHelper;

  const lower = name.trim().toLowerCase();
  if (!lower) return null;
  for (const slug of CALIFORNIA_COUNTIES) {
    if (slug === lower) return slug;
    if (COUNTY_DISPLAY_NAMES[slug].toLowerCase() === lower) return slug;
  }
  return null;
}

/**
 * Normalize free-text primary address / location input.
 * City or county-only values become "Name, CA" and are marked as area (no street pin).
 * Street addresses are left intact for dedicated classroom pins.
 */
export function normalizePrimaryLocation(
  raw: string | null | undefined
): NormalizedPrimaryLocation | null {
  if (raw == null) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (looksLikeStreetAddress(trimmed)) {
    return {
      kind: "street",
      display: trimmed,
      city: null,
      countySlug: null,
      streetAddress: trimmed,
    };
  }

  const place = titleCasePlace(stripAreaDecorations(trimmed));
  if (!place) return null;

  const countySlug = matchCountySlug(place);
  const display = `${place}, CA`;

  return {
    kind: "area",
    display,
    city: place,
    countySlug,
    streetAddress: null,
  };
}

/** True when the value is city/county-only (not a dedicated street address). */
export function isAreaOnlyLocation(raw: string | null | undefined): boolean {
  return normalizePrimaryLocation(raw)?.kind === "area";
}

/**
 * Format the County field: known CA counties become their display name
 * (e.g. "san diego" → "San Diego"); otherwise title-case the input.
 */
export function normalizeCountyField(raw: string | null | undefined): string {
  if (raw == null) return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";

  const slug = matchCountySlug(stripAreaDecorations(trimmed));
  if (slug) return COUNTY_DISPLAY_NAMES[slug as CaliforniaCountySlug] ?? titleCasePlace(trimmed);

  return titleCasePlace(stripAreaDecorations(trimmed));
}
