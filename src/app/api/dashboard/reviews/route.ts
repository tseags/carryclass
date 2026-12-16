import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { resolveVendorAccess } from "@/lib/vendor-members";
import { getDashboardReviews } from "@/lib/dashboard-db";

export const runtime = "nodejs";

export async function GET() {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const access = await resolveVendorAccess(userId);
  const vendor = access?.vendor ?? null;
  if (!vendor) {
    return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
  }

  const reviews = await getDashboardReviews(vendor.slug);
  return NextResponse.json({ reviews, count: reviews.length });
}
