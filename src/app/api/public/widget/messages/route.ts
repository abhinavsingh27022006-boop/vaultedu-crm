import { NextResponse } from "next/server";
import { ChannelType, MeetingStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { verifyWidgetToken } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const token = req.headers.get("x-widget-token")?.trim() ?? "";
  const payload = await verifyWidgetToken(token);
  if (!payload) {
    return NextResponse.json(
      { code: "UNAUTHENTICATED", message: "Valid widget token is required." },
      { status: 401 }
    );
  }

  const { searchParams } = new URL(req.url);
  const afterRaw = searchParams.get("after");
  let afterDate: Date | undefined;
  if (afterRaw) {
    const parsedDate = new Date(afterRaw);
    if (!Number.isNaN(parsedDate.getTime())) {
      afterDate = parsedDate;
    }
  }

  // Strictly scoped to WEB_CHAT channel only + non-cancelled upcoming meetings
  const [messages, upcomingMeetings] = await Promise.all([
    prisma.interaction.findMany({
      where: {
        leadId: payload.leadId,
        channel: ChannelType.WEB_CHAT,
        ...(afterDate ? { createdAt: { gt: afterDate } } : {}),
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
        leadId: payload.leadId,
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
    messages,
    upcomingMeetings,
    leadId: payload.leadId,
  });
}
