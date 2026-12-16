/**
 * Email invite for business partners to join an instructor dashboard.
 */
import { Resend } from "resend";
import { DEFAULT_FROM_EMAIL, resolveFromAddress } from "@/lib/email-from";
import {
  carryClassEmailSignatureHtml,
  carryClassEmailSignatureText,
} from "@/lib/email-signature";
import { publicEmailAppUrl } from "@/lib/email-templates-defaults";
import { recordEmailEvent } from "@/lib/onboarding-db";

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

export function vendorTeamInviteUrl(rawToken: string): string {
  const base = publicEmailAppUrl();
  return `${base}/team/invite/${encodeURIComponent(rawToken.trim())}`;
}

export async function sendVendorTeamInviteEmail(input: {
  vendorId: string;
  vendorName: string;
  vendorEmail?: string | null;
  recipientEmail: string;
  rawToken: string;
  expiresAt: Date;
}): Promise<boolean> {
  const recipient = input.recipientEmail.trim().toLowerCase();
  if (!recipient) return false;

  const resend = getResend();
  if (!resend) {
    console.warn("[vendor-team-invite] RESEND_API_KEY unset — skip invite");
    return false;
  }

  const companyName = input.vendorName.trim() || "Your partner";
  const link = vendorTeamInviteUrl(input.rawToken);
  const expiresLabel = input.expiresAt.toLocaleString("en-US", {
    timeZone: "America/Los_Angeles",
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });

  const subject = `${companyName} invited you to their CarryClass dashboard`;
  const text = [
    `Hi,`,
    "",
    `${companyName} invited you to access their instructor dashboard on CarryClass.`,
    "",
    `Accept the invite: ${link}`,
    "",
    `Sign in with this email (${recipient}) to join. This link expires ${expiresLabel}.`,
    "",
    carryClassEmailSignatureText(),
  ].join("\n");

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#111827;">
      <p>Hi,</p>
      <p><strong>${escapeHtml(companyName)}</strong> invited you to access their instructor dashboard on CarryClass — schedule, registrations, emails, and more.</p>
      <p style="margin:24px 0;">
        <a href="${escapeHtml(link)}" style="display:inline-block;background:#C1440E;color:#ffffff;text-decoration:none;padding:12px 18px;border-radius:8px;font-weight:600;">
          Accept invite
        </a>
      </p>
      <p style="font-size:13px;color:#6b7280;">Sign in with <strong>${escapeHtml(recipient)}</strong>. This link expires ${escapeHtml(expiresLabel)}.</p>
      ${carryClassEmailSignatureHtml()}
    </div>
  `.trim();

  const { from, replyTo } = resolveFromAddress(null, input.vendorEmail);
  const fromHeader =
    from === DEFAULT_FROM_EMAIL ? `CarryClass <${DEFAULT_FROM_EMAIL}>` : from;

  try {
    const { data, error } = await resend.emails.send({
      from: fromHeader,
      to: recipient,
      replyTo,
      subject,
      text,
      html,
    });
    if (error) throw new Error(error.message || "Resend send failed");
    await recordEmailEvent({
      vendorId: input.vendorId,
      templateType: "team_invite",
      recipient,
      subject,
      status: "sent",
      isTest: false,
      resendId: data?.id ?? null,
    });
    return true;
  } catch (err) {
    console.error("[vendor-team-invite] send failed", err);
    try {
      await recordEmailEvent({
        vendorId: input.vendorId,
        templateType: "team_invite",
        recipient,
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
