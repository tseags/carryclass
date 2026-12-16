/**
 * Assign / read vanity short links on carry_class_vendor_data (listings DB).
 * Writes always go through DATABASE_URL / Prisma — never Supabase REST.
 */
import { prisma } from "@/lib/db";
import { vanitySlugCandidates } from "@/lib/vanity-candidates";
import { clearVanityRedirectCache } from "@/lib/vanity-redirect";
import { validate } from "@/lib/vanity-slug";

function vendorDbTable(): string {
  const raw =
    process.env.NEXT_PUBLIC_SUPABASE_VENDORS_TABLE?.trim() ||
    "carry_class_vendor_data";
  // Prisma raw SQL uses the public Postgres table name.
  if (raw === "CarryClass Vendor Data") return "carry_class_vendor_data";
  return raw.replace(/"/g, "") || "carry_class_vendor_data";
}

async function existingVanityForProfile(
  table: string,
  profileSlug: string
): Promise<string | null> {
  const rows = await prisma.$queryRawUnsafe<Array<{ vanity_slug: string | null }>>(
    `SELECT vanity_slug
     FROM public."${table}"
     WHERE profile_slug = $1
       AND vanity_slug IS NOT NULL
     LIMIT 1`,
    profileSlug
  );
  const slug = rows[0]?.vanity_slug?.trim().toLowerCase();
  return slug || null;
}

async function existingVanityOnRows(
  table: string,
  rowIds: string[]
): Promise<string | null> {
  if (rowIds.length === 0) return null;
  const placeholders = rowIds.map((_, i) => `$${i + 1}`).join(", ");
  const rows = await prisma.$queryRawUnsafe<Array<{ vanity_slug: string | null }>>(
    `SELECT vanity_slug
     FROM public."${table}"
     WHERE id::text IN (${placeholders})
       AND vanity_slug IS NOT NULL
     LIMIT 1`,
    ...rowIds
  );
  const slug = rows[0]?.vanity_slug?.trim().toLowerCase();
  return slug || null;
}

async function isVanityTaken(
  table: string,
  vanity: string,
  profileSlug: string
): Promise<boolean> {
  const rows = await prisma.$queryRawUnsafe<Array<{ profile_slug: string | null }>>(
    `SELECT profile_slug
     FROM public."${table}"
     WHERE lower(vanity_slug) = lower($1)
     LIMIT 1`,
    vanity
  );
  if (rows.length === 0) return false;
  const owner = rows[0]?.profile_slug?.trim() ?? "";
  // Same profile already owns it — not a conflict.
  return owner !== profileSlug;
}

async function setProfileSlugOnRows(
  table: string,
  rowIds: string[],
  profileSlug: string
): Promise<void> {
  if (rowIds.length === 0) return;
  const placeholders = rowIds.map((_, i) => `$${i + 2}`).join(", ");
  await prisma.$executeRawUnsafe(
    `UPDATE public."${table}"
     SET profile_slug = $1, updated_at = now()
     WHERE id::text IN (${placeholders})
       AND (profile_slug IS DISTINCT FROM $1)`,
    profileSlug,
    ...rowIds
  );
}

async function assignVanityToPrimaryRow(
  table: string,
  rowId: string,
  vanity: string,
  profileSlug: string
): Promise<void> {
  await prisma.$executeRawUnsafe(
    `UPDATE public."${table}"
     SET vanity_slug = $1, profile_slug = $2, updated_at = now()
     WHERE id::text = $3`,
    vanity,
    profileSlug,
    rowId
  );
}

/**
 * Ensure a vanity short slug exists for this published profile.
 * Reuses an existing vanity when present; otherwise picks the first free candidate.
 * Returns the vanity slug, or null if assignment could not complete.
 */
export async function ensureVanitySlugForProfile(input: {
  profileSlug: string;
  displayName: string;
  rowIds: string[];
}): Promise<string | null> {
  const profileSlug = input.profileSlug.trim();
  if (!profileSlug) return null;

  const table = vendorDbTable();
  const rowIds = [...new Set(input.rowIds.map((id) => id.trim()).filter(Boolean))];

  try {
    const existing =
      (await existingVanityForProfile(table, profileSlug)) ||
      (await existingVanityOnRows(table, rowIds));

    if (existing) {
      const validated = validate(existing);
      if (validated.ok) {
        await setProfileSlugOnRows(table, rowIds, profileSlug);
        return validated.slug;
      }
    }

    if (rowIds.length === 0) {
      console.warn(
        `[vanity-assign] No listing row ids for profile_slug="${profileSlug}" — skip vanity`
      );
      return null;
    }

    const candidates = vanitySlugCandidates(input.displayName || profileSlug);
    let chosen: string | null = null;
    for (const candidate of candidates) {
      if (await isVanityTaken(table, candidate, profileSlug)) continue;
      chosen = candidate;
      break;
    }

    if (!chosen) {
      console.warn(
        `[vanity-assign] No free vanity candidate for profile_slug="${profileSlug}"`
      );
      return null;
    }

    await setProfileSlugOnRows(table, rowIds, profileSlug);
    await assignVanityToPrimaryRow(table, rowIds[0]!, chosen, profileSlug);
    clearVanityRedirectCache();
    return chosen;
  } catch (err) {
    console.error("[vanity-assign] ensureVanitySlugForProfile failed", err);
    return null;
  }
}
