import { NextResponse } from "next/server";
import { ConsentStatus, PipelineStage, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { enforcePerimeter, perimeterErrorResponse } from "@/lib/perimeter";
import { serializeLeadSafe } from "@/lib/serializers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALL_STAGES: PipelineStage[] = [
  PipelineStage.NEW_LEAD,
  PipelineStage.ATTEMPTED,
  PipelineStage.CONNECTED,
  PipelineStage.COUNSELLING,
  PipelineStage.APPLICATION_STARTED,
  PipelineStage.ENROLLED,
  PipelineStage.LOST,
];

export async function GET(req: Request) {
  const gate = await enforcePerimeter(req, {
    requiredRoles: [UserRole.TEAM_LEAD, UserRole.MANAGER],
  });
  if (!gate.ok) {
    return perimeterErrorResponse(gate);
  }

  const now = new Date();

  const [counsellorRows, slaBreachLeads, stageGroups, recentInteractionRows] =
    await Promise.all([
      prisma.user.findMany({
        where: {
          role: UserRole.COUNSELLOR,
          isActive: true,
        },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          email: true,
          specialization: true,
          maxActiveLeads: true,
          assignedLeads: {
            select: {
              stage: true,
              firstContactedAt: true,
              slaDueAt: true,
              consentStatus: true,
            },
          },
        },
      }),
      prisma.lead.findMany({
        where: {
          stage: PipelineStage.NEW_LEAD,
          firstContactedAt: null,
          slaDueAt: { lt: now },
          consentStatus: ConsentStatus.GRANTED,
        },
        orderBy: { slaDueAt: "asc" },
        include: {
          assignedTo: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      }),
      prisma.lead.groupBy({
        by: ["stage"],
        _count: { _all: true },
      }),
      prisma.interaction.findMany({
        orderBy: { createdAt: "desc" },
        take: 20,
        include: {
          lead: {
            select: {
              id: true,
              fullName: true,
              phoneMasked: true,
              programInterest: true,
              assignedTo: {
                select: {
                  name: true,
                },
              },
            },
          },
          actor: {
            select: {
              id: true,
              name: true,
              role: true,
            },
          },
        },
      }),
    ]);

  const counsellors = counsellorRows.map((c) => {
    let activeLeadCount = 0;
    let enrolledCount = 0;
    let slaBreachedCount = 0;

    for (const l of c.assignedLeads) {
      if (l.stage === PipelineStage.ENROLLED) {
        enrolledCount += 1;
      }
      if (
        l.stage !== PipelineStage.ENROLLED &&
        l.stage !== PipelineStage.LOST &&
        l.consentStatus === ConsentStatus.GRANTED
      ) {
        activeLeadCount += 1;
      }
      if (
        l.stage === PipelineStage.NEW_LEAD &&
        l.firstContactedAt === null &&
        l.slaDueAt < now &&
        l.consentStatus === ConsentStatus.GRANTED
      ) {
        slaBreachedCount += 1;
      }
    }

    const utilizationPct =
      c.maxActiveLeads > 0
        ? Math.min(100, Math.round((activeLeadCount / c.maxActiveLeads) * 100))
        : 0;

    return {
      id: c.id,
      name: c.name,
      email: c.email,
      specialization: c.specialization,
      maxActiveLeads: c.maxActiveLeads,
      activeLeadCount,
      enrolledCount,
      slaBreachedCount,
      utilizationPct,
    };
  });

  const slaBreaches = slaBreachLeads.map((lead) => ({
    ...serializeLeadSafe(lead),
    assignedToName: lead.assignedTo?.name ?? "Unassigned",
    minutesOverdue: Math.max(
      1,
      Math.floor((now.getTime() - lead.slaDueAt.getTime()) / 60_000)
    ),
  }));

  const funnel: Record<PipelineStage, number> = {
    NEW_LEAD: 0,
    ATTEMPTED: 0,
    CONNECTED: 0,
    COUNSELLING: 0,
    APPLICATION_STARTED: 0,
    ENROLLED: 0,
    LOST: 0,
  };
  for (const row of stageGroups) {
    if (ALL_STAGES.includes(row.stage)) {
      funnel[row.stage] = row._count._all;
    }
  }

  const recentInteractions = recentInteractionRows.map((row) => ({
    id: row.id,
    leadId: row.leadId,
    studentName: row.lead.fullName,
    studentPhoneMasked: row.lead.phoneMasked,
    programInterest: row.lead.programInterest,
    counsellorName:
      row.actor?.name ?? row.lead.assignedTo?.name ?? "Unassigned",
    channel: row.channel,
    direction: row.direction,
    bodyRedacted: row.bodyRedacted,
    piiRedactedCount: row.piiRedactedCount,
    createdAt: row.createdAt,
  }));

  return NextResponse.json({
    counsellors,
    slaBreaches,
    funnel,
    recentInteractions,
    slaMinutes: gate.orgSetting.slaMinutes,
  });
}
