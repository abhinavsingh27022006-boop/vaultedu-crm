import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  AuditAction,
  ChannelType,
  ConsentStatus,
  InteractionDirection,
  MeetingStatus,
  type Prisma,
  UserRole,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { enforcePerimeter, perimeterErrorResponse } from "@/lib/perimeter";
import { scrubInlinePII } from "@/lib/pii-scrubber";
import { writeAuditLog } from "@/lib/audit";
import {
  buildBrandedEmailHtml,
  buildMeetingIcs,
  escapeHtml,
  sendRealEmailIfPermitted,
} from "@/lib/mailer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createMeetingSchema = z.object({
  leadId: z.string().min(1),
  title: z.string().trim().min(3).max(120),
  channel: z.enum(["VIDEO", "CALL", "WALK_IN"]),
  scheduledAt: z.string().datetime(),
  durationMins: z.number().int().min(10).max(120).default(30),
  location: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(500).optional(),
});

function isSameUtcDay(a: Date, b: Date): boolean {
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  );
}

/**
 * GET /api/meetings
 * Returns scheduled meetings scoped by role (ZERO audit spam).
 */
export async function GET(req: Request) {
  const gate = await enforcePerimeter(req);
  if (!gate.ok) {
    return perimeterErrorResponse(gate);
  }

  const { searchParams } = new URL(req.url);
  const mineOnly = searchParams.get("mine") === "true";

  const where: Prisma.ScheduledMeetingWhereInput =
    gate.user.role === UserRole.COUNSELLOR || mineOnly
      ? { counsellorId: gate.user.id }
      : {};

  const rows = await prisma.scheduledMeeting.findMany({
    where,
    orderBy: { scheduledAt: "asc" },
    include: {
      lead: {
        select: {
          id: true,
          fullName: true,
          phoneMasked: true,
          emailMasked: true,
          programInterest: true,
          lastOnlineAt: true,
          isMinor: true,
          guardianConsentVerified: true,
        },
      },
      counsellor: {
        select: {
          id: true,
          name: true,
          role: true,
        },
      },
    },
  });

  const now = new Date();
  let todayCount = 0;
  let upcomingCount = 0;

  const meetings = rows.map((row) => {
    const isOnlineNow = Boolean(
      row.lead.lastOnlineAt &&
        now.getTime() - new Date(row.lead.lastOnlineAt).getTime() <= 35_000
    );
    if (row.status === MeetingStatus.SCHEDULED) {
      if (isSameUtcDay(new Date(row.scheduledAt), now)) {
        todayCount += 1;
      }
      if (new Date(row.scheduledAt).getTime() >= now.getTime()) {
        upcomingCount += 1;
      }
    }

    return {
      id: row.id,
      leadId: row.leadId,
      counsellorId: row.counsellorId,
      title: row.title,
      channel: row.channel,
      scheduledAt: row.scheduledAt,
      durationMins: row.durationMins,
      joinUrl: row.joinUrl,
      location: row.location,
      notesRedacted: row.notesRedacted,
      status: row.status,
      reminderSentAt: row.reminderSentAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      lead: {
        id: row.lead.id,
        fullName: row.lead.fullName,
        phoneMasked: row.lead.phoneMasked,
        emailMasked: row.lead.emailMasked,
        programInterest: row.lead.programInterest,
        isOnlineNow,
        isMinor: row.lead.isMinor,
        guardianConsentVerified: row.lead.guardianConsentVerified,
      },
      counsellor: row.counsellor,
    };
  });

  return NextResponse.json({
    meetings,
    todayCount,
    upcomingCount,
  });
}

/**
 * POST /api/meetings
 * Schedules a meeting, enforces DPDP locks, dispatches multi-channel reminders
 * (Web Chat card, real SMTP Email + .ics calendar invite if permitted, WhatsApp receipt),
 * and records SCHEDULE_MEETING in the SHA-256 audit ledger.
 */
