import { redirect } from "next/navigation";
import { auth, currentUser } from "@clerk/nextjs/server";
import { isUserRole, STUDENT_ROLE, VENDOR_ROLE } from "@/lib/auth/roles";
import { userHasClaimedListing } from "@/lib/claim-db";
import { resolveVendorAccess } from "@/lib/vendor-members";

export default async function DashboardRouterPage() {
  const { userId } = await auth();
  if (!userId) {
    redirect("/sign-in");
  }

  const user = await currentUser();
  if (!user) {
    redirect("/sign-in");
  }

  // Team partners (invited members) skip claim/onboard and go straight to the dashboard.
  const access = await resolveVendorAccess(userId);
  if (access?.role === "member" && access.vendor.is_published) {
    redirect("/dashboard/vendor");
  }

  // Claimed instructors may still have a stale "student" role in Clerk metadata
  // (e.g. signed in without intent=vendor before claiming). Send them to onboarding.
  if (await userHasClaimedListing(userId)) {
    redirect("/onboard");
  }

  const role = user.publicMetadata.role;

  if (!isUserRole(role)) {
    // Default to student if not set.
    redirect("/onboarding");
  }

  if (role === VENDOR_ROLE && access?.vendor.is_published) {
    redirect("/dashboard/vendor");
  }

  redirect(role === STUDENT_ROLE ? "/dashboard/student" : "/dashboard/vendor");
}

