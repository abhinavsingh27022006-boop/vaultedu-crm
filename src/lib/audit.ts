import { AuditAction, type AuditLog } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sha256 } from "@/lib/crypto";

export interface WriteAuditLogParams {
  actorId?: string | null;
  actorEmail?: string | null;
  leadId?: string | null;
  action: AuditAction;
  ipAddress: string;
  deviceId?: string | null;
  details?: string | null;
  anomalyFlag?: boolean;
  anomalyReason?: string | null;
  createdAt?: Date;
}

const GENESIS_PREV_HASH = "0".repeat(64);
const ANOMALY_VIEW_THRESHOLD = 15;
const ANOMALY_WINDOW_MINUTES = 5;

function computeAuditRecordHash(payload: {
  seq: number;
  prevHash: string;
  actorId: string | null;
  leadId: string | null;
  action: AuditAction;
  ipAddress: string;
  deviceId: string | null;
  createdAtIso: string;
}): string {
  return sha256(JSON.stringify(payload));
}

/**
 * Appends a tamper-evident, SHA-256 hash-chained record to `AuditLog`.
 * Automatically flags velocity anomalies when an actor triggers >= 15 `VIEW_PROFILE`
 * events within a 5-minute window.
 */
export async function writeAuditLog(
  params: WriteAuditLogParams
): Promise<AuditLog> {
  const createdAt = params.createdAt ?? new Date();
  const createdAtIso = createdAt.toISOString();

  return prisma.$transaction(async (tx) => {
    const latest = await tx.auditLog.findFirst({
      orderBy: { sequenceNumber: "desc" },
      select: { sequenceNumber: true, recordHash: true },
    });

    const nextSequence = (latest?.sequenceNumber ?? 0) + 1;
    const prevHash = latest?.recordHash ?? GENESIS_PREV_HASH;

    let anomalyFlag = params.anomalyFlag ?? false;
    let anomalyReason = params.anomalyReason ?? null;

    if (params.action === AuditAction.VIEW_PROFILE && params.actorId) {
      const windowStart = new Date(
        createdAt.getTime() - ANOMALY_WINDOW_MINUTES * 60 * 1000
      );
      const recentViews = await tx.auditLog.count({
        where: {
          actorId: params.actorId,
          action: AuditAction.VIEW_PROFILE,
          createdAt: { gte: windowStart, lte: createdAt },
        },
      });
      if (recentViews + 1 >= ANOMALY_VIEW_THRESHOLD) {
        anomalyFlag = true;
        anomalyReason =
          anomalyReason ??
          "Rapid profile harvesting detected (>15 views in 5 mins)";
      }
    }

    const recordHash = computeAuditRecordHash({
      seq: nextSequence,
      prevHash,
      actorId: params.actorId ?? null,
      leadId: params.leadId ?? null,
      action: params.action,
      ipAddress: params.ipAddress,
      deviceId: params.deviceId ?? null,
      createdAtIso,
    });

    return tx.auditLog.create({
      data: {
        sequenceNumber: nextSequence,
        actorId: params.actorId ?? null,
        actorEmail: params.actorEmail ?? null,
        leadId: params.leadId ?? null,
        action: params.action,
        ipAddress: params.ipAddress,
        deviceId: params.deviceId ?? null,
        details: params.details ?? null,
        anomalyFlag,
        anomalyReason,
        prevHash,
        recordHash,
        createdAt,
      },
    });
  });
}

/**
 * Verifies the entire `AuditLog` hash chain from sequence 1 to N.
 */
export async function verifyAuditChain(): Promise<{
  valid: boolean;
  totalRecords: number;
  brokenAtSequence?: number;
}> {
  const logs = await prisma.auditLog.findMany({
    orderBy: { sequenceNumber: "asc" },
  });

  let expectedPrevHash = GENESIS_PREV_HASH;

  for (let i = 0; i < logs.length; i += 1) {
    const log = logs[i];
    const expectedSeq = i + 1;

    if (log.sequenceNumber !== expectedSeq || log.prevHash !== expectedPrevHash) {
      return {
        valid: false,
        totalRecords: logs.length,
        brokenAtSequence: log.sequenceNumber,
      };
    }

    const recomputedHash = computeAuditRecordHash({
      seq: log.sequenceNumber,
      prevHash: log.prevHash,
      actorId: log.actorId ?? null,
      leadId: log.leadId ?? null,
      action: log.action,
      ipAddress: log.ipAddress,
      deviceId: log.deviceId ?? null,
      createdAtIso: log.createdAt.toISOString(),
    });

    if (recomputedHash !== log.recordHash) {
      return {
        valid: false,
        totalRecords: logs.length,
        brokenAtSequence: log.sequenceNumber,
      };
    }

    expectedPrevHash = log.recordHash;
  }

  return {
    valid: true,
    totalRecords: logs.length,
  };
}
