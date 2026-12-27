import { NextResponse } from "next/server";
import { z } from "zod";
import { MeetingStatus, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { enforcePerimeter, perimeterErrorResponse } from "@/lib/perimeter";
import { scrubInlinePII } from "@/lib/pii-scrubber";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const patchMeetingSchema = z.object({
  status: z.enum(["SCHEDULED", "COMPLETED", "CANCELLED"]).optional(),
  scheduledAt: z.string().datetime().optional(),
  durationMins: z.number().int().min(10).max(120).optional(),
  location: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(500).optional(),
});

export async function PATCH(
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

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { code: "INVALID_JSON", message: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const parsed = patchMeetingSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { code: "VALIDATION_ERROR", message: "Invalid meeting update payload." },
      { status: 400 }
    );
  }

  const existing = await prisma.scheduledMeeting.findUnique({
    where: { id },
  });
  if (!existing) {
    return NextResponse.json(
      { code: "NOT_FOUND", message: "Meeting not found." },
      { status: 404 }
    );
  }

  if (
    gate.user.role === UserRole.COUNSELLOR &&
    existing.counsellorId !== gate.user.id
  ) {
    return NextResponse.json(
      {
        code: "FORBIDDEN_ROLE",
        message: "You do not have permission to update this meeting.",
      },
      { status: 403 }
    );
  }

  const data = parsed.data;
  const newScheduledAt = data.scheduledAt
    ? new Date(data.scheduledAt)
    : undefined;
  if (newScheduledAt && Number.isNaN(newScheduledAt.getTime())) {
    return NextResponse.json(
      { code: "VALIDATION_ERROR", message: "Invalid scheduledAt timestamp." },
      { status: 400 }
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.scheduledMeeting.update({
      where: { id },
      data: {
        ...(data.status ? { status: data.status as MeetingStatus } : {}),
        ...(newScheduledAt ? { scheduledAt: newScheduledAt } : {}),
        ...(data.durationMins !== undefined
          ? { durationMins: data.durationMins }
          : {}),
        ...(data.location !== undefined ? { location: data.location } : {}),
        ...(data.notes !== undefined
          ? { notesRedacted: scrubInlinePII(data.notes).redactedText }
          : {}),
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

    if (newScheduledAt) {
      await tx.lead.update({
        where: { id: existing.leadId },
        data: { nextFollowupAt: newScheduledAt },
      });
    }

    return row;
  });

  const isOnlineNow = Boolean(
    updated.lead.lastOnlineAt &&
      Date.now() - new Date(updated.lead.lastOnlineAt).getTime() <= 35_000
  );

  return NextResponse.json({
    meeting: {
      id: updated.id,
      leadId: updated.leadId,
      counsellorId: updated.counsellorId,
      title: updated.title,
      channel: updated.channel,
      scheduledAt: updated.scheduledAt,
      durationMins: updated.durationMins,
      joinUrl: updated.joinUrl,
      location: updated.location,
      notesRedacted: updated.notesRedacted,
      status: updated.status,
      reminderSentAt: updated.reminderSentAt,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
      lead: {
        id: updated.lead.id,
        fullName: updated.lead.fullName,
        phoneMasked: updated.lead.phoneMasked,
        emailMasked: updated.lead.emailMasked,
        programInterest: updated.lead.programInterest,
        isOnlineNow,
      },
      counsellor: updated.counsellor,
    },
  });
}
