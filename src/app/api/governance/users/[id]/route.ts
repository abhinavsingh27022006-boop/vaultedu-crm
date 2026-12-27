import { NextResponse } from "next/server";
import { z } from "zod";
import {
  AuditAction,
  ConsentStatus,
  DeviceStatus,
  PipelineStage,
  UserRole,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { enforcePerimeter, perimeterErrorResponse } from "@/lib/perimeter";
import { allocateCounsellor } from "@/lib/allocation";
import { writeAuditLog } from "@/lib/audit";
import {
  formatSpecialties,
  parseSpecialties,
  serializeUserSafe,
} from "@/lib/serializers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const patchStaffSchema = z.object({
  isActive: z.boolean().optional(),
  role: z.enum(["COUNSELLOR", "TEAM_LEAD"]).optional(),
  specialties: z.array(z.string().trim().min(1).max(60)).optional(),
  revokeAllDevices: z.boolean().default(true),
  reassignOpenLeads: z.boolean().default(true),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const gate = await enforcePerimeter(req, {
    requiredRoles: [UserRole.MANAGER],
  });
  if (!gate.ok) {
    return perimeterErrorResponse(gate);
  }

  const { id } = await context.params;

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { code: "INVALID_JSON", message: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const parsed = patchStaffSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message:
          parsed.error.issues[0]?.message ??
          "Invalid staff update parameters.",
      },
      { status: 400 }
    );
  }

  const {
    isActive,
    role,
    specialties,
    revokeAllDevices,
    reassignOpenLeads,
  } = parsed.data;

  // Self-Protection Guard
  if (id === gate.user.id && isActive === false) {
    return NextResponse.json(
      {
        code: "CANNOT_SUSPEND_SELF",
        message: "You cannot suspend your own Manager account.",
      },
      { status: 400 }
    );
  }

  if (id === gate.user.id && role !== undefined) {
    return NextResponse.json(
      {
        code: "CANNOT_DEMOTE_SELF",
        message: "You cannot change your own Manager role.",
      },
      { status: 400 }
    );
  }

  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) {
    return NextResponse.json(
      { code: "NOT_FOUND", message: "Staff account not found." },
      { status: 404 }
    );
  }

  if (target.role === UserRole.MANAGER && role !== undefined) {
    return NextResponse.json(
      {
        code: "PROTECTED_ROLE",
        message: "Manager role cannot be downgraded via this endpoint.",
      },
      { status: 400 }
    );
  }

  const isSuspending = isActive === false;
  const openLeadsToReassign =
    isSuspending && reassignOpenLeads
      ? await prisma.lead.findMany({
          where: {
            assignedToId: target.id,
            consentStatus: { not: ConsentStatus.ERASED },
            stage: {
              notIn: [PipelineStage.ENROLLED, PipelineStage.LOST],
            },
          },
          select: { id: true, programInterest: true },
        })
      : [];

  if (openLeadsToReassign.length > 0) {
    const otherActiveCounsellors = await prisma.user.count({
      where: {
        role: UserRole.COUNSELLOR,
        isActive: true,
        id: { not: target.id },
      },
    });
    if (otherActiveCounsellors === 0) {
      return NextResponse.json(
        {
          code: "NO_ACTIVE_COUNSELLORS",
          message:
            "Cannot auto-reassign open leads because no other active counsellors are available.",
        },
        { status: 409 }
      );
    }
  }

  const nextRole = role !== undefined ? (role as UserRole) : target.role;
  const updateData: {
    isActive?: boolean;
    role?: UserRole;
    specialization?: string;
    maxActiveLeads?: number;
  } = {};

  if (isActive !== undefined) {
    updateData.isActive = isActive;
  }
  if (role !== undefined) {
    updateData.role = nextRole;
    updateData.maxActiveLeads = nextRole === UserRole.TEAM_LEAD ? 60 : 40;
  }
  if (specialties !== undefined) {
    updateData.specialization = formatSpecialties(
      specialties,
      nextRole === UserRole.TEAM_LEAD ? "ALL" : "General"
    );
  }

  const updated =
    Object.keys(updateData).length > 0
      ? await prisma.user.update({
          where: { id: target.id },
          data: updateData,
        })
      : target;

  let revokedDevicesCount = 0;
  let reassignedLeadsCount = 0;

  if (isSuspending) {
    if (revokeAllDevices) {
      const revoked = await prisma.registeredDevice.updateMany({
        where: {
          userId: target.id,
          status: { not: DeviceStatus.REVOKED },
        },
        data: {
          status: DeviceStatus.REVOKED,
          revokedAt: new Date(),
        },
      });
      revokedDevicesCount = revoked.count;
    }

    if (reassignOpenLeads && openLeadsToReassign.length > 0) {
      for (const lead of openLeadsToReassign) {
        const allocation = await allocateCounsellor(
          lead.programInterest,
          target.id
        );
        await prisma.lead.update({
          where: { id: lead.id },
          data: { assignedToId: allocation.counsellorId },
        });
        reassignedLeadsCount += 1;
      }
    }
  }

  const actionLabel = isSuspending
    ? "SUSPENDED"
    : isActive === true && target.isActive === false
      ? "REACTIVATED"
      : "UPDATED";

  await writeAuditLog({
    action: AuditAction.STAFF_STATUS_CHANGE,
    actorId: gate.user.id,
    actorEmail: gate.user.email,
    ipAddress: gate.clientIp,
    deviceId: gate.device?.id ?? null,
    details: `${actionLabel} staff "${updated.name}" <${updated.email}> role=${updated.role} • revokedDevicesCount=${revokedDevicesCount} • reassignedLeadsCount=${reassignedLeadsCount}`,
  });

  return NextResponse.json({
    user: {
      ...serializeUserSafe(updated),
      specialties: parseSpecialties(updated.specialization),
    },
    revokedDevicesCount,
    reassignedLeadsCount,
  });
}
