/**
 * Immediate ops error alert emails to ADMIN_NOTIFY_EMAIL (default ty@getcarryclass.com).
 * Best-effort (never throws), but callers MUST `await` so serverless functions
 * don't freeze before Resend accepts the message.
 */
import { Resend } from "resend";
import { adminNotifyEmail } from "@/lib/admin-instructor-funnel-email";
import { DEFAULT_FROM_EMAIL } from "@/lib/email-from";
import { publicEmailAppUrl } from "@/lib/email-templates-defaults";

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

function formatError(error: unknown): string | null {
  if (error == null) return null;
  if (error instanceof Error) {
    return error.message ? `${error.name}: ${error.message}` : error.name;
  }
  const str = String(error).trim();
  return str || null;
}

export type AdminErrorAlertItem = {
  label: string;
  detail: string;
};

export type AdminErrorAlertInput = {
  /** Short area identifier, e.g. "onboarding/step/6", "fulfill-paid-booking", "ops/watchdog". */
  area: string;
  /** Concise subject-line summary of what broke. */
  title: string;
  /** Optional caught error or failure reason. */
  error?: unknown;
  /** Optional key/value metadata shown in the alert body. */
  context?: Record<string, string | number | boolean | null | undefined>;
  /** Optional bulleted list of issues (used by watchdog digests). */
  items?: AdminErrorAlertItem[];
  /** Optional listing slug to include a direct profile link. */
  profileSlug?: string | null;
};

export function buildAdminErrorAlertEmail(input: AdminErrorAlertInput): {
  subject: string;
  text: string;
  html: string;
} {
  const subject = `[CarryClass Alert] ${input.title}`;
  const errorText = formatError(input.error);
  const occurredAt = new Date().toISOString();
  const base = publicEmailAppUrl();
  const profileUrl = input.profileSlug?.trim()
    ? `${base}/instructors/${encodeURIComponent(input.profileSlug.trim())}`
    : null;

  const detailRows: Array<[string, string]> = [
    ["Area", input.area],
    ["Time (UTC)", occurredAt],
    ...(errorText ? [["Error", errorText] as [string, string]] : []),
    ...(profileUrl ? [["Profile", profileUrl] as [string, string]] : []),
  ];

  if (input.context) {
    for (const [key, value] of Object.entries(input.context)) {
      if (value === null || value === undefined) continue;
      const rendered = String(value).trim();
      if (!rendered) continue;
      detailRows.push([key, rendered]);
    }
  }

  const items = input.items ?? [];

  const textLines = [
    `CarryClass ops alert: ${input.title}`,
    "",
    ...detailRows.map(([k, v]) => `${k}: ${v}`),
    ...(items.length > 0
      ? ["", "Issues detected:", ...items.map((item) => `• ${item.label}: ${item.detail}`)]
      : []),
    "",
    "— CarryClass ops monitor",
  ];

  const htmlRows = detailRows
    .map(
      ([label, value]) =>
        `<tr><td style="padding:4px 12px 4px 0;color:#71717a;vertical-align:top;white-space:nowrap;">${escapeHtml(label)}</td><td style="padding:4px 0;word-break:break-word;">${
          label === "Profile"
            ? `<a href="${escapeHtml(value)}">${escapeHtml(value)}</a>`
            : escapeHtml(value)
        }</td></tr>`
    )
    .join("");

  const htmlItems =
    items.length > 0
      ? `<tr><td style="padding-top:16px;">
          <div style="font-size:13px;font-weight:600;color:#991b1b;padding-bottom:6px;">Issues detected (${items.length})</div>
          <ul style="margin:0;padding-left:18px;font-size:14px;line-height:1.5;">
            ${items
              .map(
                (item) =>
                  `<li style="margin-bottom:6px;"><strong>${escapeHtml(item.label)}</strong>: ${escapeHtml(item.detail)}</li>`
              )
              .join("")}
          </ul>
        </td></tr>`
      : "";

  const html = `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#18181b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f4f5;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border:1px solid #fecaca;border-radius:12px;padding:28px 24px;">
          <tr>
            <td style="font-size:12px;font-weight:700;letter-spacing:0.05em;text-transform:uppercase;color:#dc2626;padding-bottom:8px;">CarryClass Ops Alert</td>
          </tr>
          <tr>
            <td style="font-size:19px;font-weight:700;padding-bottom:14px;">${escapeHtml(input.title)}</td>
          </tr>
          <tr>
            <td>
              <table role="presentation" cellspacing="0" cellpadding="0" style="font-size:14px;line-height:1.5;width:100%;">
                ${htmlRows}
              </table>
            </td>
          </tr>
          ${htmlItems}
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text: textLines.join("\n"), html };
}

export async function sendAdminErrorAlertEmail(
  input: AdminErrorAlertInput
): Promise<boolean> {
  const resend = getResend();
  if (!resend) {
    console.warn(
      `[admin-error-alert] RESEND_API_KEY unset — skip alert "${input.title}"`
    );
    return false;
  }

  const to = adminNotifyEmail();
  const { subject, text, html } = buildAdminErrorAlertEmail(input);

  try {
    const { error } = await resend.emails.send({
      from: `CarryClass <${DEFAULT_FROM_EMAIL}>`,
      to,
      subject,
      text,
      html,
    });
    if (error) {
      console.error("[admin-error-alert] Resend error", error);
      return false;
    }
    return true;
  } catch (err) {
    console.error("[admin-error-alert] send failed", err);
    return false;
  }
}
