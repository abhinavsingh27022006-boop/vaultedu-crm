import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ChannelType } from "@prisma/client";
import { captureOrDeduplicateLead } from "@/lib/lead-capture";
import { ingestInboundViaGateway } from "@/lib/gateway";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const kioskCheckinSchema = z.object({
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
  consentGranted: z.literal(true),
  guardianName: z.string().trim().max(120).optional(),
  guardianConsentVerified: z.boolean().optional(),
  kioskDesk: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(2000).optional(),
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

  const parsed = kioskCheckinSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message:
          "Valid student details and explicit DPDP consent are required for kiosk check-in.",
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
    campusOrTrack: data.campusOrTrack || "Campus Reception Desk",
    sourceChannel: ChannelType.WALK_IN,
    guardianName: data.guardianName || null,
    guardianConsentVerified: data.guardianConsentVerified,
  });

  const ticketNumber = `VK-${captured.lead.id.slice(-4).toUpperCase()}-${crypto.randomInt(10, 99)}`;
  const deskName = data.kioskDesk?.trim() || "Campus-Reception-Kiosk-01";
  const body =
    data.notes?.trim() ||
    `Walk-in student checked in at ${deskName} for ${data.programInterest} counselling (Token ${ticketNumber}).`;

  await ingestInboundViaGateway({
    leadId: captured.lead.id,
    channel: ChannelType.WALK_IN,
    body,
    metadata: {
      kioskDesk: deskName,
      ticketNumber,
      isExistingLead: captured.isExistingLead,
    },
  });

  return NextResponse.json(
    {
      isExistingLead: captured.isExistingLead,
      leadId: captured.lead.id,
      fullName: captured.lead.fullName,
      phoneMasked: captured.lead.phoneMasked,
      assignedCounsellorName: captured.assignedCounsellorName,
      ticketNumber,
      isMinor: captured.lead.isMinor,
      guardianLockActive:
        captured.lead.isMinor && !captured.lead.guardianConsentVerified,
    },
    { status: captured.isExistingLead ? 200 : 201 }
  );
}
