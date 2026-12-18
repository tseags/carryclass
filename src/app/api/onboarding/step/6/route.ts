import { NextRequest, NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import { sendAdminErrorAlertEmail } from "@/lib/admin-error-alert-email";
import { sendAdminInstructorFunnelEmail } from "@/lib/admin-instructor-funnel-email";
import { sendInstructorWelcomeEmail } from "@/lib/instructor-welcome-email";
import {
  getCalendarClasses,
  getClassTypes,
  getVendorProfile,
  updateVendorProfile,
} from "@/lib/onboarding-db";
import { syncPublishedVendorToLive } from "@/lib/publish-vendor-live";
import { revalidatePublishedVendorPaths } from "@/lib/publish-vendor-revalidate";

export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const vendor = await getVendorProfile(userId);
  if (!vendor) return NextResponse.json({ error: "Vendor not found" }, { status: 404 });

  const { publish } = await req.json();

  if (publish) {
    if (!vendor.slug?.trim()) {
      return NextResponse.json(
        { error: "Cannot publish without a claimed listing. Complete claim first." },
        { status: 400 }
      );
    }

    const firstPublish = !vendor.is_published;

    let classTypesForWelcome: Awaited<ReturnType<typeof getClassTypes>> = [];
    let vanitySlug: string | null = null;
    try {
      const [classTypes, calendarClasses] = await Promise.all([
        getClassTypes(vendor.id),
        getCalendarClasses(vendor.id),
      ]);
      classTypesForWelcome = classTypes;
      const syncResult = await syncPublishedVendorToLive({
        profile: vendor,
        classTypes,
        calendarClasses,
      });
      vanitySlug = syncResult.vanitySlug;
      if (syncResult.skipped) {
        console.warn(
          `[onboarding/step/6] Published onboarding without live sync (allowlist) for slug="${syncResult.slug}"`
        );
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to sync listing for publish";
      console.error("[onboarding/step/6] publish sync failed:", error);
      await sendAdminErrorAlertEmail({
        area: "onboarding/step/6",
        title: `Publish sync failed: ${vendor.name || vendor.canonical_name || vendor.slug}`,
        error,
        profileSlug: vendor.slug,
        context: {
          VendorId: vendor.id,
          Email: vendor.email,
          ClerkUser: userId,
        },
      });
      return NextResponse.json({ error: message }, { status: 500 });
    }

    await updateVendorProfile(vendor.id, {
      is_published: true,
      onboarding_step: 7,
    });

    revalidatePublishedVendorPaths(vendor.slug);

    if (firstPublish) {
      const listingName = vendor.name || vendor.canonical_name || vendor.slug;
      const notifications: Array<Promise<unknown>> = [
        sendAdminInstructorFunnelEmail({
          event: "published",
          listingName,
          listingSlug: vendor.slug,
          instructorEmail: vendor.email,
          instructorPhone: vendor.phone,
          county: vendor.county,
          clerkUserId: userId,
        }).catch((err) => {
          console.error("[onboarding/step/6] admin notify failed", err);
        }),
      ];

      if (vendor.email?.trim()) {
        const user = await currentUser().catch(() => null);
        const instructorFirstName = user?.firstName?.trim() || null;
        const hasScheduleLaterClasses = classTypesForWelcome
          .filter((t) => t.is_active)
          .some((t) => t.scheduling_mode === "instructor_contacts");
        notifications.push(
          sendInstructorWelcomeEmail({
            vendorId: vendor.id,
            instructorName: instructorFirstName,
            instructorEmail: vendor.email,
            listingSlug: vendor.slug,
            listingName,
            vanitySlug,
            stripeAccountId: vendor.stripe_account_id,
            hasScheduleLaterClasses,
          })
            .then(async (sent) => {
              if (!sent) {
                await sendAdminErrorAlertEmail({
                  area: "onboarding/step/6",
                  title: `Instructor welcome email failed: ${listingName}`,
                  error: "sendInstructorWelcomeEmail returned false",
                  profileSlug: vendor.slug,
                  context: {
                    VendorId: vendor.id,
                    Recipient: vendor.email,
                    VanitySlug: vanitySlug,
                  },
                });
              }
            })
            .catch(async (err) => {
              console.error("[onboarding/step/6] instructor welcome failed", err);
              await sendAdminErrorAlertEmail({
                area: "onboarding/step/6",
                title: `Instructor welcome email threw: ${listingName}`,
                error: err,
                profileSlug: vendor.slug,
                context: {
                  VendorId: vendor.id,
                  Recipient: vendor.email,
                  VanitySlug: vanitySlug,
                },
              });
            })
        );
      }

      // Await before returning so serverless runtimes don't freeze mid-send.
      await Promise.allSettled(notifications);
    }
  }

  return NextResponse.json({ ok: true });
}
