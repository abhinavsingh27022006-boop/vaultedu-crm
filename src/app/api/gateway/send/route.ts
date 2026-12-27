import { NextResponse } from "next/server";
import { z } from "zod";
import { ChannelType } from "@prisma/client";
import { enforcePerimeter, perimeterErrorResponse } from "@/lib/perimeter";
import { sendOutboundViaGateway } from "@/lib/gateway";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const sendSchema = z.object({
  leadId: z.string().min(1),
  channel: z.nativeEnum(ChannelType),
  body: z.string().min(1).max(4000),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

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

  const parsed = sendSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: "Valid leadId, channel, and message body are required.",
      },
      { status: 400 }
    );
  }

  const result = await sendOutboundViaGateway({
    leadId: parsed.data.leadId,
    actor: {
      id: gate.user.id,
      email: gate.user.email,
      role: gate.user.role,
      name: gate.user.name,
    },
    clientIp: gate.clientIp,
    deviceId: gate.device?.id ?? null,
    channel: parsed.data.channel,
    body: parsed.data.body,
    metadata: parsed.data.metadata,
  });

  if (!result.ok) {
    return NextResponse.json(
      { code: result.code, message: result.message },
      { status: result.status }
    );
  }

  return NextResponse.json(
    {
      interaction: result.interaction,
      lead: result.lead,
      gatewayReceipt: result.gatewayReceipt,
    },
    { status: 201 }
  );
}
