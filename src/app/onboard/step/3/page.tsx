import { redirect } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { getOrCreateVendorProfile, getClassTypes } from "@/lib/onboarding-db";
import { OnboardingProgress } from "@/components/onboarding/OnboardingProgress";
import { Step3Schedule } from "@/components/onboarding/Step3Schedule";

export default async function Step3Page() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in?intent=vendor");

  const vendor = await getOrCreateVendorProfile(userId);
  if (vendor.is_published) redirect("/dashboard/vendor");

  const classTypes = await getClassTypes(vendor.id);
  const googleConnected = Boolean(vendor.google_calendar_id && vendor.google_refresh_token);

  return (
    <div className="container-default w-container">
      <div className="mx-auto max-w-3xl">
        <OnboardingProgress currentStep={3} completedStep={vendor.onboarding_step} />
        <div className="rounded-2xl border border-neutral-300/70 bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-6">
            <h1 className="onboard-step-title">Set up your class schedule</h1>
            <p className="mt-1 text-sm text-zinc-500">
              {classTypes.some((t) => t.is_active) &&
              classTypes
                .filter((t) => t.is_active)
                .every((t) => t.scheduling_mode === "instructor_contacts")
                ? "All of your classes are schedule-after-booking, so you can skip adding dates for now — students pay first, and you confirm a time with them after. You can still connect a calendar if you want."
                : "Add your recurring or one-off class times directly, or connect your existing calendar to pull in classes you've already scheduled — we'll keep it in sync automatically."}
            </p>
          </div>
          <Step3Schedule
            classTypes={classTypes}
            googleConnected={googleConnected}
            googleCalendarId={vendor.google_calendar_id}
            icalUrl={vendor.ical_feed_url}
            calendarType={vendor.calendar_type}
          />
        </div>
      </div>
    </div>
  );
}
