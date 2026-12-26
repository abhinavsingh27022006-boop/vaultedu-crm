import { NextResponse } from "next/server";
import { z } from "zod";
import {
  AuditAction,
  ChannelType,
  ConsentStatus,
  InteractionDirection,
  PipelineStage,
  UserRole,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { enforcePerimeter, perimeterErrorResponse } from "@/lib/perimeter";
import {
  encryptPII,
  hashPhoneLookup,
  maskEmail,
  maskPhone,
} from "@/lib/crypto";
import { allocateCounsellor } from "@/lib/allocation";
import { scrubInlinePII } from "@/lib/pii-scrubber";
import { writeAuditLog } from "@/lib/audit";
import { type SafeLeadDTO, serializeLeadSafe } from "@/lib/serializers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_CSV_ROWS = 100;

const importCsvSchema = z.object({
  csvText: z.string().min(10).max(50000),
  sourcePortal: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .default("Shiksha / Meta Ads"),
});

/**
 * RFC-4180 style CSV parser handling CRLF/LF, trimmed headers,
 * quoted fields, and escaped double-quotes ("").
 */
function parseCsvRows(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"') {
        if (next === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      currentRow.push(currentField.trim());
      currentField = "";
    } else if (ch === "\r") {
      if (next === "\n") i += 1;
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = "";
    } else if (ch === "\n") {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = "";
    } else {
      currentField += ch;
    }
  }

  currentRow.push(currentField.trim());
  if (currentRow.some((cell) => cell.length > 0)) {
    rows.push(currentRow);
  }

  return rows;
}

function isTruthyConsent(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  return normalized === "true" || normalized === "yes" || normalized === "1";
}

