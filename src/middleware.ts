import { NextResponse } from "next/server";
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { VENDOR_SIGNUP_INTENT_COOKIE } from "@/lib/auth/signup-intent";
import { outreachSurfaceAllowed } from "@/lib/outreach/access";
import {
  lookupProfileSlugForVanity,
  parseVanityPath,
} from "@/lib/vanity-redirect";

const isDashboardRoute = createRouteMatcher(["/dashboard(.*)"]);
/** `/onboard` and subpaths only — must not match `/onboarding` */
const isOnboardRoute = createRouteMatcher(["/onboard", "/onboard/(.*)"]);
/**
 * Clerk fallback after vendor sign-up can land on the generic dashboard/student
 * onboarding routers instead of /instructors/claim. Do NOT match
 * /dashboard/vendor — that is the real post-publish destination and must not
 * bounce instructors back to claim while the signup-intent cookie is still set.
 */
const isVendorSignupMisroute = createRouteMatcher([
  "/dashboard",
  "/dashboard/student",
  "/onboarding",
  "/onboarding/student",
]);

function isVendorOnboardingPath(pathname: string): boolean {
  return (
    pathname === "/onboard" ||
    pathname.startsWith("/onboard/") ||
    pathname.startsWith("/dashboard/vendor") ||
    pathname.startsWith("/onboarding/vendor")
  );
}

function isPublicOutreachVoiceWebhook(pathname: string): boolean {
  return pathname === "/api/outreach/twilio/voice";
}

function isOutreachSurface(pathname: string): boolean {
  return (
    pathname === "/outreach" ||
    pathname.startsWith("/outreach/") ||
    pathname.startsWith("/api/outreach")
  );
}

export default clerkMiddleware(async (auth, req) => {
  const { pathname } = req.nextUrl;
  if (
    isOutreachSurface(pathname) &&
    !isPublicOutreachVoiceWebhook(pathname) &&
    !outreachSurfaceAllowed(req.headers.get("host"))
  ) {
    return new NextResponse(null, { status: 404 });
  }

  // Vanity short links: /mcbride → profile, /mcbride/book → booking (307).
  // Runs inside clerkMiddleware so auth matchers stay intact for real routes.
  const vanityPath = parseVanityPath(pathname);
  if (vanityPath) {
    const profileSlug = await lookupProfileSlugForVanity(vanityPath.vanity);
    if (profileSlug) {
      const dest = req.nextUrl.clone();
      dest.pathname =
        vanityPath.suffix === "book"
          ? `/instructors/${profileSlug}/book`
          : `/instructors/${profileSlug}`;
      return NextResponse.redirect(dest, 307);
    }
  }

  const { userId } = await auth();

  if (
    userId &&
    req.cookies.get(VENDOR_SIGNUP_INTENT_COOKIE)?.value === "vendor" &&
    isVendorSignupMisroute(req)
  ) {
    const res = NextResponse.redirect(new URL("/instructors/claim", req.url));
    res.cookies.set(VENDOR_SIGNUP_INTENT_COOKIE, "", {
      maxAge: 0,
      path: "/",
      sameSite: "lax",
    });
    return res;
  }

  if (!isDashboardRoute(req) && !isOnboardRoute(req)) {
    return NextResponse.next();
  }
  if (!userId) {
    // Keep sign-in on the app origin (embedded /sign-in). redirectToSignIn() sends
    // users to accounts.getcarryclass.com, which breaks sessions on localhost.
    const signIn = new URL("/sign-in", req.url);
    signIn.searchParams.set(
      "redirect_url",
      `${req.nextUrl.pathname}${req.nextUrl.search}`
    );
    if (isVendorOnboardingPath(req.nextUrl.pathname)) {
      signIn.searchParams.set("intent", "vendor");
    }
    return NextResponse.redirect(signIn);
  }

  // Auth only — role checks use currentUser() in page components (session JWT can lag metadata updates).
  return NextResponse.next();
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest|xml|txt)).*)",
    "/(api|trpc)(.*)",
  ],
};
