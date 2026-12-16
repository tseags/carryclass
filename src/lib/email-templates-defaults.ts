/**
 * Generic, professional default email templates used when an instructor has not
 * written their own content yet. Keeps the dashboard cards and editor from ever
 * being empty, and gives a sensible starting point that already uses the merge
 * tags supported across the codebase.
 *
 * Safe to import from client components — no server-only dependencies.
 */

export type EmailTemplateType =
  | "confirmation"
  | "confirmation_schedule_later"
  | "reminder"
  | "followup";

/** Merge tags rendered at send-time from booking/class/vendor data. */
export const MERGE_TAGS = [
  "{first_name}",
  "{student_name}",
  "{class_type}",
  "{class_date}",
  "{class_time}",
  "{scheduling_note}",
  "{company_name}",
  "{instructor_name}",
  "{instructor_email}",
  "{location}",
  "{confirmation_code}",
  "{what_to_bring_link}",
  "{rebooking_link}",
] as const;

export const DEFAULT_SCHEDULING_NOTE =
  "Your instructor will reach out to confirm a date and time that works for you.";

interface DefaultTemplate {
  subject: string;
  body: string;
}

export const DEFAULT_EMAIL_TEMPLATES: Record<EmailTemplateType, DefaultTemplate> = {
  confirmation: {
    subject: "You're booked, {first_name} — {class_type} on {class_date}",
    body: `Hi {first_name},

Thanks for booking your {class_type} with {company_name}. Your spot is confirmed.

**Here are your class details:**
• Confirmation #: {confirmation_code}
• Date: {class_date}
• Time: {class_time}
• Location: {location}

Please bring a valid photo ID and the following items listed [here]({what_to_bring_link}).

Please keep all firearms unloaded and leave all ammunition in your vehicle.

If you have any questions before class, you can respond directly to this email.

Thank you,
{instructor_name}`,
  },
  confirmation_schedule_later: {
    subject: "You're booked, {first_name} — {class_type} (we'll confirm your time)",
    body: `Hi {first_name},

Thanks for booking your {class_type} with {company_name}. Your payment is confirmed.

**Here are your booking details:**
• Confirmation #: {confirmation_code}
• Class: {class_type}

{scheduling_note}

Please bring a valid photo ID and the following items listed [here]({what_to_bring_link}) once your date is set.

Please keep all firearms unloaded and leave all ammunition in your vehicle.

If you have any questions, you can respond directly to this email.

Thank you,
{instructor_name}`,
  },
  reminder: {
    subject: "Reminder: your {class_type} is on {class_date}",
    body: `Hi {first_name},

This is a friendly reminder about your upcoming {class_type} with {instructor_name}.

• Date: {class_date}
• Time: {class_time}
• Location: {location}

Please arrive a few minutes early and bring a valid photo ID. If anything has come up and you need to make a change, reply to this email and we'll help.

Looking forward to seeing you,
{instructor_name}`,
  },
  followup: {
    subject: "Thanks for training with {instructor_name}",
    body: `Hi {first_name},

Thank you for attending the {class_type} on {class_date}. It was a pleasure having you in class.

If you found the training valuable, we'd really appreciate a quick review — it helps other students find us.

Ready for your next step? You can book another class here: {rebooking_link}

Stay safe,
{instructor_name}`,
  },
};

/**
 * Earlier generic confirmation defaults. Instructors who saved one of these
 * unedited should pick up the current default.
 */
const LEGACY_CONFIRMATIONS: DefaultTemplate[] = [
  {
    subject: "You're booked, {student_name} — {class_type} on {class_date}",
    body: `Hi {student_name},

Thanks for booking your {class_type} with {instructor_name}. Your spot is confirmed.

Here are your class details:
• Date: {class_date}
• Time: {class_time}
• Location: {location}

Please arrive a few minutes early and bring a valid photo ID.

If you have any questions before class, you can reach out to {instructor_name} here: {instructor_email}.`,
  },
  {
    subject: "You're booked, {first_name} — {class_type} on {class_date}",
    body: `Hi {first_name},

Thanks for booking your {class_type} with {company_name}. Your spot is confirmed.

**Here are your class details:**
• Date: {class_date}
• Time: {class_time}
• Location: {location}

Please bring a valid photo ID and the following items listed [here]({what_to_bring_link}).

Please keep all firearms unloaded and leave all ammunition in your vehicle.

If you have any questions before class, you can respond directly to this email.

Thank you,
{instructor_name}`,
  },
];

/** Every template opens with the student's first name, including older saved drafts. */
function greetByFirstName(body: string): string {
  return body.replace(/^Hi \{student_name\},/, "Hi {first_name},");
}

function savedOrDefault(
  saved: string | null | undefined,
  fallback: string,
  legacy: string[] = []
): string {
  const normalize = (value: string) => value.replace(/\r\n/g, "\n").trim();
  const trimmed = normalize(saved ?? "");
  if (!trimmed) return fallback;
  if (legacy.some((old) => trimmed === normalize(old))) return fallback;
  return saved!;
}