export async function POST(req: Request) {
  const gate = await enforcePerimeter(req);
  if (!gate.ok) {
    return perimeterErrorResponse(gate);
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { code: "INVALID_JSON", message: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const parsed = createMeetingSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message:
          "Valid leadId, title (3-120 chars), channel (VIDEO|CALL|WALK_IN), and ISO scheduledAt are required.",
      },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const scheduledAtDate = new Date(data.scheduledAt);
  if (Number.isNaN(scheduledAtDate.getTime())) {
    return NextResponse.json(
      { code: "VALIDATION_ERROR", message: "Invalid scheduledAt timestamp." },
      { status: 400 }
    );
  }

  const lead = await prisma.lead.findUnique({
    where: { id: data.leadId },
  });

  if (!lead) {
    return NextResponse.json(
      { code: "NOT_FOUND", message: "Lead not found." },
      { status: 404 }
    );
  }

  if (
    gate.user.role === UserRole.COUNSELLOR &&
    lead.assignedToId !== gate.user.id
  ) {
    return NextResponse.json(
      {
        code: "FORBIDDEN_ROLE",
        message: "Counsellors can only schedule meetings for assigned leads.",
      },
      { status: 403 }
    );
  }

  if (lead.consentStatus !== ConsentStatus.GRANTED) {
    return NextResponse.json(
      {
        code: "CONSENT_BLOCKED",
        message:
          "Scheduling blocked: Student has withdrawn DPDP consent or record has been erased.",
      },
      { status: 403 }
    );
  }

  if (
    lead.isMinor === true &&
    lead.guardianConsentVerified === false &&
    data.channel !== "WALK_IN"
  ) {
    return NextResponse.json(
      {
        code: "MINOR_GUARDIAN_CONSENT_REQUIRED",
        message:
          "DPDP Rule 10 Safeguard: Verifiable guardian consent is required before scheduling a remote VIDEO or CALL session for a minor (<18).",
      },
      { status: 403 }
    );
  }

  const channelEnum = data.channel as ChannelType;
  const randomHex = crypto.randomBytes(3).toString("hex");
  const joinUrl =
    channelEnum === ChannelType.VIDEO
      ? `https://meet.jit.si/vaultedu-meet-${lead.id.slice(-5)}-${randomHex}`
      : null;

  const locationText =
    data.location?.trim() ||
    (channelEnum === ChannelType.WALK_IN
      ? "Campus Admissions Desk"
      : null);

  const notesRedacted = data.notes
    ? scrubInlinePII(data.notes).redactedText
    : null;

  const meeting = await prisma.$transaction(async (tx) => {
    const created = await tx.scheduledMeeting.create({
      data: {
        leadId: lead.id,
        counsellorId: gate.user.id,
        title: data.title,
        channel: channelEnum,
        scheduledAt: scheduledAtDate,
        durationMins: data.durationMins,
        joinUrl,
        location: locationText,
        notesRedacted,
        status: MeetingStatus.SCHEDULED,
      },
      include: {
        lead: {
          select: {
            id: true,
            fullName: true,
            phoneMasked: true,
            emailMasked: true,
            programInterest: true,
            lastOnlineAt: true,
            isMinor: true,
            guardianConsentVerified: true,
          },
        },
        counsellor: {
          select: {
            id: true,
            name: true,
            role: true,
          },
        },
      },
    });

    await tx.lead.update({
      where: { id: lead.id },
      data: { nextFollowupAt: scheduledAtDate },
    });

    return created;
  });

  const formattedWhen = scheduledAtDate.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });

  // 1. Web Chat MEETING_SCHEDULED card
  await prisma.interaction.create({
    data: {
      leadId: lead.id,
      channel: ChannelType.WEB_CHAT,
      direction: InteractionDirection.OUTBOUND,
      bodyRedacted: `Counselling session scheduled: "${meeting.title}" (${meeting.channel}) on ${formattedWhen} IST (${meeting.durationMins} mins).`,
      piiRedactedCount: 0,
      metadata: {
        type: "MEETING_SCHEDULED",
        meetingId: meeting.id,
        title: meeting.title,
        meetingChannel: meeting.channel,
        scheduledAt: scheduledAtDate.toISOString(),
        durationMins: meeting.durationMins,
        joinUrl,
        location: locationText,
      } as Prisma.InputJsonObject,
      actorId: gate.user.id,
    },
  });

  // 2. Real SMTP Email + .ics calendar invite (if permitted)
  const icsContent = buildMeetingIcs({
    uid: meeting.id,
    title: `${meeting.title} — VaultEdu Admissions`,
    description: [
      `Counselling session for ${lead.programInterest} with ${gate.user.name}.`,
      joinUrl ? `Join Video Room: ${joinUrl}` : "",
      locationText ? `Location: ${locationText}` : "",
      notesRedacted ? `Notes: ${notesRedacted}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
    scheduledAt: scheduledAtDate,
    durationMins: meeting.durationMins,
    location: locationText,
    joinUrl,
    organizerEmail: process.env.SMTP_USER?.trim() || undefined,
  });

  const emailSubject = `Scheduled: ${meeting.title} (${formattedWhen} IST) — VaultEdu`;
  const emailText = [
    `Hello ${lead.fullName},`,
    "",
    `Your admissions counselling session has been scheduled:`,
    `Title: ${meeting.title}`,
    `Mode: ${meeting.channel}`,
    `Date & Time: ${formattedWhen} IST (${meeting.durationMins} mins)`,
    joinUrl ? `Video Link: ${joinUrl}` : "",
    locationText ? `Location: ${locationText}` : "",
    notesRedacted ? `Notes: ${notesRedacted}` : "",
    "",
    "A calendar invite (.ics) is attached.",
    "Sent via VaultEdu Zero-Trust Gateway — your email address remained masked to staff.",
  ]
    .filter((l) => l !== "")
    .join("\n");

  const emailHtml = buildBrandedEmailHtml({
    heading: "Counselling Session Scheduled",
    studentName: lead.fullName,
    counsellorName: gate.user.name,
    programInterest: lead.programInterest,
    bodyHtml: `<p style="margin:0 0 12px;">Your <strong>${escapeHtml(meeting.channel)}</strong> session is confirmed:</p>
<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px 14px;font-size:13px;">
  <div><strong>Session:</strong> ${escapeHtml(meeting.title)}</div>
  <div><strong>When:</strong> ${escapeHtml(formattedWhen)} IST (${meeting.durationMins} mins)</div>
  ${locationText ? `<div><strong>Location:</strong> ${escapeHtml(locationText)}</div>` : ""}
  ${notesRedacted ? `<div style="margin-top:6px;"><strong>Notes:</strong> ${escapeHtml(notesRedacted)}</div>` : ""}
</div>
<p style="margin:12px 0 0;font-size:12px;color:#64748b;">A calendar invite (.ics) is attached to add this directly to your calendar.</p>`,
    ctaLabel: joinUrl ? "Join Secure Video Room" : undefined,
    ctaUrl: joinUrl,
  });

  const emailResult = await sendRealEmailIfPermitted({
    toEmailEncrypted: lead.emailEncrypted,
    allowLiveEmail: lead.allowLiveEmail,
    subject: emailSubject,
    textBody: emailText,
    htmlBody: emailHtml,
    icsAttachment: {
      filename: `vaultedu-session-${meeting.id.slice(-6)}.ics`,
      content: icsContent,
    },
  });

  await prisma.interaction.create({
    data: {
      leadId: lead.id,
      channel: ChannelType.EMAIL,
      direction: InteractionDirection.OUTBOUND,
      bodyRedacted: `Calendar invite email dispatched for "${meeting.title}" on ${formattedWhen} IST.`,
      piiRedactedCount: 0,
      metadata: {
        type: "MEETING_SCHEDULED",
        meetingId: meeting.id,
        emailDeliveryMode: emailResult.deliveredVia,
        icsAttached: true,
        maskedTarget: lead.emailMasked ?? "[NO-EMAIL]",
      } as Prisma.InputJsonObject,
      actorId: gate.user.id,
    },
  });

  // 3. WhatsApp utility confirmation receipt
  await prisma.interaction.create({
    data: {
      leadId: lead.id,
      channel: ChannelType.WHATSAPP,
      direction: InteractionDirection.OUTBOUND,
      bodyRedacted: `WhatsApp confirmation sent: "${meeting.title}" (${meeting.channel}) scheduled for ${formattedWhen} IST.`,
      piiRedactedCount: 0,
      metadata: {
        type: "MEETING_REMINDER",
        meetingId: meeting.id,
        whatsappCategory: "UTILITY",
        estimatedCostInr: 0.115,
        maskedTarget: lead.phoneMasked,
      } as Prisma.InputJsonObject,
      actorId: gate.user.id,
    },
  });

  await writeAuditLog({
    action: AuditAction.SCHEDULE_MEETING,
    actorId: gate.user.id,
    actorEmail: gate.user.email,
    leadId: lead.id,
    ipAddress: gate.clientIp,
    deviceId: gate.device?.id ?? null,
    details: `Scheduled ${meeting.channel} meeting "${meeting.title}" at ${scheduledAtDate.toISOString()} (email=${emailResult.deliveredVia})`,
  });

  const isOnlineNow = Boolean(
    meeting.lead.lastOnlineAt &&
      Date.now() - new Date(meeting.lead.lastOnlineAt).getTime() <= 35_000
  );

  return NextResponse.json(
    {
      meeting: {
        id: meeting.id,
        leadId: meeting.leadId,
        counsellorId: meeting.counsellorId,
        title: meeting.title,
        channel: meeting.channel,
        scheduledAt: meeting.scheduledAt,
        durationMins: meeting.durationMins,
        joinUrl: meeting.joinUrl,
        location: meeting.location,
        notesRedacted: meeting.notesRedacted,
        status: meeting.status,
        reminderSentAt: meeting.reminderSentAt,
        createdAt: meeting.createdAt,
        updatedAt: meeting.updatedAt,
        lead: {
          id: meeting.lead.id,
          fullName: meeting.lead.fullName,
          phoneMasked: meeting.lead.phoneMasked,
          emailMasked: meeting.lead.emailMasked,
          programInterest: meeting.lead.programInterest,
          isOnlineNow,
          isMinor: meeting.lead.isMinor,
          guardianConsentVerified: meeting.lead.guardianConsentVerified,
        },
        counsellor: meeting.counsellor,
      },
      notifications: {
        webChatSent: true,
        emailDeliveryMode: emailResult.deliveredVia,
        whatsappReceiptLogged: true,
      },
    },
    { status: 201 }
  );
}
