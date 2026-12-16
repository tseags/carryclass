import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getCalendarClasses } from "@/lib/onboarding-db";
import { resolveVendorAccess } from "@/lib/vendor-members";
import { attachCalendarToRegistrations, getDashboardRegistrations } from "@/lib/dashboard-db";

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

  const [raw, calendar] = await Promise.all([
    getDashboardRegistrations(vendor.slug),
    getCalendarClasses(vendor.id),
  ]);
  const registrations = attachCalendarToRegistrations(raw, calendar);
  return NextResponse.json({ registrations, count: registrations.length });
}