/** Return saved content if present, otherwise the generic default for the type. */
export function resolveTemplateContent(
  type: EmailTemplateType,
  saved: { subject?: string | null; body?: string | null } | undefined
): DefaultTemplate {
  const def = DEFAULT_EMAIL_TEMPLATES[type];
  const legacy = type === "confirmation" ? LEGACY_CONFIRMATIONS : [];
  return {
    subject: savedOrDefault(
      saved?.subject,
      def.subject,
      legacy.map((t) => t.subject)
    ),
    body: greetByFirstName(
      savedOrDefault(
        saved?.body,
        def.body,
        legacy.map((t) => t.body)
      )
    ),
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** http(s) links only. `raw` is already HTML-escaped. */
function safeHttpUrl(raw: string): string | null {
  const url = raw.trim();
  if (!/^https?:\/\//i.test(url)) return null;
  if (/[\s"'<>]/.test(url)) return null;
  return url;
}

/** Plain-text body: drop bold markers and expand links to "label (url)". */
export function emailBodyToPlainText(body: string): string {
  return body
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label: string, href: string) => {
      const url = href.trim();
      return /^https?:\/\//i.test(url) ? `${label} (${url})` : label;
    });
}

/**
 * HTML body for the same template source.
 * Supports **bold** and [label](https://...) so class details can be bold
 * and "here" can link to the instructor's What to Bring tab.
 */
export function emailBodyToHtml(body: string): string {
  const withInline = escapeHtml(body)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (match, label: string, href: string) => {
      const url = safeHttpUrl(href);
      if (!url) return match;
      return `<a href="${url}" style="color:#C1440E;text-decoration:underline">${label}</a>`;
    });

  const paragraphs = withInline
    .split(/\n{2,}/)
    .map(
      (block) =>
        `<p style="margin:0 0 16px;line-height:1.5">${block.replace(/\n/g, "<br>")}</p>`
    )
    .join("");

  return `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:16px;color:#141413">${paragraphs}</div>`;
}

/** Replace `{tag}` placeholders. Unknown tags are left unchanged. */
export function applyMergeTags(
  text: string,
  values: Record<string, string>
): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);
}

/** Instructor details used to fill sample merge tags in dashboard previews. */
export interface EmailPreviewContext {
  vendorName?: string | null;
  vendorEmail?: string | null;
  instructorName?: string | null;
  whatToBringUrl?: string | null;
}

/** Public site used in student emails. Local dev hosts are never sent to a student. */
export const PUBLIC_EMAIL_APP_URL = "https://www.getcarryclass.com";

function isLocalAppHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host.endsWith(".local")
  );
}

/** Origin for links in student emails. A localhost app URL is replaced with production. */
export function publicEmailAppUrl(): string {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, "");
  if (!raw) return PUBLIC_EMAIL_APP_URL;
  try {
    const url = new URL(raw);
    if (isLocalAppHost(url.hostname)) return PUBLIC_EMAIL_APP_URL;
    return url.origin;
  } catch {
    return PUBLIC_EMAIL_APP_URL;
  }
}

/** Turn a site path into an absolute URL so email previews can render it as a link. */
function absolutePreviewUrl(url: string | null | undefined, fallback: string): string {
  const trimmed = url?.trim();
  if (!trimmed) return fallback;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (isLocalAppHost(parsed.hostname)) {
        return `${PUBLIC_EMAIL_APP_URL}${parsed.pathname}${parsed.search}`;
      }
    } catch {
      return trimmed;
    }
    return trimmed;
  }
  const base = publicEmailAppUrl();
  return `${base}${trimmed.startsWith("/") ? trimmed : `/${trimmed}`}`;
}

/** Sample student details so previews show a real email instead of raw merge tags. */
export function emailPreviewMergeValues(input?: EmailPreviewContext): Record<string, string> {
  const companyName = input?.vendorName?.trim() || "Your company";
  const instructor = input?.instructorName?.trim();
  const signOff =
    instructor && instructor.toLowerCase() !== "there" ? instructor : companyName;
  return {
    first_name: "Jordan",
    student_name: "Jordan Sample",
    class_type: "CCW Initial: Day 1",
    class_date: "Saturday, October 10, 2026",
    class_time: "9:00 AM PDT",
    scheduling_note: DEFAULT_SCHEDULING_NOTE,
    company_name: companyName,
    instructor_name: signOff,
    instructor_email: input?.vendorEmail?.trim() || "instructor@example.com",
    location: "3274 San Tomas Dr. 92056, Oceanside, CA",
    confirmation_code: "CC-7K2M9Q",
    what_to_bring_link: absolutePreviewUrl(
      input?.whatToBringUrl,
      "https://www.getcarryclass.com/instructors/your-listing?tab=what-to-bring"
    ),
    rebooking_link: "https://www.getcarryclass.com",
  };
}
