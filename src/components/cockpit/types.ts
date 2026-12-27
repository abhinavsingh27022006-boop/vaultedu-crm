export type UserRole = "COUNSELLOR" | "TEAM_LEAD" | "MANAGER";

export type ChannelType =
  | "CALL"
  | "WHATSAPP"
  | "SMS"
  | "EMAIL"
  | "WEB_CHAT"
  | "VIDEO"
  | "WALK_IN";

export type PipelineStage =
  | "NEW_LEAD"
  | "ATTEMPTED"
  | "CONNECTED"
  | "COUNSELLING"
  | "APPLICATION_STARTED"
  | "ENROLLED"
  | "LOST";

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  specialization: string;
}

export interface PerimeterInfo {
  ipAllowed: boolean;
  deviceStatus: string;
  deviceId: string | null;
  deviceName: string | null;
  detectedIp: string;
  isSimulatedHomeIp: boolean;
  enforceIpLock?: boolean;
  enforceDeviceLock?: boolean;
}

export interface SafeLeadRow {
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
  slaDueAt: string;
  firstContactedAt: string | null;
  nextFollowupAt: string | null;
  consentStatus: "GRANTED" | "WITHDRAWN" | "ERASED";
  consentTimestamp: string;
  consentNoticeVersion: string;
  erasedAt: string | null;
  hasStudentAccount?: boolean;
  allowLiveEmail?: boolean;
  lastOnlineAt?: string | null;
  lastActivity?: string | null;
  isOnlineNow?: boolean;
  createdAt: string;
  updatedAt: string;
  interactionCount?: number;
  lastInteractionAt?: string | null;
  lastInteractionChannel?: ChannelType | null;
  assignedTo?: {
    id: string;
    name: string;
    email: string;
    role: string;
  } | null;
}

export interface InteractionItem {
  id: string;
  leadId: string;
  channel: ChannelType;
  direction: "INBOUND" | "OUTBOUND" | "SYSTEM";
  bodyRedacted: string;
  piiRedactedCount: number;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
  actor?: {
    id?: string;
    name: string;
    role: string;
  } | null;
}

export interface BlockedState {
  code: "BLOCKED_IP" | "BLOCKED_DEVICE" | "ACCOUNT_SUSPENDED";
  detectedIp: string;
  deviceStatus?: string;
  isSimulatedHomeIp?: boolean;
  message?: string;
}

export const STAGE_BADGE_MAP: Record<PipelineStage, string> = {
  NEW_LEAD: "bg-sky-100 text-sky-800 border-sky-200",
  ATTEMPTED: "bg-slate-100 text-slate-700 border-slate-200",
  CONNECTED: "bg-indigo-100 text-indigo-800 border-indigo-200",
  COUNSELLING: "bg-violet-100 text-violet-800 border-violet-200",
  APPLICATION_STARTED: "bg-amber-100 text-amber-800 border-amber-200",
  ENROLLED: "bg-emerald-100 text-emerald-800 border-emerald-200",
  LOST: "bg-rose-100 text-rose-800 border-rose-200",
};

export const ALL_PIPELINE_STAGES: PipelineStage[] = [
  "NEW_LEAD",
  "ATTEMPTED",
  "CONNECTED",
  "COUNSELLING",
  "APPLICATION_STARTED",
  "ENROLLED",
  "LOST",
];

export const ALL_CHANNELS: ChannelType[] = [
  "CALL",
  "WHATSAPP",
  "SMS",
  "EMAIL",
  "WEB_CHAT",
  "VIDEO",
  "WALK_IN",
];

export interface AiAssistResponse {
  brief: {
    targetProgram: string;
    keyBlocker: string;
    recommendedNextStep: string;
  };
  draftEn: string;
  draftHinglish: string;
  prioritySignal: string;
  minorSafeguardActive: boolean;
  source: "gemini-live" | "postgres-cache" | "deterministic-fallback";
  model: string;
  piiStrippedProof: {
    rawNameRemoved: boolean;
    rawContactRemoved: boolean;
    payloadPreview: string;
  };
}

export interface InsertedDraftPayload {
  nonce: number;
  text: string;
}

export interface LastAuditEntry {
  sequenceNumber: number;
  recordHash: string;
  action: string;
  createdAt: string;
}

export type MeetingChannel = "VIDEO" | "CALL" | "WALK_IN";

export type MeetingStatus = "SCHEDULED" | "COMPLETED" | "CANCELLED";

export interface ScheduledMeetingItem {
  id: string;
  leadId: string;
  counsellorId: string;
  title: string;
  channel: MeetingChannel;
  scheduledAt: string;
  durationMins: number;
  joinUrl: string | null;
  location: string | null;
  notesRedacted: string | null;
  status: MeetingStatus;
  reminderSentAt: string | null;
  createdAt: string;
  updatedAt: string;
  lead: {
    id: string;
    fullName: string;
    phoneMasked: string;
    emailMasked: string | null;
    programInterest: string;
    isOnlineNow: boolean;
    isMinor?: boolean;
    guardianConsentVerified?: boolean;
  };
  counsellor: {
    id: string;
    name: string;
    role: string;
  };
}

export interface WidgetUpcomingMeeting {
  id: string;
  title: string;
  channel: MeetingChannel;
  scheduledAt: string;
  durationMins: number;
  joinUrl: string | null;
  location: string | null;
  status: MeetingStatus;
  counsellor?: {
    name: string;
  } | null;
}

export interface MeetingDispatchNotifications {
  webChatSent: boolean;
  emailDeliveryMode: string;
  whatsappReceiptLogged: boolean;
}
