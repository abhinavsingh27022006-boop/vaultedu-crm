import { ConsentStatus, PipelineStage, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";

function normalizeSpecToken(value: string): string {
  return value.toLowerCase().replace(/[\s.\-_]+/g, "");
}

/**
 * Allocates a lead to the best available active counsellor using:
 * 1. Case-insensitive normalized specialization matching
 * 2. Capacity guard (`activeLeads < maxActiveLeads`)
 * 3. Least-loaded active-lead count (deterministic alphabetical ID tie-break)
 * 4. SLA due timestamp computed from `OrgSetting.slaMinutes`
 */
export async function allocateCounsellor(
  programInterest: string,
  excludeCounsellorId?: string
): Promise<{
  counsellorId: string;
  counsellorName: string;
  slaDueAt: Date;
}> {
  const [orgSetting, counsellors] = await Promise.all([
    prisma.orgSetting.findUnique({
      where: { id: "default" },
      select: { slaMinutes: true },
    }),
    prisma.user.findMany({
      where: {
        role: UserRole.COUNSELLOR,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        specialization: true,
        maxActiveLeads: true,
        _count: {
          select: {
            assignedLeads: {
              where: {
                stage: {
                  notIn: [PipelineStage.ENROLLED, PipelineStage.LOST],
                },
                consentStatus: ConsentStatus.GRANTED,
              },
            },
          },
        },
      },
    }),
  ]);

  if (counsellors.length === 0) {
    throw new Error("No active counsellors available for lead allocation.");
  }

  const slaMinutes = orgSetting?.slaMinutes ?? 15;
  const slaDueAt = new Date(Date.now() + slaMinutes * 60_000);
  const normalizedInterest = normalizeSpecToken(programInterest);

  const candidatePool = excludeCounsellorId
    ? counsellors.filter((c) => c.id !== excludeCounsellorId)
    : counsellors;

  if (candidatePool.length === 0) {
    throw new Error("No active counsellors available for lead allocation.");
  }

  const specialists = candidatePool.filter((c) => {
    const tokens = c.specialization
      .split(",")
      .map((part) => normalizeSpecToken(part))
      .filter(
        (token) => token.length > 0 && token !== "all" && token !== "general"
      );
    return tokens.some(
      (spec) =>
        normalizedInterest.includes(spec) || spec.includes(normalizedInterest)
    );
  });

  const specialistsUnderCap = specialists.filter(
    (c) => c._count.assignedLeads < c.maxActiveLeads
  );
  const allUnderCap = candidatePool.filter(
    (c) => c._count.assignedLeads < c.maxActiveLeads
  );

  const pool =
    specialistsUnderCap.length > 0
      ? specialistsUnderCap
      : allUnderCap.length > 0
        ? allUnderCap
        : candidatePool;

  const sorted = [...pool].sort((a, b) => {
    const loadDiff = a._count.assignedLeads - b._count.assignedLeads;
    if (loadDiff !== 0) {
      return loadDiff;
    }
    return a.id.localeCompare(b.id);
  });

  const chosen = sorted[0];
  return {
    counsellorId: chosen.id,
    counsellorName: chosen.name,
    slaDueAt,
  };
}