export async function POST(req: Request) {
  const gate = await enforcePerimeter(req, {
    requiredRoles: [UserRole.TEAM_LEAD, UserRole.MANAGER],
  });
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

  const parsed = importCsvSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: "Provide valid csvText (10–50,000 chars) and sourcePortal.",
      },
      { status: 400 }
    );
  }

  const { csvText, sourcePortal } = parsed.data;
  const allRows = parseCsvRows(csvText);

  if (allRows.length < 2) {
    return NextResponse.json(
      {
        code: "EMPTY_CSV",
        message: "CSV must include a header row and at least 1 data row.",
      },
      { status: 400 }
    );
  }

  const headers = allRows[0].map((h) => h.trim().toLowerCase());
  const dataRows = allRows.slice(1);

  if (dataRows.length > MAX_CSV_ROWS) {
    return NextResponse.json(
      {
        code: "ROW_LIMIT_EXCEEDED",
        message: `Maximum ${MAX_CSV_ROWS} rows per CSV upload (received ${dataRows.length}).`,
      },
      { status: 400 }
    );
  }

  const idxOf = (col: string) => headers.indexOf(col.toLowerCase());
  const fullNameIdx = idxOf("fullName");
  const ageIdx = idxOf("age");
  const phoneIdx = idxOf("phone");
  const emailIdx = idxOf("email");
  const programIdx = idxOf("programInterest");
  const campusIdx = idxOf("campusOrTrack");
  const consentIdx = idxOf("consentGranted");

  const missingCols: string[] = [];
  if (fullNameIdx === -1) missingCols.push("fullName");
  if (ageIdx === -1) missingCols.push("age");
  if (phoneIdx === -1) missingCols.push("phone");
  if (programIdx === -1) missingCols.push("programInterest");
  if (consentIdx === -1) missingCols.push("consentGranted");

  if (missingCols.length > 0) {
    return NextResponse.json(
      {
        code: "MISSING_COLUMNS",
        message: `Missing required CSV column(s): ${missingCols.join(", ")}.`,
      },
      { status: 400 }
    );
  }

  let created = 0;
  let deduplicated = 0;
  let skippedNoConsent = 0;
  let skippedInvalid = 0;
  let minorsLocked = 0;
  const createdLeads: SafeLeadDTO[] = [];

  for (const row of dataRows) {
    const rawConsent = row[consentIdx] ?? "";
    if (!isTruthyConsent(rawConsent)) {
      skippedNoConsent += 1;
      continue;
    }

    const fullName = (row[fullNameIdx] ?? "").trim();
    const ageNum = Number.parseInt((row[ageIdx] ?? "").trim(), 10);
    const rawPhone = (row[phoneIdx] ?? "").trim();
    const digitsOnly = rawPhone.replace(/\D/g, "");
    const rawEmail = emailIdx !== -1 ? (row[emailIdx] ?? "").trim() : "";
    const programInterest = (row[programIdx] ?? "").trim();
    const campusOrTrack =
      campusIdx !== -1 && (row[campusIdx] ?? "").trim()
        ? (row[campusIdx] ?? "").trim()
        : `${sourcePortal} Hub`;

    if (
      digitsOnly.length < 10 ||
      fullName.length < 2 ||
      programInterest.length < 2 ||
      !Number.isFinite(ageNum) ||
      ageNum < 12 ||
      ageNum > 85
    ) {
      skippedInvalid += 1;
      continue;
    }

    const phoneLookupHash = hashPhoneLookup(rawPhone);
    const existing = await prisma.lead.findFirst({
      where: {
        phoneLookupHash,
        consentStatus: { not: ConsentStatus.ERASED },
      },
      select: { id: true, programInterest: true },
    });

    if (existing) {
      const scrubbedNote = scrubInlinePII(
        `Repeat inquiry received via encrypted CSV import from ${sourcePortal} for ${programInterest}. Deduplicated against existing record via HMAC-SHA256 phone lookup.`
      );
      await prisma.interaction.create({
        data: {
          leadId: existing.id,
          channel: ChannelType.EMAIL,
          direction: InteractionDirection.SYSTEM,
          bodyRedacted: scrubbedNote.redactedText,
          piiRedactedCount: scrubbedNote.redactionCount,
          metadata: {
            type: "CSV_REPEAT_INQUIRY",
            sourcePortal,
            programInterest,
            importBatch: true,
          },
          actorId: gate.user.id,
        },
      });
      deduplicated += 1;
      continue;
    }

    const validEmail = rawEmail && rawEmail.includes("@") ? rawEmail : null;
    const isMinor = ageNum < 18;
    const allocation = await allocateCounsellor(programInterest);

    const scrubbedInitial = scrubInlinePII(
      `Encrypted portal lead imported from ${sourcePortal} for ${programInterest} (${campusOrTrack}). Assigned to ${allocation.counsellorName}.${
        isMinor
          ? " DPDP Rule 10 Minor Safeguard auto-engaged (guardian consent required before remote outreach)."
          : ""
      }`
    );

    const newLead = await prisma.$transaction(async (tx) => {
      const leadRecord = await tx.lead.create({
        data: {
          fullName,
          age: ageNum,
          isMinor,
          guardianConsentVerified: false,
          guardianName: null,
          phoneEncrypted: encryptPII(rawPhone),
          phoneMasked: maskPhone(rawPhone),
          phoneLookupHash,
          emailEncrypted: validEmail ? encryptPII(validEmail) : null,
          emailMasked: validEmail ? maskEmail(validEmail) : null,
          programInterest,
          campusOrTrack,
          sourceChannel: ChannelType.EMAIL,
          stage: PipelineStage.NEW_LEAD,
          assignedToId: allocation.counsellorId,
          slaDueAt: allocation.slaDueAt,
          consentStatus: ConsentStatus.GRANTED,
          consentNoticeVersion: "DPDP-2027-v1.0",
        },
      });

      await tx.interaction.create({
        data: {
          leadId: leadRecord.id,
          channel: ChannelType.EMAIL,
          direction: InteractionDirection.SYSTEM,
          bodyRedacted: scrubbedInitial.redactedText,
          piiRedactedCount: scrubbedInitial.redactionCount,
          metadata: {
            type: "CSV_INITIAL_INQUIRY",
            sourcePortal,
            programInterest,
            isMinor,
            importBatch: true,
          },
          actorId: gate.user.id,
        },
      });

      return leadRecord;
    });

    created += 1;
    if (isMinor) {
      minorsLocked += 1;
    }
    createdLeads.push(serializeLeadSafe(newLead));
  }

  // Write ONE aggregate CSV_IMPORT audit entry (ZERO raw PII!)
  await writeAuditLog({
    action: AuditAction.CSV_IMPORT,
    actorId: gate.user.id,
    actorEmail: gate.user.email,
    ipAddress: gate.clientIp,
    deviceId: gate.device?.id ?? null,
    details: JSON.stringify({
      portal: sourcePortal,
      totalRows: dataRows.length,
      created,
      deduplicated,
      skippedNoConsent,
      skippedInvalid,
      minorsLocked,
    }),
  });

  return NextResponse.json({
    summary: {
      totalRows: dataRows.length,
      created,
      deduplicated,
      skippedNoConsent,
      skippedInvalid,
      minorsLocked,
      sourcePortal,
    },
    createdLeads,
  });
}
