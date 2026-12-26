import { NextResponse } from "next/server";
import { z } from "zod";
import { ChannelType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { signWidgetToken } from "@/lib/auth";
import { captureOrDeduplicateLead } from "@/lib/lead-capture";
import { ingestInboundViaGateway } from "@/lib/gateway";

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
  programInterest: z.string().trim().min(2).max(120),
  initialMessage: z.string().trim().min(1).max(2000),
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
          "Valid student profile, initial message, and DPDP consent are required.",
      },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const captured = await captureOrDeduplicateLead({
    fullName: data.fullName,
    age: data.age,
    phone: data.phone,
    email: data.email || null,
    programInterest: data.programInterest,
    sourceChannel: ChannelType.WEB_CHAT,
  });

  await ingestInboundViaGateway({
    leadId: captured.lead.id,
    channel: ChannelType.WEB_CHAT,
    body: data.initialMessage,
    metadata: { widgetOrigin: "college-website" },
  });

  const widgetToken = await signWidgetToken({
    leadId: captured.lead.id,
    fullName: captured.lead.fullName,
  });

  // Expose ONLY WEB_CHAT interactions (never internal calls/notes or raw PII)
  const messages = await prisma.interaction.findMany({
    where: {
      leadId: captured.lead.id,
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
  });

  return NextResponse.json(
    {
      widgetToken,
      leadId: captured.lead.id,
      fullName: captured.lead.fullName,
      phoneMasked: captured.lead.phoneMasked,
      assignedCounsellorName: captured.assignedCounsellorName,
      isExistingLead: captured.isExistingLead,
      messages,
    },
    { status: 201 }
  );
}
