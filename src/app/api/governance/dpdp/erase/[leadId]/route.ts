import { NextResponse } from "next/server";
import { AuditAction, ConsentStatus, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { enforcePerimeter, perimeterErrorResponse } from "@/lib/perimeter";
import { serializeLeadSafe } from "@/lib/serializers";
import { writeAuditLog } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ leadId: string }> }
) {
  const gate = await enforcePerimeter(req, {
    requiredRoles: [UserRole.MANAGER],
  });
  if (!gate.ok) {
    return perimeterErrorResponse(gate);
  }

  const { leadId } = await context.params;
  const existing = await prisma.lead.findUnique({ where: { id: leadId } });
  if (!existing) {
    return NextResponse.json(
      { code: "NOT_FOUND", message: "Lead not found." },
      { status: 404 }
    );
  }

  if (existing.consentStatus === ConsentStatus.ERASED) {
    return NextResponse.json({
      erased: true,
      alreadyErased: true,
      lead: serializeLeadSafe(existing),
    });
  }

  const anonymizedLabel = `Erased Principal #${existing.id
    .slice(-6)
    .toUpperCase()}`;

  const updatedLead = await prisma.$transaction(async (tx) => {
    const lead = await tx.lead.update({
      where: { id: existing.id },
      data: {
        fullName: anonymizedLabel,
        phoneEncrypted: "ERASED_DPDP_RULE_8",
        phoneMasked: "[ERASED]",
        phoneLookupHash: `erased_${existing.id}`,
        emailEncrypted: null,
        emailMasked: "[ERASED]",
        guardianName: null,
        consentStatus: ConsentStatus.ERASED,
        erasedAt: new Date(),
      },
    });

    await tx.interaction.updateMany({
      where: { leadId: existing.id },
      data: {
        bodyRedacted: "[Content purged per DPDP Act Right to Erasure]",
      },
    });

    await tx.aiCache.deleteMany({
      where: { leadId: existing.id },
    });

    return lead;
  });

  await writeAuditLog({
    action: AuditAction.ERASE_PII,
    actorId: gate.user.id,
    actorEmail: gate.user.email,
    leadId: existing.id,
    ipAddress: gate.clientIp,
    deviceId: gate.device?.id ?? null,
    details:
      "Executed DPDP Rule 8 Right to Erasure: PII ciphertext & chat bodies permanently purged; anonymized funnel retained.",
  });

  return NextResponse.json({
    erased: true,
    lead: serializeLeadSafe(updatedLead),
  });
}
