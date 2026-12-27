import { NextResponse } from "next/server";
import { AuditAction, PipelineStage, type Prisma, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/audit";
import { serializeLeadSafe } from "@/lib/serializers";
import { enforcePerimeter, perimeterErrorResponse } from "@/lib/perimeter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_PAGE_LIMIT = 25;
const DEFAULT_PAGE_LIMIT = 20;

export async function GET(req: Request) {
  const gate = await enforcePerimeter(req);
  if (!gate.ok) {
    return perimeterErrorResponse(gate);
  }

  const { searchParams } = new URL(req.url);
  const exportParam = searchParams.get("export");
  const formatParam = searchParams.get("format");
  const limitRaw = searchParams.get("limit");
  const parsedLimit = limitRaw !== null ? Number(limitRaw) : DEFAULT_PAGE_LIMIT;

  if (
    exportParam === "true" ||
    formatParam?.toLowerCase() === "csv" ||
    (limitRaw !== null && (!Number.isFinite(parsedLimit) || parsedLimit > MAX_PAGE_LIMIT))
  ) {
    await writeAuditLog({
      action: AuditAction.BLOCKED_EXPORT,
      actorId: gate.user.id,
      actorEmail: gate.user.email,
      ipAddress: gate.clientIp,
      deviceId: gate.device?.id ?? null,
      details: `Blocked export/scraping attempt on /api/leads (export=${exportParam}, format=${formatParam}, limit=${limitRaw})`,
    });

    return NextResponse.json(
      {
        code: "BLOCKED_EXPORT",
        message:
          "Bulk export and pagination >25 rows are permanently blocked under VaultEdu Zero-Trust Policy.",
      },
      { status: 403 }
    );
  }

  const limit = Math.min(
    MAX_PAGE_LIMIT,
    Math.max(1, Math.floor(parsedLimit || DEFAULT_PAGE_LIMIT))
  );
  const pageRaw = Number(searchParams.get("page") ?? "1");
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;

  const where: Prisma.LeadWhereInput = {};

  if (gate.user.role === UserRole.COUNSELLOR) {
    where.assignedToId = gate.user.id;
  } else {
    const assignedToId = searchParams.get("assignedToId")?.trim();
    if (assignedToId) {
      where.assignedToId = assignedToId;
    }
  }

  const stageParam = searchParams.get("stage")?.trim();
  if (
    stageParam &&
    Object.values(PipelineStage).includes(stageParam as PipelineStage)
  ) {
    where.stage = stageParam as PipelineStage;
  }

  const search = searchParams.get("search")?.trim();
  if (search) {
    where.OR = [
      { fullName: { contains: search, mode: "insensitive" } },
      { programInterest: { contains: search, mode: "insensitive" } },
    ];
  }

  const nowMs = Date.now();
  const onlineCutoff = new Date(nowMs - 35_000);
  const onlineWhere: Prisma.LeadWhereInput = {
    AND: [where, { lastOnlineAt: { gte: onlineCutoff } }],
  };
  const offlineWhere: Prisma.LeadWhereInput = {
    AND: [
      where,
      {
        OR: [{ lastOnlineAt: null }, { lastOnlineAt: { lt: onlineCutoff } }],
      },
    ],
  };

  const leadInclude = {
    assignedTo: {
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
      },
    },
    _count: {
      select: { interactions: true },
    },
    interactions: {
      orderBy: { createdAt: "desc" as const },
      take: 1,
      select: {
        createdAt: true,
        channel: true,
      },
    },
  };

  const offset = (page - 1) * limit;
  // Run sequentially to avoid P2024 pool exhaustion under serverless connection_limit=1.
  const total = await prisma.lead.count({ where });
  const onlineCount = await prisma.lead.count({ where: onlineWhere });

  const onlineSkip = Math.min(offset, onlineCount);
  const onlineTake = Math.max(0, Math.min(limit, onlineCount - onlineSkip));
  const offlineSkip = Math.max(0, offset - onlineCount);
  const offlineTake = Math.max(0, limit - onlineTake);

  const onlineLeads =
    onlineTake > 0
      ? await prisma.lead.findMany({
          where: onlineWhere,
          skip: onlineSkip,
          take: onlineTake,
          orderBy: [{ lastOnlineAt: "desc" }, { updatedAt: "desc" }],
          include: leadInclude,
        })
      : [];
  const offlineLeads =
    offlineTake > 0
      ? await prisma.lead.findMany({
          where: offlineWhere,
          skip: offlineSkip,
          take: offlineTake,
          orderBy: [{ slaDueAt: "asc" }, { updatedAt: "desc" }],
          include: leadInclude,
        })
      : [];

  const leads = [...onlineLeads, ...offlineLeads];

  const safeLeads = leads
    .map((lead) => ({
      ...serializeLeadSafe(lead),
      assignedTo: lead.assignedTo,
      interactionCount: lead._count.interactions,
      lastInteractionAt: lead.interactions[0]?.createdAt ?? null,
      lastInteractionChannel: lead.interactions[0]?.channel ?? null,
    }))
    .sort((a, b) => {
      // 1. Warm Online Leads ALWAYS first (lastOnlineAt desc)
      if (a.isOnlineNow !== b.isOnlineNow) {
        return a.isOnlineNow ? -1 : 1;
      }
      if (a.isOnlineNow && b.isOnlineNow) {
        const aOnline = a.lastOnlineAt ? new Date(a.lastOnlineAt).getTime() : 0;
        const bOnline = b.lastOnlineAt ? new Date(b.lastOnlineAt).getTime() : 0;
        if (bOnline !== aOnline) return bOnline - aOnline;
      }
      // 2. SLA-breached leads next
      const aBreached =
        a.stage === PipelineStage.NEW_LEAD &&
        !a.firstContactedAt &&
        new Date(a.slaDueAt).getTime() < nowMs;
      const bBreached =
        b.stage === PipelineStage.NEW_LEAD &&
        !b.firstContactedAt &&
        new Date(b.slaDueAt).getTime() < nowMs;
      if (aBreached !== bBreached) {
        return aBreached ? -1 : 1;
      }
      // 3. updatedAt desc
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

  return NextResponse.json({
    leads: safeLeads,
    total,
    page,
    limit,
  });
}
