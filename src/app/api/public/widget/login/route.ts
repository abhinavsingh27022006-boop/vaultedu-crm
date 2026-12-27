import { NextResponse } from "next/server";
import { z } from "zod";
import { ChannelType, ConsentStatus, MeetingStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { signWidgetToken } from "@/lib/auth";
import {
  hashEmailLookup,
  hashPhoneLookup,
  verifyPassword,
} from "@/lib/crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const widgetLoginSchema = z.object({
  identifier: z.string().trim().min(3).max(160),
  password: z.string().min(1).max(64),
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

  const parsed = widgetLoginSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: "Email or 10-digit phone number and password are required.",
      },
      { status: 400 }
    );
  }

  const { identifier, password } = parsed.data;
  const orConditions: Array<{
    emailLookupHash?: string;
    phoneLookupHash?: string;
  }> = [];

  if (identifier.includes("@")) {
    orConditions.push({ emailLookupHash: hashEmailLookup(identifier) });
  } else {
    const digits = identifier.replace(/\D/g, "");
    if (digits.length >= 10) {
      orConditions.push({ phoneLookupHash: hashPhoneLookup(identifier) });
    } else {
      orConditions.push({ emailLookupHash: hashEmailLookup(identifier) });
    }
  }

  const lead = await prisma.lead.findFirst({
    where: {
      consentStatus: { not: ConsentStatus.ERASED },
      OR: orConditions,
    },
    include: {
      assignedTo: {
        select: { name: true },
      },
    },
  });

  if (
    !lead ||
    !lead.studentPasswordHash ||
    !verifyPassword(password, lead.studentPasswordHash)
  ) {
    return NextResponse.json(
      {
        code: "INVALID_CREDENTIALS",
        message: "Invalid email/phone or password.",
      },
      { status: 401 }
    );
  }

  const updatedLead = await prisma.lead.update({
    where: { id: lead.id },
    data: {
      lastOnlineAt: new Date(),
      lastActivity: "Returned to Admissions Portal (Authenticated Login)",
    },
  });

  const widgetToken = await signWidgetToken({
    leadId: updatedLead.id,
    fullName: updatedLead.fullName,
  });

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

  return NextResponse.json({
    widgetToken,
    leadId: updatedLead.id,
    fullName: updatedLead.fullName,
    phoneMasked: updatedLead.phoneMasked,
    emailMasked: updatedLead.emailMasked,
    programInterest: updatedLead.programInterest,
    assignedCounsellorName: lead.assignedTo?.name ?? "Admissions Desk",
    isOnlineNow: true,
    allowLiveEmail: Boolean(updatedLead.allowLiveEmail),
    messages,
    upcomingMeetings,
  });
}
