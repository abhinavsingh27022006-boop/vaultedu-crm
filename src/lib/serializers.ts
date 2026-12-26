import type {
  ChannelType,
  ConsentStatus,
  Lead,
  PipelineStage,
  User,
  UserRole,
} from "@prisma/client";

export interface SafeLeadDTO {
  id: string;
  fullName: string;
  age: number;
  isMinor: boolean;
  guardianConsentVerified: boolean;
  guardianName: string | null;
  phoneMasked: string;
  emailMasked: string | null;
  programInterest: string;
  campusOrTrack: string;
  sourceChannel: ChannelType;
  stage: PipelineStage;
  assignedToId: string | null;
  slaDueAt: Date;
  firstContactedAt: Date | null;
  nextFollowupAt: Date | null;
  consentStatus: ConsentStatus;
  consentTimestamp: Date;
  consentNoticeVersion: string;
  erasedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SafeUserDTO {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  specialization: string;
  maxActiveLeads: number;
  isActive: boolean;
  createdAt: Date;
}

/**
 * Explicit allowlist serializer for Lead records.
 * NEVER exposes `phoneEncrypted`, `emailEncrypted`, or `phoneLookupHash`.
 */
export function serializeLeadSafe(lead: Lead): SafeLeadDTO {
  return {
    id: lead.id,
    fullName: lead.fullName,
    age: lead.age,
    isMinor: lead.isMinor,
    guardianConsentVerified: lead.guardianConsentVerified,
    guardianName: lead.guardianName,
    phoneMasked: lead.phoneMasked,
    emailMasked: lead.emailMasked,
    programInterest: lead.programInterest,
    campusOrTrack: lead.campusOrTrack,
    sourceChannel: lead.sourceChannel,
    stage: lead.stage,
    assignedToId: lead.assignedToId,
    slaDueAt: lead.slaDueAt,
    firstContactedAt: lead.firstContactedAt,
    nextFollowupAt: lead.nextFollowupAt,
    consentStatus: lead.consentStatus,
    consentTimestamp: lead.consentTimestamp,
    consentNoticeVersion: lead.consentNoticeVersion,
    erasedAt: lead.erasedAt,
    createdAt: lead.createdAt,
    updatedAt: lead.updatedAt,
  };
}

/**
 * Explicit allowlist serializer for User records.
 * NEVER exposes `passwordHash`.
 */
export function serializeUserSafe(user: User): SafeUserDTO {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    specialization: user.specialization,
    maxActiveLeads: user.maxActiveLeads,
    isActive: user.isActive,
    createdAt: user.createdAt,
  };
}
