import { NextResponse } from "next/server";
import {
  ChannelType,
  ConsentStatus,
  InteractionDirection,
  type Prisma,
  UserRole,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { enforcePerimeter, perimeterErrorResponse } from "@/lib/perimeter";
import {
  buildBrandedEmailHtml,
  buildMeetingIcs,
  escapeHtml,
  sendRealEmailIfPermitted,
} from "@/lib/mailer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const gate = await enforcePerimeter(req);
  if (!gate.ok) {
    return perimeterErrorResponse(gate);
  }

  const { id } = await context.params;
  if (!id) {
    return NextResponse.json(
      { code: "BAD_REQUEST", message: "Meeting ID is required." },
      { status: 400 }
    );
  }

  const meeting = await prisma.scheduledMeeting.findUnique({
    where: { id },
    include: {
      lead: true,
      counsellor: {
        select: { name: true },
      },
    },
  });

  if (!meeting) {
    return NextResponse.json(
      { code: "NOT_FOUND", message: "Meeting not found." },
      { status: 404 }
    );
  }

  if (
    gate.user.role === UserRole.COUNSELLOR &&
    meeting.counsellorId !== gate.user.id
  ) {
    return NextResponse.json(
      {
        code: "FORBIDDEN_ROLE",
        message: "You do not have permission to send reminders for this meeting.",
      },
      { status: 403 }
    );
  }

  if (meeting.lead.consentStatus !== ConsentStatus.GRANTED) {
    return NextResponse.json(
      {
        code: "CONSENT_BLOCKED",
        message:
          "Reminder blocked: Student has withdrawn DPDP consent or record has been erased.",
      },
      { status: 403 }
    );
  }

  const scheduledDate = new Date(meeting.scheduledAt);
  const formattedWhen = scheduledDate.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });

  // 1. Web Chat reminder ping
  await prisma.interaction.create({
    data: {
      leadId: meeting.leadId,
      channel: ChannelType.WEB_CHAT,
      direction: InteractionDirection.OUTBOUND,
      bodyRedacted: `Reminder: Your upcoming ${meeting.channel} session "${meeting.title}" is scheduled for ${formattedWhen} IST.`,
      piiRedactedCount: 0,
      metadata: {
        type: "MEETING_REMINDER",
        meetingId: meeting.id,
        title: meeting.title,
        meetingChannel: meeting.channel,
        scheduledAt: scheduledDate.toISOString(),
        durationMins: meeting.durationMins,
        joinUrl: meeting.joinUrl,
        location: meeting.location,
      } as Prisma.InputJsonObject,
      actorId: gate.user.id,
    },
  });

  // 2. Email reminder + .ics
  const icsContent = buildMeetingIcs({
    uid: meeting.id,
    title: `${meeting.title} — VaultEdu Admissions`,
    description: [
      `Reminder for your ${meeting.lead.programInterest} counselling session with ${meeting.counsellor.name}.`,
      meeting.joinUrl ? `Join Video Room: ${meeting.joinUrl}` : "",
      meeting.location ? `Location: ${meeting.location}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
    scheduledAt: scheduledDate,
    durationMins: meeting.durationMins,
    location: meeting.location,
    joinUrl: meeting.joinUrl,
    organizerEmail: process.env.SMTP_USER?.trim() || undefined,
  });

  const emailResult = await sendRealEmailIfPermitted({
    toEmailEncrypted: meeting.lead.emailEncrypted,
    allowLiveEmail: meeting.lead.allowLiveEmail,
    subject: `Reminder: ${meeting.title} (${formattedWhen} IST) — VaultEdu`,
    textBody: [
      `Hello ${meeting.lead.fullName},`,
      "",
      `This is a friendly reminder for your upcoming ${meeting.channel} counselling session:`,
      `Title: ${meeting.title}`,
      `When: ${formattedWhen} IST (${meeting.durationMins} mins)`,
      meeting.joinUrl ? `Video Link: ${meeting.joinUrl}` : "",
      meeting.location ? `Location: ${meeting.location}` : "",
      "",
      "Sent via VaultEdu Zero-Trust Gateway — your email address remained masked to staff.",
    ]
      .filter((l) => l !== "")
      .join("\n"),
    htmlBody: buildBrandedEmailHtml({
      heading: "Session Reminder",
      studentName: meeting.lead.fullName,
      counsellorName: meeting.counsellor.name,
      programInterest: meeting.lead.programInterest,
      bodyHtml: `<p style="margin:0 0 12px;">Friendly reminder for your upcoming <strong>${escapeHtml(meeting.channel)}</strong> session:</p>
<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px 14px;font-size:13px;">
  <div><strong>Session:</strong> ${escapeHtml(meeting.title)}</div>
  <div><strong>When:</strong> ${escapeHtml(formattedWhen)} IST (${meeting.durationMins} mins)</div>
  ${meeting.location ? `<div><strong>Location:</strong> ${escapeHtml(meeting.location)}</div>` : ""}
</div>`,
      ctaLabel: meeting.joinUrl ? "Join Secure Video Room" : undefined,
      ctaUrl: meeting.joinUrl,
    }),
    icsAttachment: {
      filename: `vaultedu-session-${meeting.id.slice(-6)}.ics`,
      content: icsContent,
    },
  });

  await prisma.interaction.create({
    data: {
      leadId: meeting.leadId,
      channel: ChannelType.EMAIL,
      direction: InteractionDirection.OUTBOUND,
      bodyRedacted: `Reminder email dispatched for "${meeting.title}" (${formattedWhen} IST).`,
      piiRedactedCount: 0,
      metadata: {
        type: "MEETING_REMINDER",
        meetingId: meeting.id,
        emailDeliveryMode: emailResult.deliveredVia,
        icsAttached: true,
        maskedTarget: meeting.lead.emailMasked ?? "[NO-EMAIL]",
      } as Prisma.InputJsonObject,
      actorId: gate.user.id,
    },
  });

  // 3. WhatsApp reminder receipt
  await prisma.interaction.create({
    data: {
      leadId: meeting.leadId,
      channel: ChannelType.WHATSAPP,
      direction: InteractionDirection.OUTBOUND,
      bodyRedacted: `WhatsApp reminder sent for "${meeting.title}" scheduled on ${formattedWhen} IST.`,
      piiRedactedCount: 0,
      metadata: {
        type: "MEETING_REMINDER",
        meetingId: meeting.id,
        whatsappCategory: "UTILITY",
        estimatedCostInr: 0.115,
        maskedTarget: meeting.lead.phoneMasked,
      } as Prisma.InputJsonObject,
      actorId: gate.user.id,
    },
  });

  await prisma.scheduledMeeting.update({
    where: { id: meeting.id },
    data: { reminderSentAt: new Date() },
  });

  return NextResponse.json({
    reminded: true,
    emailDeliveryMode: emailResult.deliveredVia,
  });
}
