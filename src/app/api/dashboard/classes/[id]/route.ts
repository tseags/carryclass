import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import {
  updateCalendarClass,
  cancelCalendarClass,
  normalizeDayIndex,
  normalizeGunPricing,
  type GunPricing,
  type VendorProfile,
} from "@/lib/onboarding-db";
import { resolveVendorAccess } from "@/lib/vendor-members";
import { syncLiveScheduleForPublishedVendor } from "@/lib/publish-vendor-live";

export const runtime = "nodejs";

async function syncScheduleAfterMutation(vendor: VendorProfile | null) {
  if (!vendor) return;
  try {
    await syncLiveScheduleForPublishedVendor(vendor);
  } catch (syncError) {
    console.error(
      "[api/dashboard/classes/[id]] live schedule sync failed:",
      syncError
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const access = await resolveVendorAccess(userId);
  const vendor = access?.vendor ?? null;
  if (!vendor) {
    return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
  }

  const { id } = await params;
  const body = await req.json();

  const fields: {
    title?: string | null;
    description?: string | null;
    location?: string | null;
    range_location?: string | null;
    start_time?: string;
    end_time?: string;
    max_students?: number | null;
    price?: number | null;
    gun_pricing?: GunPricing | null;
    day_index?: number | null;
  } = {};

  if ("title" in body) fields.title = body.title || null;
  if ("description" in body) fields.description = body.description || null;
  if ("location" in body) fields.location = body.location || null;
  if ("range_location" in body) fields.range_location = body.range_location || null;
  if ("start_time" in body) fields.start_time = body.start_time;
  if ("end_time" in body) fields.end_time = body.end_time;
  if ("max_students" in body) {
    fields.max_students =
      body.max_students === "" || body.max_students == null
        ? null
        : Number(body.max_students);
  }
  if ("price" in body) {
    fields.price =
      body.price === "" || body.price == null ? null : Number(body.price);
  }
  if ("gun_pricing" in body) {
    fields.gun_pricing = normalizeGunPricing(body.gun_pricing);
  }
  if ("day_index" in body) {
    fields.day_index = normalizeDayIndex(body.day_index);
  }

  const updated = await updateCalendarClass(id, vendor.id, fields);
  if (!updated) {
    return NextResponse.json({ error: "Class not found" }, { status: 404 });
  }

  await syncScheduleAfterMutation(vendor);

  return NextResponse.json({ class: updated });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const access = await resolveVendorAccess(userId);
  const vendor = access?.vendor ?? null;
  if (!vendor) {
    return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
  }

  const { id } = await params;
  await cancelCalendarClass(id, vendor.id);
  await syncScheduleAfterMutation(vendor);

  return NextResponse.json({ ok: true });
}
