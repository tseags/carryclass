/**
 * First-publish welcome email to the instructor.
 * Best-effort: callers should not fail publish if this throws.
 */
import { Resend } from "resend";
import { CONTACT_EMAIL } from "@/lib/site-url";
import { acceptsBookingsFromStripe } from "@/lib/publish-vendor-live-map";
import {
  carryClassEmailSignatureHtml,
  carryClassEmailSignatureText,
} from "@/lib/email-signature";
import { publicEmailAppUrl } from "@/lib/email-templates-defaults";
import { recordEmailEvent } from "@/lib/onboarding-db";

/** Verified sending address for instructor welcome / support mail. */
export const SUPPORT_FROM_EMAIL = CONTACT_EMAIL;

function getResend(): Resend | null {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return null;
  return new Resend(apiKey);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function instructorProfileUrl(
  slug: string,
  base: string = publicEmailAppUrl(),
  vanitySlug?: string | null
): string {
  const origin = base.replace(/\/$/, "");
  const vanity = vanitySlug?.trim().toLowerCase();
  if (vanity) {
    return `${origin}/${encodeURIComponent(vanity)}`;
  }
  return `${origin}/instructors/${encodeURIComponent(slug.trim())}`;
}

export function instructorBookingUrl(
  slug: string,
  base: string = publicEmailAppUrl(),
  vanitySlug?: string | null
): string {
  return `${instructorProfileUrl(slug, base, vanitySlug)}/book`;
}

export function instructorDashboardUrl(
  base: string = publicEmailAppUrl()
): string {
  return `${base.replace(/\/$/, "")}/dashboard/vendor`;
}

export type InstructorWelcomeEmailInput = {
  vendorId: string;
  instructorName?: string | null;
  instructorEmail: string;
  listingSlug: string;
  listingName?: string | null;
  /** Short link segment (e.g. mcbride) when assigned on publish. */
  vanitySlug?: string | null;
  /** Onboarding profile Stripe Connect account id (null = Book Now off). */
  stripeAccountId?: string | null;
  /** True when any active class uses schedule-after-booking. */
  hasScheduleLaterClasses?: boolean;
};

export function buildInstructorWelcomeEmail(input: {
  instructorName?: string | null;
  listingSlug: string;
  listingName?: string | null;
  vanitySlug?: string | null;
  stripeAccountId?: string | null;
  hasScheduleLaterClasses?: boolean;
  baseUrl?: string;
}): { subject: string; text: string; html: string } {
  const base = (input.baseUrl ?? publicEmailAppUrl()).replace(/\/$/, "");
  const slug = input.listingSlug.trim();
  const business =
    input.listingName?.trim() ||
    input.instructorName?.trim() ||
    "your profile";
  const firstName =
    input.instructorName?.trim().split(/\s+/)[0] ||
    null;
  const greeting = firstName ? `Hi ${firstName},` : "Hi,";

  const profileUrl = instructorProfileUrl(slug, base, input.vanitySlug);
  const bookingUrl = instructorBookingUrl(slug, base, input.vanitySlug);
  const dashboardUrl = instructorDashboardUrl(base);
  const bookingsOn = acceptsBookingsFromStripe(input.stripeAccountId);

  const subject = `Welcome to CarryClass — your profile is live`;

  const stripeLines = bookingsOn
    ? [
        "Online booking is on. Students can book and pay through your booking page.",
      ]
    : [
        "Your profile is live, but online booking (Book Now) stays off until you connect Stripe.",
        `Connect anytime from your dashboard → Payments: ${dashboardUrl}`,
      ];

  const scheduleLaterLines = input.hasScheduleLaterClasses
    ? [
        "Because you offer schedule-after-booking classes, students who book those get a schedule-later confirmation (always on). Fixed-date classes use the standard confirmation.",
      ]
    : [];

  const text = [
    greeting,
    "",
    `Your CarryClass profile for ${business} is published. Here’s what you need to get going.`,
    "",
    "YOUR DASHBOARD",
    `Open your dashboard here: ${dashboardUrl}`,
    "You can also go to getcarryclass.com, sign in, then click Dashboard in the top right.",
    "",
    "What’s in the dashboard:",
    "• Emails — view and edit confirmation, reminders, and follow-ups. Confirmation is always on; reminders and follow-ups need to be turned on if you want them.",
    "• My Profile — edit anytime.",
    "• Classes & Schedule — add or edit classes anytime.",
    "• Registrations — see all registrations by class, student contact info, and more.",
    "• Payments — Stripe connection, payouts, and payment history.",
    "",
    "BOOKING NOTIFICATIONS",
    "You’ll get an email anytime someone books a class. You can turn that off in the dashboard Emails tab if you don’t want them.",
    "",
    "YOUR LINKS (copy and share)",
    `Profile page: ${profileUrl}`,
    `Booking page: ${bookingUrl}`,
    "",
    "BOOKING STATUS",
    ...stripeLines,
    "",
    ...(scheduleLaterLines.length
      ? ["SCHEDULE-AFTER-BOOKING", ...scheduleLaterLines, ""]
      : []),
    "Questions? Reply to this email or write to support@getcarryclass.com.",
    "",
    carryClassEmailSignatureText(),
  ].join("\n");

  const stripeHtml = bookingsOn
    ? `<p>Online booking is on. Students can book and pay through your booking page.</p>`
    : `<p>Your profile is live, but online booking (Book Now) stays off until you connect Stripe. Connect anytime from your dashboard → <strong>Payments</strong>.</p>`;

  const scheduleLaterHtml = input.hasScheduleLaterClasses
    ? `<p>Because you offer schedule-after-booking classes, students who book those get a <strong>schedule-later confirmation</strong> (always on). Fixed-date classes use the standard confirmation.</p>`
    : "";

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;font-size:15px;line-height:1.55;color:#111827;">
      <p>${escapeHtml(greeting)}</p>
      <p>Your CarryClass profile for <strong>${escapeHtml(business)}</strong> is published. Here’s what you need to get going.</p>

      <p style="margin-bottom:4px;"><strong>Your dashboard</strong></p>
      <p>
        Open your dashboard
        <a href="${escapeHtml(dashboardUrl)}" style="color:#2563eb;text-decoration:underline;">here</a>.
        You can also go to getcarryclass.com, sign in, then click <strong>Dashboard</strong> in the top right.
      </p>
      <p style="margin-bottom:4px;">What’s in the dashboard:</p>
      <ul style="margin:0 0 16px;padding-left:20px;">
        <li><strong>Emails</strong> — view and edit confirmation, reminders, and follow-ups. Confirmation is always on; reminders and follow-ups need to be turned on if you want them.</li>
        <li><strong>My Profile</strong> — edit anytime.</li>
        <li><strong>Classes &amp; Schedule</strong> — add or edit classes anytime.</li>
        <li><strong>Registrations</strong> — see all registrations by class, student contact info, and more.</li>
        <li><strong>Payments</strong> — Stripe connection, payouts, and payment history.</li>
      </ul>

      <p style="margin-bottom:4px;"><strong>Booking notifications</strong></p>
      <p>You’ll get an email anytime someone books a class. You can turn that off in the dashboard <strong>Emails</strong> tab if you don’t want them.</p>

      <p style="margin-bottom:4px;"><strong>Your links</strong> (copy and share)</p>
      <p style="margin:0 0 4px;">Profile page:</p>
      <p style="margin:0 0 12px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:13px;word-break:break-all;">${escapeHtml(profileUrl)}</p>
      <p style="margin:0 0 4px;">Booking page:</p>
      <p style="margin:0 0 16px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:13px;word-break:break-all;">${escapeHtml(bookingUrl)}</p>

      <p style="margin-bottom:4px;"><strong>Booking status</strong></p>
      ${stripeHtml}
      ${scheduleLaterHtml}

      <p>Questions? Reply to this email or write to <a href="mailto:${escapeHtml(SUPPORT_FROM_EMAIL)}">${escapeHtml(SUPPORT_FROM_EMAIL)}</a>.</p>
      ${carryClassEmailSignatureHtml()}
    </div>
  `.trim();

  return { subject, text, html };
}

export async function sendInstructorWelcomeEmail(
  input: InstructorWelcomeEmailInput
): Promise<boolean> {
  const to = input.instructorEmail.trim().toLowerCase();
  if (!to) {
    console.warn("[instructor-welcome] no instructor email — skip");
    return false;
  }

  const resend = getResend();
  if (!resend) {
    console.warn("[instructor-welcome] RESEND_API_KEY unset — skip welcome email");
    return false;
  }

  const { subject, text, html } = buildInstructorWelcomeEmail({
    instructorName: input.instructorName,
    listingSlug: input.listingSlug,
    listingName: input.listingName,
    vanitySlug: input.vanitySlug,
    stripeAccountId: input.stripeAccountId,
    hasScheduleLaterClasses: input.hasScheduleLaterClasses,
  });

  try {
    const { data, error } = await resend.emails.send({
      from: `CarryClass <${SUPPORT_FROM_EMAIL}>`,
      to,
      replyTo: SUPPORT_FROM_EMAIL,
      subject,
      text,
      html,
    });
    if (error) {
      throw new Error(error.message || "Resend send failed");
    }
    await recordEmailEvent({
      vendorId: input.vendorId,
      templateType: "instructor_welcome",
      recipient: to,
      subject,
      status: "sent",
      isTest: false,
      resendId: data?.id ?? null,
    });
    return true;
  } catch (err) {
    console.error("[instructor-welcome] send failed", err);
    try {
      await recordEmailEvent({
        vendorId: input.vendorId,
        templateType: "instructor_welcome",
        recipient: to,
        subject,
        status: "failed",
        isTest: false,
        resendId: null,
      });
    } catch {
      /* ignore logging failure */
    }
    return false;
  }
}
