import { NextResponse } from "next/server";
import { z } from "zod";
import { AuditAction } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/audit";
import { enforcePerimeter, perimeterErrorResponse } from "@/lib/perimeter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const reportViolationSchema = z.object({
  violationType: z.enum([
    "COPY_ATTEMPT",
    "CUT_ATTEMPT",
    "PRINT_ATTEMPT",
    "CONTEXT_MENU",
  ]),
  leadId: z.string().min(1).optional(),
});

const EXFIL_WINDOW_MINUTES = 10;
const EXFIL_ANOMALY_THRESHOLD = 3;

export async function POST(req: Request) {
  const gate = await enforcePerimeter(req);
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

  const parsed = reportViolationSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: "Valid violationType is required.",
      },
      { status: 400 }
    );
  }

  const { violationType, leadId } = parsed.data;
  const now = new Date();
  const windowStart = new Date(
    now.getTime() - EXFIL_WINDOW_MINUTES * 60 * 1000
  );

  const recentCount = await prisma.auditLog.count({
    where: {
      actorId: gate.user.id,
      action: AuditAction.BLOCKED_COPY_PRINT,
      createdAt: { gte: windowStart, lte: now },
    },
  });

  const anomalyTriggered = recentCount + 1 >= EXFIL_ANOMALY_THRESHOLD;

  const entry = await writeAuditLog({
    action: AuditAction.BLOCKED_COPY_PRINT,
    actorId: gate.user.id,
    actorEmail: gate.user.email,
    leadId: leadId ?? null,
    ipAddress: gate.clientIp,
    deviceId: gate.device?.id ?? null,
    details: `Blocked ${violationType} on protected student workspace`,
    anomalyFlag: anomalyTriggered,
    anomalyReason: anomalyTriggered
      ? "Repeated analog/clipboard exfiltration attempts (>=3 in 10 mins)"
      : null,
    createdAt: now,
  });

  return NextResponse.json({
    logged: true,
    sequenceNumber: entry.sequenceNumber,
    recordHash: entry.recordHash,
    anomalyTriggered: entry.anomalyFlag,
  });
}
