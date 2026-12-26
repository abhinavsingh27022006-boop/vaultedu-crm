import { NextResponse } from "next/server";
import { z } from "zod";
import { AuditAction, ConsentStatus, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { enforcePerimeter, perimeterErrorResponse } from "@/lib/perimeter";
import { writeAuditLog } from "@/lib/audit";
import {
  GEMINI_MODEL_ID,
  MINOR_PRIORITY_SIGNAL,
  generateCounsellorAssist,
  type AiAssistBrief,
  type PiiStrippedProof,
} from "@/lib/ai";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const assistRequestSchema = z.object({
  leadId: z.string().min(1),
  forceRefresh: z.boolean().optional(),
});

interface StoredBriefEnvelope {
  brief: AiAssistBrief;
  prioritySignal: string;
  minorSafeguardActive: boolean;
  piiStrippedProof: PiiStrippedProof;
}

function readStoredBriefEnvelope(
  raw: unknown,
  isMinor: boolean
): StoredBriefEnvelope | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  if (obj.brief && typeof obj.brief === "object") {
    const b = obj.brief as Record<string, unknown>;
    if (
      typeof b.targetProgram === "string" &&
      typeof b.keyBlocker === "string" &&
      typeof b.recommendedNextStep === "string"
    ) {
      const proofObj = (obj.piiStrippedProof ?? {}) as Record<string, unknown>;
      return {
        brief: {
          targetProgram: b.targetProgram,
          keyBlocker: b.keyBlocker,
          recommendedNextStep: b.recommendedNextStep,
        },
        prioritySignal: isMinor
          ? MINOR_PRIORITY_SIGNAL
          : typeof obj.prioritySignal === "string"
            ? obj.prioritySignal
            : "STANDARD FOLLOW-UP — Reply within 4 hrs",
        minorSafeguardActive: isMinor,
        piiStrippedProof: {
          rawNameRemoved: Boolean(proofObj.rawNameRemoved ?? true),
          rawContactRemoved: Boolean(proofObj.rawContactRemoved ?? true),
          payloadPreview:
            typeof proofObj.payloadPreview === "string"
              ? proofObj.payloadPreview
              : "Admissions Record (Zero-PII Tokenized): Student Token: [STUDENT]",
        },
      };
    }
  }

  return null;
}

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

  const parsed = assistRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { code: "VALIDATION_ERROR", message: "A valid leadId is required." },
      { status: 400 }
    );
  }

  const { leadId, forceRefresh } = parsed.data;

  const lead = await prisma.lead.findUnique({
    where: { id: leadId },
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
        message: "Your role does not have permission to access unassigned leads.",
      },
      { status: 403 }
    );
  }

  if (lead.consentStatus !== ConsentStatus.GRANTED) {
    return NextResponse.json(
      {
        code: "CONSENT_BLOCKED",
        message:
          "AI Assist is blocked because student DPDP consent is withdrawn or erased.",
      },
      { status: 403 }
    );
  }

  const latestInteractionsDesc = await prisma.interaction.findMany({
    where: { leadId: lead.id },
    orderBy: { createdAt: "desc" },
    take: 12,
    select: {
      id: true,
      channel: true,
      direction: true,
      bodyRedacted: true,
      createdAt: true,
    },
  });

  const interactions = [...latestInteractionsDesc].reverse();
  const latestInteractionId =
    interactions[interactions.length - 1]?.id ?? "none";

  const cached = await prisma.aiCache.findUnique({
    where: { leadId: lead.id },
  });

  if (
    cached &&
    cached.lastInteractionId === latestInteractionId &&
    !forceRefresh &&
    cached.draftEn &&
    cached.draftHinglish
  ) {
    const envelope = readStoredBriefEnvelope(cached.briefJson, lead.isMinor);
    if (envelope) {
      return NextResponse.json({
        brief: envelope.brief,
        draftEn: cached.draftEn,
        draftHinglish: cached.draftHinglish,
        prioritySignal: envelope.prioritySignal,
        minorSafeguardActive: envelope.minorSafeguardActive,
        source: "postgres-cache",
        model: GEMINI_MODEL_ID,
        piiStrippedProof: envelope.piiStrippedProof,
      });
    }
  }

  const result = await generateCounsellorAssist({
    programInterest: lead.programInterest,
    campusOrTrack: lead.campusOrTrack,
    stage: lead.stage,
    sourceChannel: lead.sourceChannel,
    isMinor: lead.isMinor,
    guardianConsentVerified: lead.guardianConsentVerified,
    fullNameToStrip: lead.fullName,
    guardianNameToStrip: lead.guardianName,
    interactions,
  });

  const envelopeToStore: StoredBriefEnvelope = {
    brief: result.brief,
    prioritySignal: result.prioritySignal,
    minorSafeguardActive: result.minorSafeguardActive,
    piiStrippedProof: result.piiStrippedProof,
  };

  await prisma.aiCache.upsert({
    where: { leadId: lead.id },
    create: {
      leadId: lead.id,
      lastInteractionId: latestInteractionId,
      briefJson: envelopeToStore as unknown as object,
      draftEn: result.draftEn,
      draftHinglish: result.draftHinglish,
    },
    update: {
      lastInteractionId: latestInteractionId,
      briefJson: envelopeToStore as unknown as object,
      draftEn: result.draftEn,
      draftHinglish: result.draftHinglish,
    },
  });

  await writeAuditLog({
    action: AuditAction.AI_ASSIST,
    actorId: gate.user.id,
    actorEmail: gate.user.email,
    leadId: lead.id,
    ipAddress: gate.clientIp,
    deviceId: gate.device?.id ?? null,
    details: `Zero-PII AI assist executed (source=${result.source}, model=${result.model}, minorSafeguard=${result.minorSafeguardActive})`,
  });

  return NextResponse.json(result);
}
