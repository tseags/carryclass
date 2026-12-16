import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import {
  getClassTypes,
  updateVendorProfile,
  insertCalendarClasses,
  advanceOnboardingStep,
} from "@/lib/onboarding-db";
import { resolveVendorAccess } from "@/lib/vendor-members";
import { syncLiveScheduleForPublishedVendor } from "@/lib/publish-vendor-live";

/** True when every active class is schedule-after-booking (no calendar required). */
async function canSkipScheduleStep(vendorId: string): Promise<boolean> {
  const types = await getClassTypes(vendorId);
  const active = types.filter((t) => t.is_active);
  return (
    active.length > 0 &&
    active.every((t) => t.scheduling_mode === "instructor_contacts")
  );
}

export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const access = await resolveVendorAccess(userId);
  const vendor = access?.vendor ?? null;
  if (!vendor) return NextResponse.json({ error: "Vendor not found" }, { status: 404 });

  const body = await req.json();
  const { calendarType, icalFeedUrl, googleCalendarId, classes, skipSchedule } = body;

  if (skipSchedule) {
    if (!(await canSkipScheduleStep(vendor.id))) {
      return NextResponse.json(
        {
          error:
            "Schedule can only be skipped when every active class is set to schedule after booking.",
        },
        { status: 400 }
      );
    }
    await advanceOnboardingStep(vendor.id, 4);
    return NextResponse.json({ ok: true, skipped: true });
  }

  await updateVendorProfile(vendor.id, {
    calendar_type: calendarType ?? null,
    ical_feed_url: icalFeedUrl ?? null,
    ...(typeof googleCalendarId === "string" && googleCalendarId.trim()
      ? { google_calendar_id: googleCalendarId.trim() }
      : {}),
  });

  if (classes?.length) {
    await insertCalendarClasses(vendor.id, classes);
  }

  await advanceOnboardingStep(vendor.id, 4);

  if (vendor.is_published && classes?.length) {
    try {
      await syncLiveScheduleForPublishedVendor(vendor);
    } catch (error) {
      console.error("[onboarding/step/3] live schedule sync failed:", error);
    }
  }

  return NextResponse.json({ ok: true });
}
