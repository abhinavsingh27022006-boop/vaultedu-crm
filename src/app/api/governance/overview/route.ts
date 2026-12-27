import { NextResponse } from "next/server";
import {
  AuditAction,
  ConsentStatus,
  DeviceStatus,
  PipelineStage,
  UserRole,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { enforcePerimeter, perimeterErrorResponse } from "@/lib/perimeter";
import { parseSpecialties, serializeLeadSafe } from "@/lib/serializers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ROLE_SORT_ORDER: Record<UserRole, number> = {
  [UserRole.MANAGER]: 0,
  [UserRole.TEAM_LEAD]: 1,
  [UserRole.COUNSELLOR]: 2,
};

export async function GET(req: Request) {
  const gate = await enforcePerimeter(req, {
    requiredRoles: [UserRole.MANAGER],
  });
  if (!gate.ok) {
    return perimeterErrorResponse(gate);
  }

  const [
    staffUsers,
    devices,
    ipAllowlist,
    auditLogs,
    totalAuditLogs,
    anomalyCount,
    blockedPerimeterCount,
    totalLeads,
    grantedCount,
    withdrawnCount,
    erasedCount,
    minorsTotal,
    minorsVerified,
    redactionAgg,
    dpdpLeadsRaw,
  ] = await Promise.all([
    prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        specialization: true,
        maxActiveLeads: true,
        createdAt: true,
        _count: {
          select: {
            assignedLeads: {
              where: {
                consentStatus: { not: ConsentStatus.ERASED },
                stage: {
                  notIn: [PipelineStage.ENROLLED, PipelineStage.LOST],
                },
              },
            },
            devices: true,
          },
        },
        devices: {
          where: { status: DeviceStatus.APPROVED },
          select: { id: true },
        },
      },
    }),
    prisma.registeredDevice.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        userId: true,
        deviceName: true,
        status: true,
        lastIp: true,
        approvedBy: true,
        revokedAt: true,
        createdAt: true,
        updatedAt: true,
        user: {
          select: {
            name: true,
            email: true,
            role: true,
          },
        },
      },
    }),
    prisma.officeIpAllowlist.findMany({
      orderBy: { createdAt: "desc" },
    }),
    prisma.auditLog.findMany({
      orderBy: { sequenceNumber: "desc" },
      take: 100,
      select: {
        id: true,
        sequenceNumber: true,
        actorId: true,
        actorEmail: true,
        leadId: true,
        action: true,
        ipAddress: true,
        deviceId: true,
        details: true,
        anomalyFlag: true,
        anomalyReason: true,
        prevHash: true,
        recordHash: true,
        createdAt: true,
      },
    }),
    prisma.auditLog.count(),
    prisma.auditLog.count({ where: { anomalyFlag: true } }),
    prisma.auditLog.count({
      where: {
        action: {
          in: [
            AuditAction.BLOCKED_IP,
            AuditAction.BLOCKED_DEVICE,
            AuditAction.BLOCKED_EXPORT,
          ],
        },
      },
    }),
    prisma.lead.count(),
    prisma.lead.count({ where: { consentStatus: ConsentStatus.GRANTED } }),
    prisma.lead.count({ where: { consentStatus: ConsentStatus.WITHDRAWN } }),
    prisma.lead.count({ where: { consentStatus: ConsentStatus.ERASED } }),
    prisma.lead.count({ where: { isMinor: true } }),
    prisma.lead.count({
      where: { isMinor: true, guardianConsentVerified: true },
    }),
    prisma.interaction.aggregate({
      _sum: { piiRedactedCount: true },
    }),
    prisma.lead.findMany({
      orderBy: { createdAt: "desc" },
      take: 25,
    }),
  ]);

  const minorsLocked = Math.max(0, minorsTotal - minorsVerified);
  const totalInlinePiiRedactions = redactionAgg._sum.piiRedactedCount ?? 0;

  const staffRoster = staffUsers
    .map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      isActive: u.isActive,
      specialization: u.specialization,
      specialties: parseSpecialties(u.specialization),
      maxActiveLeads: u.maxActiveLeads,
      openLeadCount: u._count.assignedLeads,
      approvedDeviceCount: u.devices.length,
      totalDeviceCount: u._count.devices,
      createdAt: u.createdAt,
    }))
    .sort((a, b) => {
      const roleDiff =
        (ROLE_SORT_ORDER[a.role] ?? 99) - (ROLE_SORT_ORDER[b.role] ?? 99);
      if (roleDiff !== 0) {
        return roleDiff;
      }
      return a.name.localeCompare(b.name);
    });

  return NextResponse.json({
    orgSetting: gate.orgSetting,
    currentDeviceId: gate.device?.id ?? null,
    currentIp: gate.clientIp,
    staffRoster,
    devices,
    ipAllowlist,
    auditLogs,
    auditSummary: {
      totalAuditLogs,
      anomalyCount,
      blockedPerimeterCount,
    },
    dpdpSummary: {
      totalLeads,
      grantedCount,
      withdrawnCount,
      erasedCount,
      minorsTotal,
      minorsLocked,
      minorsVerified,
      totalInlinePiiRedactions,
    },
    dpdpLeads: dpdpLeadsRaw.map((l) => serializeLeadSafe(l)),
  });
}
