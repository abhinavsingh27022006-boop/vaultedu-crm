import { NextResponse } from "next/server";
import { z } from "zod";
import { ChannelType, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { enforcePerimeter, perimeterErrorResponse } from "@/lib/perimeter";
import { ingestInboundViaGateway } from "@/lib/gateway";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const simulateInboundSchema = z.object({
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

  const parsed = simulateInboundSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: "Valid leadId, channel, and message body are required.",
      },
      { status: 400 }
    );
  }

  const lead = await prisma.lead.findUnique({
    where: { id: parsed.data.leadId },
    select: { id: true, assignedToId: true },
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
        message: "Counsellors can only simulate inbound messages on their own assigned leads.",
      },
      { status: 403 }
    );
  }

  const result = await ingestInboundViaGateway({
    leadId: parsed.data.leadId,
    channel: parsed.data.channel,
    body: parsed.data.body,
    metadata: {
      ...(parsed.data.metadata ?? {}),
      simulatedBy: gate.user.email,
    },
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
      piiRedactedCount: result.piiRedactedCount,
    },
    { status: 201 }
  );
}
