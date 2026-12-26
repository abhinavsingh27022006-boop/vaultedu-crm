import {
  type ChannelType,
  ConsentStatus,
  type Lead,
  PipelineStage,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  encryptPII,
  hashPhoneLookup,
  maskEmail,
  maskPhone,
} from "@/lib/crypto";
import { allocateCounsellor } from "@/lib/allocation";

export interface CaptureLeadInput {
  fullName: string;
  age: number;
  phone: string;
  email?: string | null;
  programInterest: string;
  campusOrTrack?: string | null;
  sourceChannel: ChannelType;
  guardianName?: string | null;
  guardianConsentVerified?: boolean;
}

export interface CaptureLeadResult {
  lead: Lead;
  isExistingLead: boolean;
  assignedCounsellorName: string;
}

/**
 * Deduplicates by `phoneLookupHash` (HMAC-SHA256) or creates an encrypted Lead
 * allocated via weighted round-robin specialist matching.
 */
export async function captureOrDeduplicateLead(
  input: CaptureLeadInput
): Promise<CaptureLeadResult> {
  const phoneLookupHash = hashPhoneLookup(input.phone);

  const existing = await prisma.lead.findFirst({
    where: {
      phoneLookupHash,
      consentStatus: { not: ConsentStatus.ERASED },
    },
    include: {
      assignedTo: {
        select: { id: true, name: true },
      },
    },
  });

  if (existing) {
    let assignedCounsellorName = existing.assignedTo?.name ?? "";
    const updateData: {
      assignedToId?: string;
      slaDueAt?: Date;
      guardianConsentVerified?: boolean;
      guardianName?: string;
    } = {};

    if (!existing.assignedToId) {
      const allocation = await allocateCounsellor(existing.programInterest);
      updateData.assignedToId = allocation.counsellorId;
      updateData.slaDueAt = allocation.slaDueAt;
      assignedCounsellorName = allocation.counsellorName;
    }

    if (existing.isMinor && input.guardianConsentVerified) {
      updateData.guardianConsentVerified = true;
      if (input.guardianName?.trim()) {
        updateData.guardianName = input.guardianName.trim();
      }
    }

    const updatedLead =
      Object.keys(updateData).length > 0
        ? await prisma.lead.update({
            where: { id: existing.id },
            data: updateData,
          })
        : existing;

    return {
      lead: updatedLead,
      isExistingLead: true,
      assignedCounsellorName: assignedCounsellorName || "Admissions Desk",
    };
  }

  const allocation = await allocateCounsellor(input.programInterest);
  const isMinor = input.age < 18;
  const cleanEmail = input.email?.trim() ? input.email.trim() : null;

  const lead = await prisma.lead.create({
    data: {
      fullName: input.fullName.trim(),
      age: input.age,
      isMinor,
      guardianConsentVerified: isMinor
        ? Boolean(input.guardianConsentVerified)
        : false,
      guardianName: input.guardianName?.trim() || null,
      phoneEncrypted: encryptPII(input.phone.trim()),
      phoneMasked: maskPhone(input.phone),
      phoneLookupHash,
      emailEncrypted: cleanEmail ? encryptPII(cleanEmail) : null,
      emailMasked: cleanEmail ? maskEmail(cleanEmail) : null,
      programInterest: input.programInterest.trim(),
      campusOrTrack: input.campusOrTrack?.trim() || "Main Admissions Hub",
      sourceChannel: input.sourceChannel,
      stage: PipelineStage.NEW_LEAD,
      assignedToId: allocation.counsellorId,
      slaDueAt: allocation.slaDueAt,
      consentStatus: ConsentStatus.GRANTED,
      consentNoticeVersion: "DPDP-2027-v1.0",
    },
  });

  return {
    lead,
    isExistingLead: false,
    assignedCounsellorName: allocation.counsellorName,
  };
}
