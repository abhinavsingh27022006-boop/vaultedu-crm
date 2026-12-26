import { NextResponse } from "next/server";
import { z } from "zod";
import { ChannelType } from "@prisma/client";
import { enforcePerimeter, perimeterErrorResponse } from "@/lib/perimeter";
import { serializeLeadSafe } from "@/lib/serializers";
import { captureOrDeduplicateLead } from "@/lib/lead-capture";
import { ingestInboundViaGateway } from "@/lib/gateway";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const captureSchema = z.object({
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
  campusOrTrack: z.string().trim().max(120).optional(),
  sourceChannel: z.nativeEnum(ChannelType),
  consentGranted: z.literal(true),
  guardianName: z.string().trim().max(120).optional(),
  guardianConsentVerified: z.boolean().optional(),
  notes: z.string().trim().max(2000).optional(),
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

  const parsed = captureSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: "Valid student details and explicit DPDP consent are required.",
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
    campusOrTrack: data.campusOrTrack || null,
    sourceChannel: data.sourceChannel,
    guardianName: data.guardianName || null,
    guardianConsentVerified: data.guardianConsentVerified,
  });

  const initialBody =
    data.notes?.trim() ||
    `Lead registered via ${data.sourceChannel} by ${gate.user.name} for ${data.programInterest}.`;

  await ingestInboundViaGateway({
    leadId: captured.lead.id,
    channel: data.sourceChannel,
    body: initialBody,
    metadata: {
      capturedBy: gate.user.email,
      isExistingLead: captured.isExistingLead,
    },
  });

  return NextResponse.json(
    {
      lead: serializeLeadSafe(captured.lead),
      isExistingLead: captured.isExistingLead,
      assignedCounsellorName: captured.assignedCounsellorName,
    },
    { status: captured.isExistingLead ? 200 : 201 }
  );
}
