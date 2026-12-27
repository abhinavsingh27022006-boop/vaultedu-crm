import crypto from "node:crypto";
import {
  AuditAction,
  ChannelType,
  ConsentStatus,
  type Interaction,
  InteractionDirection,
  PipelineStage,
  type Prisma,
  UserRole,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { decryptPII } from "@/lib/crypto";
import { scrubInlinePII } from "@/lib/pii-scrubber";
import { writeAuditLog } from "@/lib/audit";
import { type SafeLeadDTO, serializeLeadSafe } from "@/lib/serializers";
import {
  buildBrandedEmailHtml,
  type EmailDeliveryMode,
  escapeHtml,
  sendRealEmailIfPermitted,
} from "@/lib/mailer";

export interface ChannelAdapterInfo {
  provider: string;
  costModel: string;
}

export const CHANNEL_ADAPTER_REGISTRY: Record<ChannelType, ChannelAdapterInfo> =
  {
    [ChannelType.CALL]: {
      provider: "VaultEdu-Direct-SIP-India",
      costModel: "₹0.38/min SIP Trunk",
    },
    [ChannelType.WHATSAPP]: {
      provider: "Meta-WhatsApp-Cloud-Direct",
      costModel: "₹0.115 Utility / ₹0 BSP",
    },
    [ChannelType.SMS]: {
      provider: "TRAI-DLT-Direct-Gateway",
      costModel: "₹0.17/segment",
    },
    [ChannelType.EMAIL]: {
      provider: "AWS-SES-Mumbai",
      costModel: "₹0.009/email",
    },
    [ChannelType.WEB_CHAT]: {
      provider: "VaultEdu-Native-WebChat",
      costModel: "₹0 Native",
    },
    [ChannelType.VIDEO]: {
      provider: "VaultEdu-WebRTC-Jitsi",
      costModel: "₹0 Ephemeral Room",
    },
    [ChannelType.WALK_IN]: {
      provider: "Campus-Reception-Kiosk",
      costModel: "₹0 On-Prem",
    },
  };

export type GatewayErrorResult = {
  ok: false;
  status: 403 | 404 | 422;
  code:
    | "NOT_FOUND"
    | "FORBIDDEN_ROLE"
    | "CONSENT_BLOCKED"
    | "MINOR_GUARDIAN_CONSENT_REQUIRED"
    | "MISSING_TARGET_CONTACT";
  message: string;
};

export type SendOutboundResult =
  | {
      ok: true;
      interaction: Interaction;
      lead: SafeLeadDTO;
      gatewayReceipt: {
        gatewayMessageId: string;
        provider: string;
        channel: ChannelType;
        deliveryStatus: "DELIVERED";
        maskedTarget: string;
        piiRedactedCount: number;
        webChatInviteSent: boolean;
        emailDeliveryMode?: EmailDeliveryMode;
      };
    }
  | GatewayErrorResult;

export type IngestInboundResult =
  | {
      ok: true;
      interaction: Interaction;
      piiRedactedCount: number;
    }
  | GatewayErrorResult;

function generateGatewayMessageId(channel: ChannelType): string {
  return `gw_${channel.toLowerCase()}_${crypto.randomBytes(6).toString("hex")}`;
}

/**
 * Single Unified Outbound Communication Gateway for all 7 channels.
 * Enforces RBAC, DPDP Consent Lock, Rule 10 Minor Safeguard, server-only PII decryption,
 * inline PII scrubbing, stage/SLA progression, and SHA-256 audit logging.
 */
export async function sendOutboundViaGateway(params: {
  leadId: string;
  actor: { id: string; email: string; role: UserRole; name?: string };
  clientIp: string;
  deviceId?: string | null;
  channel: ChannelType;
  body: string;
  metadata?: Record<string, unknown>;
}): Promise<SendOutboundResult> {
  const lead = await prisma.lead.findUnique({
    where: { id: params.leadId },
    include: {
      assignedTo: {
        select: { name: true },
      },
    },
  });

  if (!lead) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      message: "Lead not found.",
    };
  }

  if (
    params.actor.role === UserRole.COUNSELLOR &&
    lead.assignedToId !== params.actor.id
  ) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN_ROLE",
      message: "Your role does not have permission to contact unassigned leads.",
    };
  }

  if (lead.consentStatus !== ConsentStatus.GRANTED) {
    return {
      ok: false,
      status: 403,
      code: "CONSENT_BLOCKED",
      message:
        "Outbound blocked: Student has withdrawn DPDP consent or record has been erased.",
    };
  }

  if (
    lead.isMinor === true &&
    lead.guardianConsentVerified === false &&
    params.channel !== ChannelType.WALK_IN
  ) {
    return {
      ok: false,
      status: 403,
      code: "MINOR_GUARDIAN_CONSENT_REQUIRED",
      message:
        "DPDP Rule 10 Safeguard: Verifiable guardian consent is required before contacting a minor (<18) remotely.",
    };
  }

  // Zero-PII server-side contact resolution (decrypted strictly in memory, never logged/returned)
  if (params.channel === ChannelType.EMAIL) {
    if (!lead.emailEncrypted) {
      return {
        ok: false,
        status: 422,
        code: "MISSING_TARGET_CONTACT",
        message: "Lead does not have an encrypted email address on file.",
      };
    }
    const resolvedEmail = decryptPII(lead.emailEncrypted);
    if (!resolvedEmail.includes("@")) {
      return {
        ok: false,
        status: 422,
        code: "MISSING_TARGET_CONTACT",
        message: "Stored encrypted email target is invalid.",
      };
    }
  } else {
    const resolvedPhone = decryptPII(lead.phoneEncrypted);
    if (resolvedPhone.replace(/\D/g, "").length < 10) {
      return {
        ok: false,
        status: 422,
        code: "MISSING_TARGET_CONTACT",
        message: "Stored encrypted phone target is invalid.",
      };
    }
  }

  const adapter = CHANNEL_ADAPTER_REGISTRY[params.channel];
  const gatewayMessageId = generateGatewayMessageId(params.channel);
  const maskedTarget =
    params.channel === ChannelType.EMAIL
      ? (lead.emailMasked ?? "[NO-EMAIL]")
      : lead.phoneMasked;

  const extraMeta: Record<string, unknown> = { ...(params.metadata ?? {}) };
  if (params.channel === ChannelType.VIDEO) {
    const roomSlug =
      typeof extraMeta.videoRoomId === "string" && extraMeta.videoRoomId.trim()
        ? extraMeta.videoRoomId.trim()
        : `vaultedu-${lead.id.slice(-6)}-${crypto.randomBytes(4).toString("hex")}`;
    extraMeta.videoRoomId = roomSlug;
    if (typeof extraMeta.joinUrl !== "string" || !extraMeta.joinUrl.trim()) {
      extraMeta.joinUrl = `https://meet.jit.si/${roomSlug}`;
    }
  }

  const scrubbed = scrubInlinePII(params.body);

  let emailDeliveryMode: EmailDeliveryMode | undefined;
  if (params.channel === ChannelType.EMAIL) {
    const counsellorName =
      params.actor.name?.trim() ||
      lead.assignedTo?.name ||
      "VaultEdu Admissions Counsellor";
    const subjectLine =
      typeof extraMeta.subject === "string" && extraMeta.subject.trim()
        ? extraMeta.subject.trim()
        : `Update on your ${lead.programInterest} Enquiry — VaultEdu`;
    const htmlBody = buildBrandedEmailHtml({
      heading: "Message from Your Admissions Counsellor",
      studentName: lead.fullName,
      counsellorName,
      programInterest: lead.programInterest,
      bodyHtml: `<p style="margin:0;white-space:pre-line;">${escapeHtml(scrubbed.redactedText)}</p>`,
    });
    const textBody = [
      `Hello ${lead.fullName},`,
      "",
      `Program: ${lead.programInterest}`,
      `Counsellor: ${counsellorName}`,
      "",
      scrubbed.redactedText,
      "",
      "Sent via VaultEdu Zero-Trust Gateway — your email address remained masked to staff.",
    ].join("\n");

    const emailResult = await sendRealEmailIfPermitted({
      toEmailEncrypted: lead.emailEncrypted,
      allowLiveEmail: lead.allowLiveEmail,
      subject: subjectLine,
      textBody,
      htmlBody,
    });
    emailDeliveryMode = emailResult.deliveredVia;
  }

  const mergedMetadata = {
    ...extraMeta,
    gatewayProvider: adapter.provider,
    gatewayCostModel: adapter.costModel,
    gatewayMessageId,
    deliveryStatus: "DELIVERED",
    maskedTarget,
    ...(emailDeliveryMode ? { emailDeliveryMode } : {}),
  } as Prisma.InputJsonObject;

  const now = new Date();
  let nextStage = lead.stage;
  if (lead.stage === PipelineStage.NEW_LEAD) {
    if (
      params.channel === ChannelType.WEB_CHAT ||
      params.channel === ChannelType.VIDEO ||
      params.channel === ChannelType.WALK_IN
    ) {
      nextStage = PipelineStage.CONNECTED;
    } else {
      nextStage = PipelineStage.ATTEMPTED;
    }
  }

  const shouldPushVideoToWebChat =
    params.channel === ChannelType.VIDEO &&
    (extraMeta.pushInviteToWebChat === true ||
      (await prisma.interaction.count({
        where: { leadId: lead.id, channel: ChannelType.WEB_CHAT },
      })) > 0);

  const [interaction, updatedLead] = await prisma.$transaction([
    prisma.interaction.create({
      data: {
        leadId: lead.id,
        channel: params.channel,
        direction: InteractionDirection.OUTBOUND,
        bodyRedacted: scrubbed.redactedText,
        piiRedactedCount: scrubbed.redactionCount,
        metadata: mergedMetadata,
        actorId: params.actor.id,
      },
      include: {
        actor: {
          select: { id: true, name: true, role: true },
        },
      },
    }),
    prisma.lead.update({
      where: { id: lead.id },
      data: {
        firstContactedAt: lead.firstContactedAt ?? now,
        stage: nextStage,
      },
    }),
  ]);

  let webChatInviteSent = false;
  if (shouldPushVideoToWebChat) {
    const videoRoomId = String(extraMeta.videoRoomId ?? "");
    const joinUrl = String(extraMeta.joinUrl ?? "");
    await prisma.interaction.create({
      data: {
        leadId: lead.id,
        channel: ChannelType.WEB_CHAT,
        direction: InteractionDirection.OUTBOUND,
        bodyRedacted:
          "Your admissions counsellor has started a live Video Counselling session. Click below to join securely (no Zoom/personal link required).",
        piiRedactedCount: 0,
        metadata: {
          type: "VIDEO_HANDOFF",
          videoRoomId,
          joinUrl,
          gatewayProvider: "VaultEdu-WebRTC-Jitsi",
        } as Prisma.InputJsonObject,
        actorId: params.actor.id,
        createdAt: new Date(now.getTime() + 10),
      },
    });
    webChatInviteSent = true;
  }

  await writeAuditLog({
    action: AuditAction.SEND_COMMUNICATION,
    actorId: params.actor.id,
    actorEmail: params.actor.email,
    leadId: lead.id,
    ipAddress: params.clientIp,
    deviceId: params.deviceId ?? null,
    details: `Dispatched ${params.channel} via ${adapter.provider} (${gatewayMessageId})${
      webChatInviteSent ? " + Web Chat Video Handoff Invite" : ""
    }`,
  });

  return {
    ok: true,
    interaction,
    lead: serializeLeadSafe(updatedLead),
    gatewayReceipt: {
      gatewayMessageId,
      provider: adapter.provider,
      channel: params.channel,
      deliveryStatus: "DELIVERED",
      maskedTarget,
      piiRedactedCount: scrubbed.redactionCount,
      webChatInviteSent,
      ...(emailDeliveryMode ? { emailDeliveryMode } : {}),
    },
  };
}

