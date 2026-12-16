import { auth, currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { ensureVendorRole } from "@/lib/auth/ensure-vendor-role";
import {
  getCalendarClasses,
  getClassTypes,
  getCheckoutFees,
  getEmailTemplates,
  type VendorEmailTemplate,
} from "@/lib/onboarding-db";
import {
  getDashboardReviews,
  getDashboardRegistrations,
  attachCalendarToRegistrations,
  getDashboardStats,
  getDashboardPayout,
  getEmailMetrics,
  getDashboardRegistrationCountsByStartMinute,
  classStartMinute,
} from "@/lib/dashboard-db";
import { VendorDashboard } from "@/components/dashboard/VendorDashboard";
import { resolveVendorAccess } from "@/lib/vendor-members";

export default async function VendorDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ stripe_error?: string }>;
}) {
  const { userId } = await auth();
  if (!userId) {
    redirect("/sign-in?intent=vendor");
  }

  const user = await currentUser();
  if (!user) {
    redirect("/sign-in?intent=vendor");
  }

  const access = await resolveVendorAccess(userId);
  if (!access?.vendor.is_published) {
    redirect("/onboard");
  }
  const vendor = access.vendor;

  // Published listing is enough; heal stale Clerk role so we don't bounce to /dashboard.
  await ensureVendorRole(userId, user);

  const now = new Date();

  const [allClasses, classTypes, checkoutFees, templates, reviews, rawRegistrations, stats, payout, emailMetrics, registrationCounts] =
    await Promise.all([
      getCalendarClasses(vendor.id),
      getClassTypes(vendor.id),
      getCheckoutFees(vendor.id).catch(() => []),
      getEmailTemplates(vendor.id),
      getDashboardReviews(vendor.slug),
      getDashboardRegistrations(vendor.slug),
      getDashboardStats(vendor.slug),
      getDashboardPayout(vendor.stripe_account_id),
      getEmailMetrics(vendor.id),
      getDashboardRegistrationCountsByStartMinute(vendor.slug),
    ]);

  const registrations = attachCalendarToRegistrations(rawRegistrations, allClasses);

  const upcomingClasses = allClasses
    .filter((c) => new Date(c.start_time) > now)
    .map((c) => ({
      ...c,
      registrationCount: registrationCounts[classStartMinute(c.start_time)] ?? 0,
    }));

  const templateMap = Object.fromEntries(
    templates.map((t) => [t.type, t])
  ) as Record<string, Partial<VendorEmailTemplate>>;

  const firstName = user.firstName ?? vendor.name ?? "there";
  const publicProfileUrl = vendor.slug ? `/instructors/${vendor.slug}` : null;

  return (
    <>
      <Header />
      <VendorDashboard
        vendor={vendor}
        accessRole={access.role}
        firstName={firstName}
        classes={upcomingClasses}
        classTypes={classTypes}
        checkoutFees={checkoutFees}
        registrations={registrations}
        reviews={reviews}
        templates={templateMap}
        stats={stats}
        payout={payout}
        emailMetrics={emailMetrics}
        publicProfileUrl={publicProfileUrl}
        stripeError={(await searchParams).stripe_error ?? null}
      />
    </>
  );
}
