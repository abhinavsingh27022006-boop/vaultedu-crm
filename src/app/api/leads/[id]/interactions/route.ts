import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { enforcePerimeter, perimeterErrorResponse } from "@/lib/perimeter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const gate = await enforcePerimeter(req);
  if (!gate.ok) {
    return perimeterErrorResponse(gate);
  }

  const { id } = await context.params;
  const lead = await prisma.lead.findUnique({
    where: { id },
    select: {
      id: true,
      assignedToId: true,
      stage: true,
      consentStatus: true,
      isMinor: true,
      guardianConsentVerified: true,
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
        message: "Your role does not have permission to view unassigned lead interactions.",
      },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(req.url);
  const afterRaw = searchParams.get("after");
  let afterDate: Date | undefined;
  if (afterRaw) {
    const parsedDate = new Date(afterRaw);
    if (!Number.isNaN(parsedDate.getTime())) {
      afterDate = parsedDate;
    }
  }

  // NOTE: Intentionally does NOT write VIEW_PROFILE audit logs so live polling never triggers velocity anomalies.
  const interactions = await prisma.interaction.findMany({
    where: {
      leadId: lead.id,
      ...(afterDate ? { createdAt: { gt: afterDate } } : {}),
    },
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

  return NextResponse.json({
    interactions,
    leadStage: lead.stage,
    consentStatus: lead.consentStatus,
    isMinor: lead.isMinor,
    guardianConsentVerified: lead.guardianConsentVerified,
  });
}
