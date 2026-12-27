import { NextResponse } from "next/server";
import { z } from "zod";
import { AuditAction, PipelineStage, type Prisma, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/audit";
import { serializeLeadSafe } from "@/lib/serializers";
import { enforcePerimeter, perimeterErrorResponse } from "@/lib/perimeter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const patchLeadSchema = z.object({
  stage: z.nativeEnum(PipelineStage).optional(),
  nextFollowupAt: z.string().datetime().nullable().optional(),
  guardianConsentVerified: z.boolean().optional(),
  guardianName: z.string().trim().min(1).max(120).optional(),
});

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const gate = await enforcePerimeter(req);
  if (!gate.ok) {
    return perimeterErrorResponse(gate);
  }

  const { id } = await context.params;
  // Run sequentially to avoid P2024 pool exhaustion under serverless connection_limit=1.
  const lead = await prisma.lead.findUnique({
    where: { id },
    include: {
      assignedTo: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
        },
      },
    },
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
        message: "Your role does not have permission to view unassigned leads.",
      },
      { status: 403 }
    );
  }

  const interactions = await prisma.interaction.findMany({
    where: { leadId: lead.id },
    orderBy: { createdAt: "asc" },
    include: {
      actor: {
        select: {
          id: true,
          name: true,
          role: true,
        },
      },
    },
  });

  const auditEntry = await writeAuditLog({
    action: AuditAction.VIEW_PROFILE,
    actorId: gate.user.id,
    actorEmail: gate.user.email,
    leadId: lead.id,
    ipAddress: gate.clientIp,
    deviceId: gate.device?.id ?? null,
    details: "Opened masked student dossier",
  });

  return NextResponse.json({
    lead: serializeLeadSafe(lead),
    assignedTo: lead.assignedTo,
    interactions,
    auditLogged: true,
    lastAuditEntry: {
      sequenceNumber: auditEntry.sequenceNumber,
      recordHash: auditEntry.recordHash,
      action: auditEntry.action,
      createdAt: auditEntry.createdAt.toISOString(),
    },
  });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const gate = await enforcePerimeter(req);
  if (!gate.ok) {
    return perimeterErrorResponse(gate);
  }

  const { id } = await context.params;
  const lead = await prisma.lead.findUnique({ where: { id } });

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
        message: "Your role does not have permission to modify unassigned leads.",
      },
      { status: 403 }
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

  const parsed = patchLeadSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { code: "VALIDATION_ERROR", message: "Invalid lead update payload." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const updateData: Prisma.LeadUpdateInput = {};
  const changes: string[] = [];

  if (data.stage !== undefined) {
    updateData.stage = data.stage;
    changes.push(`Stage -> ${data.stage}`);
  }
  if (data.nextFollowupAt !== undefined) {
    updateData.nextFollowupAt = data.nextFollowupAt
      ? new Date(data.nextFollowupAt)
      : null;
    changes.push(
      data.nextFollowupAt
        ? `Next Followup -> ${data.nextFollowupAt}`
        : "Next Followup cleared"
    );
  }
  if (data.guardianConsentVerified !== undefined) {
    updateData.guardianConsentVerified = data.guardianConsentVerified;
    changes.push(
      data.guardianConsentVerified
        ? "DPDP Guardian Consent Verified"
        : "DPDP Guardian Consent Unverified"
    );
  }
  if (data.guardianName !== undefined) {
    updateData.guardianName = data.guardianName;
    changes.push(`Guardian Name -> ${data.guardianName}`);
  }

  if (changes.length === 0) {
    return NextResponse.json(
      { code: "VALIDATION_ERROR", message: "No updatable fields provided." },
      { status: 400 }
    );
  }

  const updated = await prisma.lead.update({
    where: { id: lead.id },
    data: updateData,
  });

  await writeAuditLog({
    action: AuditAction.UPDATE_STAGE,
    actorId: gate.user.id,
    actorEmail: gate.user.email,
    leadId: lead.id,
    ipAddress: gate.clientIp,
    deviceId: gate.device?.id ?? null,
    details: changes.join("; "),
  });

  return NextResponse.json({
    lead: serializeLeadSafe(updated),
  });
}
