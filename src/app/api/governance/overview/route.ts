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

  // Run sequentially to avoid P2024 pool exhaustion under serverless connection_limit=1.
  const staffUsers = await prisma.user.findMany({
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
  });

  const devices = await prisma.registeredDevice.findMany({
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
  });

  const ipAllowlist = await prisma.officeIpAllowlist.findMany({
    orderBy: { createdAt: "desc" },
  });

  const auditLogs = await prisma.auditLog.findMany({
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
  });

  const auditGroups = await prisma.auditLog.groupBy({
    by: ["action", "anomalyFlag"],
    _count: { _all: true },
  });

  let totalAuditLogs = 0;
  let anomalyCount = 0;
  let blockedPerimeterCount = 0;
  const blockedActions = new Set<AuditAction>([
    AuditAction.BLOCKED_IP,
    AuditAction.BLOCKED_DEVICE,
    AuditAction.BLOCKED_EXPORT,
  ]);
  for (const g of auditGroups) {
    const c = g._count._all;
    totalAuditLogs += c;
    if (g.anomalyFlag) anomalyCount += c;
    if (blockedActions.has(g.action)) blockedPerimeterCount += c;
  }

  const leadGroups = await prisma.lead.groupBy({
    by: ["consentStatus", "isMinor", "guardianConsentVerified"],
    _count: { _all: true },
  });

  let totalLeads = 0;
  let grantedCount = 0;
  let withdrawnCount = 0;
  let erasedCount = 0;
  let minorsTotal = 0;
  let minorsVerified = 0;
  for (const g of leadGroups) {
    const c = g._count._all;
    totalLeads += c;
    if (g.consentStatus === ConsentStatus.GRANTED) grantedCount += c;
    else if (g.consentStatus === ConsentStatus.WITHDRAWN) withdrawnCount += c;
    else if (g.consentStatus === ConsentStatus.ERASED) erasedCount += c;
    if (g.isMinor) {
      minorsTotal += c;
      if (g.guardianConsentVerified) minorsVerified += c;
    }
  }

  const redactionAgg = await prisma.interaction.aggregate({
    _sum: { piiRedactedCount: true },
  });

  const dpdpLeadsRaw = await prisma.lead.findMany({
    orderBy: { createdAt: "desc" },
    take: 25,
  });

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
