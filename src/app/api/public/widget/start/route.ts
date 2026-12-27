import { NextResponse } from "next/server";
import { z } from "zod";
import { ChannelType, ConsentStatus, MeetingStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { signWidgetToken } from "@/lib/auth";
import { hashEmailLookup, hashPassword, hashPhoneLookup } from "@/lib/crypto";
import { captureOrDeduplicateLead } from "@/lib/lead-capture";
import { ingestInboundViaGateway } from "@/lib/gateway";
import {
  buildBrandedEmailHtml,
  escapeHtml,
  sendRealEmailIfPermitted,
} from "@/lib/mailer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const widgetStartSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  age: z.number().int().min(14).max(80),
  phone: z
    .string()
    .trim()
    .refine((val) => val.replace(/\D/g, "").length >= 10, {
      message: "Phone number must contain at least 10 digits.",
    }),
  email: z.string().trim().email().optional().or(z.literal("")),
  password: z.string().min(6).max(64).optional(),
  activityEvent: z.string().trim().max(160).optional(),
  programInterest: z.string().trim().min(2).max(120),
  initialMessage: z.string().trim().max(2000).optional(),
  consentGranted: z.literal(true),
});

export async function POST(req: Request) {
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { code: "INVALID_JSON", message: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const parsed = widgetStartSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message:
          "Valid student profile, optional password (min 6 chars), and DPDP consent are required.",
      },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const cleanEmail = data.email?.trim() ? data.email.trim() : null;
  const emailHash = cleanEmail ? hashEmailLookup(cleanEmail) : null;
  const phoneHash = hashPhoneLookup(data.phone);

  // Deduplicate by phoneLookupHash OR emailLookupHash (if email matches an existing non-erased lead)
  const existingByPhone = await prisma.lead.findFirst({
    where: {
      phoneLookupHash: phoneHash,
      consentStatus: { not: ConsentStatus.ERASED },
    },
    include: { assignedTo: { select: { name: true } } },
  });

  const existingByEmail =
    !existingByPhone && emailHash
      ? await prisma.lead.findFirst({
          where: {
            emailLookupHash: emailHash,
            consentStatus: { not: ConsentStatus.ERASED },
          },
          include: { assignedTo: { select: { name: true } } },
        })
      : null;

  let leadRecord;
  let isExistingLead = false;
  let assignedCounsellorName = "Admissions Desk";

  if (existingByEmail) {
    leadRecord = existingByEmail;
    isExistingLead = true;
    assignedCounsellorName =
      existingByEmail.assignedTo?.name ?? "Admissions Desk";
  } else {
    const captured = await captureOrDeduplicateLead({
      fullName: data.fullName,
      age: data.age,
      phone: data.phone,
      email: cleanEmail,
      programInterest: data.programInterest,
      sourceChannel: ChannelType.WEB_CHAT,
    });
    leadRecord = captured.lead;
    isExistingLead = captured.isExistingLead;
    assignedCounsellorName = captured.assignedCounsellorName;
  }

  const activityText =
    data.activityEvent && data.activityEvent.length > 0
      ? data.activityEvent
      : `Active on ${data.programInterest} Admissions Portal`;

  const allowLiveEmail = Boolean(cleanEmail && cleanEmail.length > 3)
    ? true
    : leadRecord.allowLiveEmail;

  const updatedLead = await prisma.lead.update({
    where: { id: leadRecord.id },
    data: {
      lastOnlineAt: new Date(),
      lastActivity: activityText,
      allowLiveEmail,
      ...(emailHash ? { emailLookupHash: emailHash } : {}),
      ...(data.password
        ? {
            studentPasswordHash: hashPassword(data.password),
          }
        : {}),
    },
  });

  const initialMessage =
    data.initialMessage && data.initialMessage.length > 0
      ? data.initialMessage
      : data.activityEvent && data.activityEvent.length > 0
        ? `[Portal Activity] ${data.activityEvent}`
        : "Hi, I have an admissions enquiry.";

  await ingestInboundViaGateway({
    leadId: updatedLead.id,
    channel: ChannelType.WEB_CHAT,
    body: initialMessage,
    metadata: {
      widgetOrigin: "college-website",
      ...(data.activityEvent ? { type: "PORTAL_ACTIVITY" } : {}),
    },
  });

  // Safe non-blocking welcome email when student supplies a real email
  let emailDeliveryMode: string = "SIMULATED_GATEWAY";
  if (updatedLead.allowLiveEmail && updatedLead.emailEncrypted) {
    const subject = "Your Admissions Enquiry is Assigned — VaultEdu";
    const textBody = [
      `Hello ${updatedLead.fullName},`,
      "",
      `Thank you for reaching out about ${updatedLead.programInterest}.`,
      `Your assigned admissions counsellor is ${assignedCounsellorName}.`,
      "",
      "You can continue chatting or view upcoming counselling sessions securely in the VaultEdu Admissions Portal.",
      "",
      "Sent via VaultEdu Zero-Trust Gateway — your email address remained masked to staff.",
    ].join("\n");
    const htmlBody = buildBrandedEmailHtml({
      heading: "Your Admissions Enquiry is Assigned",
      studentName: updatedLead.fullName,
      counsellorName: assignedCounsellorName,
      programInterest: updatedLead.programInterest,
      bodyHtml: `<p style="margin:0 0 10px;">Thank you for registering your enquiry for <strong>${escapeHtml(updatedLead.programInterest)}</strong>.</p>
<p style="margin:0;">Your dedicated counsellor <strong>${escapeHtml(assignedCounsellorName)}</strong> has been assigned and will respond shortly via our secure Zero-Trust Admissions Portal.</p>`,
    });

    const emailRes = await sendRealEmailIfPermitted({
      toEmailEncrypted: updatedLead.emailEncrypted,
      allowLiveEmail: updatedLead.allowLiveEmail,
      subject,
      textBody,
      htmlBody,
    });
    emailDeliveryMode = emailRes.deliveredVia;
  }

  const widgetToken = await signWidgetToken({
    leadId: updatedLead.id,
    fullName: updatedLead.fullName,
  });

  // Expose ONLY WEB_CHAT interactions and non-cancelled upcoming meetings (never internal calls/notes or raw PII)
  const [messages, upcomingMeetings] = await Promise.all([
    prisma.interaction.findMany({
      where: {
        leadId: updatedLead.id,
        channel: ChannelType.WEB_CHAT,
      },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        channel: true,
        direction: true,
        bodyRedacted: true,
        piiRedactedCount: true,
        metadata: true,
        createdAt: true,
        actor: {
          select: { name: true, role: true },
        },
      },
    }),
    prisma.scheduledMeeting.findMany({
      where: {
        leadId: updatedLead.id,
        status: { not: MeetingStatus.CANCELLED },
      },
      orderBy: { scheduledAt: "asc" },
      select: {
        id: true,
        title: true,
        channel: true,
        scheduledAt: true,
        durationMins: true,
        joinUrl: true,
        location: true,
        status: true,
        counsellor: {
          select: { name: true },
        },
      },
    }),
  ]);

  return NextResponse.json(
    {
      widgetToken,
      leadId: updatedLead.id,
      fullName: updatedLead.fullName,
      phoneMasked: updatedLead.phoneMasked,
      emailMasked: updatedLead.emailMasked,
      programInterest: updatedLead.programInterest,
      assignedCounsellorName,
      isExistingLead,
      isOnlineNow: true,
      lastActivity: updatedLead.lastActivity,
      hasStudentAccount: Boolean(updatedLead.studentPasswordHash),
      allowLiveEmail: Boolean(updatedLead.allowLiveEmail),
      emailDeliveryMode,
      messages,
      upcomingMeetings,
    },
    { status: 201 }
  );
}
