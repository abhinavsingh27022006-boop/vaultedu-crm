import { NextResponse } from "next/server";
import { z } from "zod";
import { ChannelType } from "@prisma/client";
import { verifyWidgetToken } from "@/lib/auth";
import { ingestInboundViaGateway } from "@/lib/gateway";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const widgetMessageSchema = z.object({
  body: z.string().trim().min(1).max(2000),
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

  const parsed = widgetMessageSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { code: "VALIDATION_ERROR", message: "Message body is required." },
      { status: 400 }
    );
  }

  const result = await ingestInboundViaGateway({
    leadId: payload.leadId,
    channel: ChannelType.WEB_CHAT,
    body: parsed.data.body,
    metadata: { widgetOrigin: "college-website" },
  });

  if (!result.ok) {
    return NextResponse.json(
      { code: result.code, message: result.message },
      { status: result.status }
    );
  }

  return NextResponse.json(
    {
      message: {
        id: result.interaction.id,
        channel: result.interaction.channel,
        direction: result.interaction.direction,
        bodyRedacted: result.interaction.bodyRedacted,
        piiRedactedCount: result.interaction.piiRedactedCount,
        createdAt: result.interaction.createdAt,
      },
      piiRedactedCount: result.piiRedactedCount,
    },
    { status: 201 }
  );
}
