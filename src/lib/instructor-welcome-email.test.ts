import { describe, expect, it } from "vitest";
import {
  SUPPORT_FROM_EMAIL,
  buildInstructorWelcomeEmail,
  instructorBookingUrl,
  instructorDashboardUrl,
  instructorProfileUrl,
} from "@/lib/instructor-welcome-email";

const BASE = "https://www.getcarryclass.com";

describe("instructor welcome URL helpers", () => {
  it("builds profile, booking, and dashboard URLs", () => {
    expect(instructorProfileUrl("paladin-defense-group", BASE)).toBe(
      `${BASE}/instructors/paladin-defense-group`
    );
    expect(instructorBookingUrl("paladin-defense-group", BASE)).toBe(
      `${BASE}/instructors/paladin-defense-group/book`
    );
    expect(instructorDashboardUrl(BASE)).toBe(`${BASE}/dashboard/vendor`);
  });

  it("prefers short vanity URLs when provided", () => {
    expect(instructorProfileUrl("paladin-defense-group", BASE, "paladin")).toBe(
      `${BASE}/paladin`
    );
    expect(instructorBookingUrl("paladin-defense-group", BASE, "paladin")).toBe(
      `${BASE}/paladin/book`
    );
  });

  it("uses support@ as the welcome from address constant", () => {
    expect(SUPPORT_FROM_EMAIL).toBe("support@getcarryclass.com");
  });
});

describe("buildInstructorWelcomeEmail", () => {
  const baseInput = {
    instructorName: "Tom Smith",
    listingSlug: "paladin-defense-group",
    listingName: "Paladin Defense Group",
    baseUrl: BASE,
  };

  it("includes dashboard link, plain profile/booking URLs, and email overview", () => {
    const { subject, text, html } = buildInstructorWelcomeEmail({
      ...baseInput,
      vanitySlug: "paladin",
      stripeAccountId: "acct_123",
    });

    expect(subject).toBe("Welcome to CarryClass — your profile is live");
    expect(text).toContain("Hi Tom,");
    expect(text).toContain("Your CarryClass profile for Paladin Defense Group is published");
    expect(text).toContain(`${BASE}/dashboard/vendor`);
    expect(text).toContain("getcarryclass.com");
    expect(text).toContain("Dashboard");
    expect(text).toContain("Emails");
    expect(text).toContain("Confirmation is always on");
    expect(text).toContain("My Profile");
    expect(text).not.toContain("My Listing");
    expect(text).toContain("Classes & Schedule");
    expect(text).toContain("Registrations");
    expect(text).toContain("Payments");
    expect(text).toContain("You’ll get an email anytime someone books");
    expect(text).toContain(`Profile page: ${BASE}/paladin`);
    expect(text).toContain(`Booking page: ${BASE}/paladin/book`);
    expect(text).not.toContain("/instructors/paladin-defense-group");
    expect(text).toContain("Online booking is on");

    // Dashboard is hyperlinked; profile/booking URLs are plain text in HTML.
    expect(html).toContain(`href="${BASE}/dashboard/vendor"`);
    expect(html).toContain(`${BASE}/paladin`);
    expect(html).toContain(`${BASE}/paladin/book`);
    expect(html).not.toContain(`href="${BASE}/paladin"`);
    expect(html).not.toContain(`href="${BASE}/paladin/book"`);
  });

  it("explains Book Now is off when Stripe is missing", () => {
    const { text, html } = buildInstructorWelcomeEmail({
      ...baseInput,
      stripeAccountId: null,
    });
    expect(text).toMatch(/Your profile is live.*Book Now.*off until you connect Stripe/i);
    expect(html).toMatch(/Your profile is live/i);
    expect(html).toMatch(/Book Now/i);
    expect(html).toMatch(/connect Stripe/i);
    expect(text).not.toContain("Online booking is on");
  });

  it("mentions schedule-later confirmation when relevant", () => {
    const { text, html } = buildInstructorWelcomeEmail({
      ...baseInput,
      stripeAccountId: "acct_123",
      hasScheduleLaterClasses: true,
    });
    expect(text).toMatch(/schedule-later confirmation/i);
    expect(html).toMatch(/schedule-later confirmation/i);
  });

  it("omits schedule-later section when not applicable", () => {
    const { text } = buildInstructorWelcomeEmail({
      ...baseInput,
      stripeAccountId: "acct_123",
      hasScheduleLaterClasses: false,
    });
    expect(text).not.toMatch(/SCHEDULE-AFTER-BOOKING/);
  });
});
