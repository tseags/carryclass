import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { CALIFORNIA_COUNTIES } from "@/data/counties";
import { VENDOR_DATA_CACHE_TAG } from "@/lib/vendors-db";
import { clearVanityRedirectCache } from "@/lib/vanity-redirect";

export const runtime = "nodejs";

/**
 * Bust cached vendor directory data after CSV → Supabase loads.
 * Auth: Bearer CRON_SECRET (same as /api/sync-calendars).
 */
export async function POST(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  clearVanityRedirectCache();
  revalidateTag(VENDOR_DATA_CACHE_TAG, "max");
  for (const county of CALIFORNIA_COUNTIES) {
    revalidateTag(`${VENDOR_DATA_CACHE_TAG}:county:${county}`, "max");
    revalidatePath(`/ca/${county}`);
  }

  revalidatePath("/");
  revalidatePath("/instructors");
  // Instructor profiles use ISR (revalidate=86400). Busting /instructors alone
  // does not refresh /instructors/[slug] — invalidate the dynamic page type too.
  revalidatePath("/instructors/[slug]", "page");
  revalidatePath("/instructors/[slug]/book", "page");
  revalidatePath("/instructors/[slug]/classes", "page");
  revalidatePath("/instructors/[slug]/classes/[classKey]", "page");
  revalidatePath("/ca");
  revalidatePath("/ca", "layout");
  revalidatePath("/sitemap.xml");

  return NextResponse.json({
    ok: true,
    revalidatedTag: VENDOR_DATA_CACHE_TAG,
    revalidatedCounties: CALIFORNIA_COUNTIES.length,
    revalidatedInstructorPages: true,
  });
}
