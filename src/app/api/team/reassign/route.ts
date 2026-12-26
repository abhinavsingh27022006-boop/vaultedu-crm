import { NextResponse } from "next/server";
import { z } from "zod";
import { AuditAction, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { enforcePerimeter, perimeterErrorResponse } from "@/lib/perimeter";
import { allocateCounsellor } from "@/lib/allocation";
import { writeAuditLog } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const reassignSchema = z
  .object({
    leadIds: z.array(z.string().min(1)).min(1).max(25),
    targetCounsellorId: z.string().min(1).optional(),
    autoAllocate: z.boolean().optional(),
  })
  .refine((d) => Boolean(d.targetCounsellorId) || d.autoAllocate === true, {
    message: "Provide targetCounsellorId or set autoAllocate to true.",
  });

export async function POST(req: Request) {
  const gate = await enforcePerimeter(req, {
    requiredRoles: [UserRole.TEAM_LEAD, UserRole.MANAGER],
  });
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

  const parsed = reassignSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: "Provide 1-25 leadIds and either targetCounsellorId or autoAllocate.",
      },
      { status: 400 }
    );
  }

  const uniqueLeadIds = Array.from(new Set(parsed.data.leadIds));
  const { targetCounsellorId, autoAllocate } = parsed.data;

  let fixedTarget: { id: string; name: string } | null = null;
  if (targetCounsellorId) {
    const targetUser = await prisma.user.findUnique({
      where: { id: targetCounsellorId },
      select: { id: true, name: true, role: true, isActive: true },
    });
    if (
      !targetUser ||
      !targetUser.isActive ||
      targetUser.role !== UserRole.COUNSELLOR
    ) {
      return NextResponse.json(
        {
          code: "INVALID_COUNSELLOR",
          message: "Target user must be an active COUNSELLOR.",
        },
        { status: 400 }
      );
    }
    fixedTarget = { id: targetUser.id, name: targetUser.name };
  }

  const leads = await prisma.lead.findMany({
    where: { id: { in: uniqueLeadIds } },
    select: {
      id: true,
      programInterest: true,
      assignedToId: true,
    },
  });

  if (leads.length === 0) {
    return NextResponse.json(
      { code: "NOT_FOUND", message: "No matching leads found to reassign." },
      { status: 404 }
    );
  }

  const assignments: Array<{
    leadId: string;
    assignedToId: string;
    assignedToName: string;
  }> = [];

  for (const lead of leads) {
    let targetId: string;
    let targetName: string;

    if (fixedTarget) {
      targetId = fixedTarget.id;
      targetName = fixedTarget.name;
    } else if (autoAllocate) {
      const picked = await allocateCounsellor(
        lead.programInterest,
        lead.assignedToId ?? undefined
      );
      targetId = picked.counsellorId;
      targetName = picked.counsellorName;
    } else {
      return NextResponse.json(
        {
          code: "VALIDATION_ERROR",
          message: "Missing reassignment target.",
        },
        { status: 400 }
      );
    }

    const newSlaDueAt = new Date(
      Date.now() + gate.orgSetting.slaMinutes * 60_000
    );

    await prisma.lead.update({
      where: { id: lead.id },
      data: {
        assignedToId: targetId,
        slaDueAt: newSlaDueAt,
      },
    });

    await writeAuditLog({
      action: AuditAction.REASSIGN_LEAD,
      actorId: gate.user.id,
      actorEmail: gate.user.email,
      leadId: lead.id,
      ipAddress: gate.clientIp,
      deviceId: gate.device?.id ?? null,
      details: `Reassigned lead to ${targetName}`,
    });

    assignments.push({
      leadId: lead.id,
      assignedToId: targetId,
      assignedToName: targetName,
    });
  }

  return NextResponse.json({
    reassignedCount: assignments.length,
    assignments,
  });
}