/**
 * Single Unified Inbound Ingestion Gateway for all 7 channels.
 * Scrubs inline PII before database persistence and auto-advances `ATTEMPTED` -> `CONNECTED`.
 */
export async function ingestInboundViaGateway(params: {
  leadId: string;
  channel: ChannelType;
  body: string;
  metadata?: Record<string, unknown>;
}): Promise<IngestInboundResult> {
  const lead = await prisma.lead.findUnique({
    where: { id: params.leadId },
  });

  if (!lead) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      message: "Lead not found.",
    };
  }

  if (lead.consentStatus === ConsentStatus.ERASED) {
    return {
      ok: false,
      status: 403,
      code: "CONSENT_BLOCKED",
      message: "Cannot ingest interaction for an erased DPDP record.",
    };
  }

  const adapter = CHANNEL_ADAPTER_REGISTRY[params.channel];
  const gatewayMessageId = generateGatewayMessageId(params.channel);
  const scrubbed = scrubInlinePII(params.body);

  const mergedMetadata = {
    ...(params.metadata ?? {}),
    gatewayProvider: adapter.provider,
    gatewayMessageId,
    deliveryStatus: "RECEIVED",
    maskedTarget:
      params.channel === ChannelType.EMAIL
        ? (lead.emailMasked ?? "[NO-EMAIL]")
        : lead.phoneMasked,
  } as Prisma.InputJsonObject;

  const nextStage =
    lead.stage === PipelineStage.ATTEMPTED
      ? PipelineStage.CONNECTED
      : lead.stage;

  const [interaction] = await prisma.$transaction([
    prisma.interaction.create({
      data: {
        leadId: lead.id,
        channel: params.channel,
        direction: InteractionDirection.INBOUND,
        bodyRedacted: scrubbed.redactedText,
        piiRedactedCount: scrubbed.redactionCount,
        metadata: mergedMetadata,
        actorId: null,
      },
    }),
    prisma.lead.update({
      where: { id: lead.id },
      data: {
        stage: nextStage,
        updatedAt: new Date(),
      },
    }),
  ]);

  return {
    ok: true,
    interaction,
    piiRedactedCount: scrubbed.redactionCount,
  };
}
