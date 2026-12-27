import { NextResponse } from "next/server";
import { z } from "zod";
import { ChannelType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { verifyWidgetToken } from "@/lib/auth";
import { ingestInboundViaGateway } from "@/lib/gateway";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const activitySchema = z.object({
  activityEvent: z.string().trim().min(2).max(160),
  logToTimeline: z.boolean().default(true),
});

export async function POST(req: Request) {
  const token = req.headers.get("x-widget-token")?.trim() ?? "";
  const payload = await verifyWidgetToken(token);
  if (!payload) {
    return NextResponse.json(
      { code: "UNAUTHENTICATED", message: "Valid widget token is required." },
      { status: 401 }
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

  const parsed = activitySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: "activityEvent (2-160 chars) is required.",
      },
      { status: 400 }
    );
  }

  const { activityEvent, logToTimeline } = parsed.data;

  await prisma.lead.update({
    where: { id: payload.leadId },
    data: {
      lastOnlineAt: new Date(),
      lastActivity: activityEvent,
    },
    select: { id: true },
  });

  if (logToTimeline) {
    await ingestInboundViaGateway({
      leadId: payload.leadId,
      channel: ChannelType.WEB_CHAT,
      body: `[Portal Activity] ${activityEvent}`,
      metadata: { type: "PORTAL_ACTIVITY" },
    });
  }

  return NextResponse.json({
    ok: true,
    lastActivity: activityEvent,
    isOnlineNow: true,
  });
}
