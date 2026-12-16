import { validate } from "@/lib/vanity-slug";

/** Noise words stripped when suggesting a short vanity from a business/person name. */
const STOPWORDS = new Set([
  "a",
  "an",
  "and",
  "the",
  "of",
  "for",
  "to",
  "in",
  "at",
  "llc",
  "inc",
  "ltd",
  "co",
  "company",
  "corp",
  "corporation",
  "group",
  "services",
  "service",
  "training",
  "academy",
  "firearms",
  "firearm",
  "safety",
  "proficiency",
]);

function tokenizeDisplayName(displayName: string): string[] {
  return displayName
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

/**
 * Ordered vanity slug suggestions from a display name (e.g. McBride → mcbride,
 * Paladin Defense Group → paladin, paladin-defense, …).
 */
export function vanitySlugCandidates(displayName: string): string[] {
  const tokens = tokenizeDisplayName(displayName);
  const raw: string[] = [];

  if (tokens.length === 0) {
    raw.push("instructor");
  } else {
    const first = tokens[0]!;
    const last = tokens[tokens.length - 1]!;
    // Two-token person names (John McBride) → prefer surname; businesses keep
    // the leading brand token (Paladin Defense Group → paladin).
    const preferSurname =
      tokens.length === 2 && first.length <= 5 && last.length >= 4 && first !== last;

    if (preferSurname) {
      raw.push(last, `${first}-${last}`, first);
    } else {
      raw.push(first);
      if (tokens.length >= 2) {
        raw.push(tokens.slice(0, 2).join("-"));
        raw.push(last);
        raw.push(`${first}-${last}`);
      }
    }
    if (tokens.length >= 3) {
      raw.push(tokens.join("-"));
    }
  }

  const seen = new Set<string>();
  const out: string[] = [];
  for (const candidate of raw) {
    const truncated = candidate.slice(0, 30).replace(/-+$/g, "");
    const result = validate(truncated);
    if (!result.ok || seen.has(result.slug)) continue;
    seen.add(result.slug);
    out.push(result.slug);
  }

  // Numbered fallbacks off the first valid base (or "instructor").
  const base = out[0] ?? "instructor";
  for (let n = 2; n <= 30; n += 1) {
    const numbered = `${base.slice(0, 28)}-${n}`.replace(/-+$/g, "");
    const result = validate(numbered.slice(0, 30));
    if (!result.ok || seen.has(result.slug)) continue;
    seen.add(result.slug);
    out.push(result.slug);
  }

  return out;
}
