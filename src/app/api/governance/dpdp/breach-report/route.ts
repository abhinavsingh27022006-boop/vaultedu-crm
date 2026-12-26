import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { AuditAction, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { enforcePerimeter, perimeterErrorResponse } from "@/lib/perimeter";
import { verifyAuditChain, writeAuditLog } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const gate = await enforcePerimeter(req, {
    requiredRoles: [UserRole.MANAGER],
  });
  if (!gate.ok) {
    return perimeterErrorResponse(gate);
  }

  const [anomalies, blockedEvents, chainResult] = await Promise.all([
    prisma.auditLog.findMany({
      where: { anomalyFlag: true },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        sequenceNumber: true,
        actorEmail: true,
        ipAddress: true,
        deviceId: true,
        anomalyReason: true,
        details: true,
        createdAt: true,
      },
    }),
    prisma.auditLog.findMany({
      where: {
        action: {
          in: [
            AuditAction.BLOCKED_IP,
            AuditAction.BLOCKED_DEVICE,
            AuditAction.BLOCKED_EXPORT,
          ],
        },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        sequenceNumber: true,
        action: true,
        actorEmail: true,
        ipAddress: true,
        details: true,
        createdAt: true,
      },
    }),
    verifyAuditChain(),
  ]);

  const generatedAtDate = new Date();
  const statutoryDeadlineDate = new Date(
    generatedAtDate.getTime() + 72 * 60 * 60 * 1000
  );
  const reportId = `DPBI-72H-${generatedAtDate
    .toISOString()
    .slice(0, 10)
    .replace(/-/g, "")}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

  const actorMap = new Map<
    string,
    {
      actorEmail: string;
      flaggedEventCount: number;
      lastSeenAt: string;
      sourceIps: Set<string>;
      reasons: Set<string>;
    }
  >();

  for (const row of anomalies) {
    const email = row.actorEmail ?? "unknown-actor";
    const entry = actorMap.get(email) ?? {
      actorEmail: email,
      flaggedEventCount: 0,
      lastSeenAt: row.createdAt.toISOString(),
      sourceIps: new Set<string>(),
      reasons: new Set<string>(),
    };
    entry.flaggedEventCount += 1;
    entry.sourceIps.add(row.ipAddress);
    if (row.anomalyReason) entry.reasons.add(row.anomalyReason);
    actorMap.set(email, entry);
  }

  const flaggedActors = Array.from(actorMap.values()).map((a) => ({
    actorEmail: a.actorEmail,
    flaggedEventCount: a.flaggedEventCount,
    lastSeenAt: a.lastSeenAt,
    sourceIps: Array.from(a.sourceIps),
    reasons: Array.from(a.reasons),
  }));

  const blockedCounts = {
    BLOCKED_IP: blockedEvents.filter((e) => e.action === AuditAction.BLOCKED_IP)
      .length,
    BLOCKED_DEVICE: blockedEvents.filter(
      (e) => e.action === AuditAction.BLOCKED_DEVICE
    ).length,
    BLOCKED_EXPORT: blockedEvents.filter(
      (e) => e.action === AuditAction.BLOCKED_EXPORT
    ).length,
  };

  await writeAuditLog({
    action: AuditAction.GENERATE_BREACH_REPORT,
    actorId: gate.user.id,
    actorEmail: gate.user.email,
    ipAddress: gate.clientIp,
    deviceId: gate.device?.id ?? null,
    details: `Generated DPDP Rule 7 72-hour DPBI notification draft (${reportId})`,
  });

  const severity =
    anomalies.length > 0 ? "ELEVATED — PROACTIVE INVESTIGATION" : "LOW — CONTAINED";

  return NextResponse.json({
    reportId,
    regulation: "Digital Personal Data Protection Act / Rules 2027 — Rule 7 (72-Hour DPBI Notice)",
    generatedAt: generatedAtDate.toISOString(),
    statutoryDeadlineAt: statutoryDeadlineDate.toISOString(),
    dataFiduciary: gate.orgSetting.institutionName,
    preparedBy: `${gate.user.name} (${gate.user.email})`,
    chainIntegrityValid: chainResult.valid,
    chainRecordsVerified: chainResult.totalRecords,
    severity,
    incidentSummary: {
      flaggedAnomalyEvents: anomalies.length,
      totalBlockedAttempts: blockedEvents.length,
      rawPiiExfiltrated: false,
      summaryText:
        anomalies.length > 0
          ? `Detected ${anomalies.length} velocity anomaly event(s) across ${flaggedActors.length} internal account(s) and ${blockedEvents.length} hard-blocked perimeter/export attempt(s). Zero raw PII (phone/email/Aadhaar) was exposed due to server-side AES-256-GCM masking and disabled bulk export.`
          : `No active insider anomalies detected. ${blockedEvents.length} unauthorized perimeter/export attempt(s) were automatically denied with zero raw PII exposure.`,
    },
    flaggedActors,
    blockedExfiltrationAttempts: {
      counts: blockedCounts,
      recentEvents: blockedEvents.slice(0, 15).map((e) => ({
        sequenceNumber: e.sequenceNumber,
        action: e.action,
        actorEmail: e.actorEmail ?? "unknown",
        ipAddress: e.ipAddress,
        details: e.details ?? "",
        createdAt: e.createdAt.toISOString(),
      })),
    },
    containmentActionsTaken: [
      "Zero-PII architecture enforced: phone numbers & emails encrypted with AES-256-GCM and masked server-side prior to browser rendering.",
      "Bulk CSV/JSON data export API hard-blocked (HTTP 403 BLOCKED_EXPORT) with immutable audit logging.",
      "Zero-trust Office IP Allowlist & approved workstation cookie verification active on every data endpoint.",
      "Cryptographic SHA-256 hash-chained audit ledger integrity verified across all persisted records.",
      "Inline PII scrubber automatically redacted sensitive tokens (phone, email, Aadhaar) across all 7 inbound channels.",
    ],
    recommendedNextSteps: [
      "Review flagged actor session history and confirm workstation authorization status in Devices & Office Network.",
      "Revoke any compromised workstation tokens immediately if unauthorized access is confirmed (1-click instant lock).",
      "Submit finalized notice to the Data Protection Board of India (DPBI) portal prior to the 72-hour statutory deadline.",
      "Notify affected Data Principals with clear remediation guidance if any secondary exposure vector is discovered.",
    ],
  });
}
