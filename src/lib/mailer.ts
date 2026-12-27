import nodemailer from "nodemailer";
import { decryptPII } from "@/lib/crypto";

export type EmailDeliveryMode =
  | "LIVE_SMTP_GMAIL"
  | "SIMULATED_GATEWAY"
  | "SIMULATED_FALLBACK";

export interface SendRealEmailResult {
  deliveredVia: EmailDeliveryMode;
  reason?:
    | "synthetic_seed_guard"
    | "smtp_not_configured"
    | "no_email_on_file"
    | "invalid_email_format";
  messageId?: string;
  errorCode?: string;
}

export interface MeetingIcsParams {
  uid: string;
  title: string;
  description: string;
  scheduledAt: Date;
  durationMins: number;
  location?: string | null;
  joinUrl?: string | null;
  organizerEmail?: string;
}

const SMTP_TIMEOUT_MS = 8000;

export function isLiveSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_USER &&
      process.env.SMTP_USER.trim().length > 0 &&
      process.env.SMTP_PASS &&
      process.env.SMTP_PASS.trim().length > 0
  );
}

function formatIcsUtc(date: Date): string {
  const iso = date.toISOString(); // YYYY-MM-DDTHH:mm:ss.sssZ
  return iso.replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/**
 * Generates an RFC-5545 .ics calendar invite string so Gmail/Outlook
 * automatically renders an "Add to Calendar" card.
 */
export function buildMeetingIcs(params: MeetingIcsParams): string {
  const start = new Date(params.scheduledAt);
  const end = new Date(start.getTime() + params.durationMins * 60_000);
  const now = new Date();
  const safeLocation = params.joinUrl?.trim()
    ? params.joinUrl.trim()
    : params.location?.trim() || "VaultEdu Admissions Hub";

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//VaultEdu CRM//Admissions Scheduler//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:REQUEST",
    "BEGIN:VEVENT",
    `UID:${escapeIcsText(params.uid)}@vaultedu.in`,
    `DTSTAMP:${formatIcsUtc(now)}`,
    `DTSTART:${formatIcsUtc(start)}`,
    `DTEND:${formatIcsUtc(end)}`,
    `SUMMARY:${escapeIcsText(params.title)}`,
    `DESCRIPTION:${escapeIcsText(params.description)}`,
    `LOCATION:${escapeIcsText(safeLocation)}`,
  ];

  if (params.joinUrl?.trim()) {
    lines.push(`URL:${params.joinUrl.trim()}`);
  }
  if (params.organizerEmail?.trim()) {
    lines.push(
      `ORGANIZER;CN=VaultEdu Admissions:mailto:${params.organizerEmail.trim()}`
    );
  }

  lines.push("STATUS:CONFIRMED", "END:VEVENT", "END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildBrandedEmailHtml(params: {
  heading: string;
  studentName: string;
  counsellorName: string;
  programInterest: string;
  bodyHtml: string;
  ctaLabel?: string;
  ctaUrl?: string | null;
}): string {
  const ctaBlock =
    params.ctaLabel && params.ctaUrl
      ? `<div style="margin:22px 0;">
           <a href="${escapeHtml(params.ctaUrl)}"
              style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:11px 20px;border-radius:8px;">
             ${escapeHtml(params.ctaLabel)}
           </a>
         </div>`
      : "";

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
    <div style="background:#0f172a;padding:18px 24px;color:#ffffff;">
      <div style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#34d399;font-weight:700;">VaultEdu Zero-Trust Admissions</div>
      <div style="font-size:18px;font-weight:700;margin-top:4px;">${escapeHtml(params.heading)}</div>
    </div>
    <div style="padding:22px 24px;font-size:14px;line-height:1.6;color:#334155;">
      <p style="margin:0 0 12px;">Hello <strong>${escapeHtml(params.studentName)}</strong>,</p>
      <div style="background:#f1f5f9;border-left:3px solid #4f46e5;padding:10px 14px;border-radius:6px;margin-bottom:16px;font-size:13px;">
        <div><strong>Program:</strong> ${escapeHtml(params.programInterest)}</div>
        <div><strong>Assigned Counsellor:</strong> ${escapeHtml(params.counsellorName)}</div>
      </div>
      <div>${params.bodyHtml}</div>
      ${ctaBlock}
    </div>
    <div style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:14px 24px;font-size:11px;color:#64748b;">
      Sent via VaultEdu Zero-Trust Gateway — your email address remained masked to staff.
    </div>
  </div>
</body>
</html>`;
}

/**
 * Zero-PII Email Dispatcher.
 * Decrypts `toEmailEncrypted` strictly inside server memory and never logs raw addresses or credentials.
 */
export async function sendRealEmailIfPermitted(params: {
  toEmailEncrypted: string | null;
  allowLiveEmail: boolean;
  subject: string;
  textBody: string;
  htmlBody: string;
  icsAttachment?: { filename: string; content: string };
}): Promise<SendRealEmailResult> {
  if (!params.allowLiveEmail) {
    return {
      deliveredVia: "SIMULATED_GATEWAY",
      reason: "synthetic_seed_guard",
    };
  }
  if (!params.toEmailEncrypted) {
    return {
      deliveredVia: "SIMULATED_GATEWAY",
      reason: "no_email_on_file",
    };
  }
  if (!isLiveSmtpConfigured()) {
    return {
      deliveredVia: "SIMULATED_GATEWAY",
      reason: "smtp_not_configured",
    };
  }

  let decryptedEmail = "";
  try {
    decryptedEmail = decryptPII(params.toEmailEncrypted).trim();
  } catch {
    return {
      deliveredVia: "SIMULATED_FALLBACK",
      errorCode: "DECRYPT_ERROR",
    };
  }

  if (!decryptedEmail.includes("@")) {
    return {
      deliveredVia: "SIMULATED_GATEWAY",
      reason: "invalid_email_format",
    };
  }

  const smtpUser = process.env.SMTP_USER!.trim();
  const smtpPass = process.env.SMTP_PASS!.trim();

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
      connectionTimeout: SMTP_TIMEOUT_MS,
      greetingTimeout: SMTP_TIMEOUT_MS,
      socketTimeout: SMTP_TIMEOUT_MS,
    });

    const sendPromise = transporter.sendMail({
      from: `"VaultEdu Admissions" <${smtpUser}>`,
      to: decryptedEmail,
      subject: params.subject,
      text: params.textBody,
      html: params.htmlBody,
      ...(params.icsAttachment
        ? {
            attachments: [
              {
                filename: params.icsAttachment.filename,
                content: params.icsAttachment.content,
                contentType: "text/calendar; charset=utf-8; method=REQUEST",
              },
            ],
          }
        : {}),
    });

    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        const timeoutErr = new Error("SMTP send timeout") as Error & {
          code?: string;
        };
        timeoutErr.code = "ETIMEDOUT";
        reject(timeoutErr);
      }, SMTP_TIMEOUT_MS);
    });

    const info = await Promise.race([sendPromise, timeoutPromise]);
    return {
      deliveredVia: "LIVE_SMTP_GMAIL",
      messageId: info.messageId,
    };
  } catch (err) {
    const maybeCode =
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      typeof (err as { code?: unknown }).code === "string"
        ? (err as { code: string }).code
        : "SMTP_SEND_FAILED";
    const sanitizedCode = maybeCode.replace(/[^A-Z0-9_]/gi, "_").slice(0, 48);
    console.warn(`[mailer] Live SMTP fallback triggered: ${sanitizedCode}`);
    return {
      deliveredVia: "SIMULATED_FALLBACK",
      errorCode: sanitizedCode,
    };
  } finally {
    if (timer) clearTimeout(timer);
    decryptedEmail = "";
  }
}
