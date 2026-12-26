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

  const [leads, total] = await Promise.all([
    prisma.lead.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: [{ slaDueAt: "asc" }, { createdAt: "desc" }],
      include: {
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
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            createdAt: true,
            channel: true,
          },
        },
      },
    }),
    prisma.lead.count({ where }),
  ]);

  const safeLeads = leads.map((lead) => ({
    ...serializeLeadSafe(lead),
    assignedTo: lead.assignedTo,
    interactionCount: lead._count.interactions,
    lastInteractionAt: lead.interactions[0]?.createdAt ?? null,
    lastInteractionChannel: lead.interactions[0]?.channel ?? null,
  }));

  return NextResponse.json({
    leads: safeLeads,
    total,
    page,
    limit,
  });
}
