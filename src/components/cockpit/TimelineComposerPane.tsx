"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Phone,
  PhoneCall,
  PhoneOff,
  Mic,
  MicOff,
  MessageCircle,
  MessageSquareText,
  Mail,
  Globe,
  Video,
  Footprints,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Loader2,
  ExternalLink,
  CalendarClock,
  MailCheck,
  Zap,
} from "lucide-react";
import {
  ALL_CHANNELS,
  type ChannelType,
  type InsertedDraftPayload,
  type InteractionItem,
  type SafeLeadRow,
} from "@/components/cockpit/types";

interface TimelineComposerPaneProps {
  lead: SafeLeadRow | null;
  interactions: InteractionItem[];
  loadingDossier: boolean;
  detailError?: string | null;
  onRetryDetail?: () => void;
  insertedDraft?: InsertedDraftPayload | null;
  switchChannelRequest?: { nonce: number; channel: ChannelType } | null;
  antiExfiltrationHandlers: {
    onCopy: React.ClipboardEventHandler;
    onCut: React.ClipboardEventHandler;
    onContextMenu: React.MouseEventHandler;
  };
  onOpenInboundSim: () => void;
  onOpenVideoRoom: (roomUrl: string, roomId: string) => void;
  onOutboundSent: (
    interaction: InteractionItem,
    updatedLead: SafeLeadRow,
    gatewayProvider: string,
    webChatInviteSent?: boolean,
    emailDeliveryMode?: string
  ) => void;
  onError: (title: string, message: string) => void;
}

const CHANNEL_STYLE_MAP: Record<
  ChannelType,
  { label: string; badge: string; icon: React.ComponentType<{ className?: string }> }
> = {
  CALL: {
    label: "Call",
    badge: "bg-blue-100 text-blue-800 border-blue-200",
    icon: Phone,
  },
  WHATSAPP: {
    label: "WhatsApp",
    badge: "bg-emerald-100 text-emerald-800 border-emerald-200",
    icon: MessageCircle,
  },
  SMS: {
    label: "SMS",
    badge: "bg-amber-100 text-amber-800 border-amber-200",
    icon: MessageSquareText,
  },
  EMAIL: {
    label: "Email",
    badge: "bg-violet-100 text-violet-800 border-violet-200",
    icon: Mail,
  },
  WEB_CHAT: {
    label: "Web Chat",
    badge: "bg-cyan-100 text-cyan-800 border-cyan-200",
    icon: Globe,
  },
  VIDEO: {
    label: "Video",
    badge: "bg-rose-100 text-rose-800 border-rose-200",
    icon: Video,
  },
  WALK_IN: {
    label: "Walk-In",
    badge: "bg-orange-100 text-orange-800 border-orange-200",
    icon: Footprints,
  },
};

const WHATSAPP_TEMPLATES: Array<{
  label: string;
  category: "UTILITY" | "MARKETING";
  costInr: number;
  tag: string;
  text: string;
}> = [
  {
    label: "Fee Structure",
    category: "UTILITY",
    costInr: 0.115,
    tag: "Utility • ₹0.115",
    text: "Hi! Sharing the VaultEdu 2027 Fee & Merit Scholarship slab details for your program. Let us know if you would like an education loan walkthrough.",
  },
  {
    label: "Campus Visit Slot",
    category: "UTILITY",
    costInr: 0.115,
    tag: "Utility • ₹0.115",
    text: "Your 1-on-1 campus tour & faculty counselling slot is available this Saturday at 11:00 AM. Reply YES to confirm your visitor pass.",
  },
  {
    label: "Application Link",
    category: "MARKETING",
    costInr: 0.8631,
    tag: "Marketing • ₹0.8631",
    text: "Your priority admissions application link is active. Complete Step 1 before Friday to lock your early-bird scholarship review.",
  },
];

const SMS_DLT_TEMPLATES = [
  {
    id: "DLT-110716",
    label: "DLT-110716: Counselling Confirmed",
    body: "VaultEdu: Your admissions counselling session is confirmed. Keep your 10th/12th marksheets ready.",
  },
  {
    id: "DLT-110719",
    label: "DLT-110719: Application Deadline",
    body: "VaultEdu Reminder: Phase-1 scholarship applications close in 48 hours. Complete your portal submission.",
  },
  {
    id: "DLT-110722",
    label: "DLT-110722: Document Checklist",
    body: "VaultEdu: Please bring your ID proof and academic transcripts to Reception Desk A for verification.",
  },
];

const CALL_DISPOSITIONS = [
  "Connected - Interested",
  "Callback Requested",
  "Fee & Scholarship Query",
  "Campus Visit Booked",
  "No Answer",
];

function renderRedactedBody(text: string) {
  const parts = text.split(
    /(\[REDACTED-PHONE\]|\[REDACTED-EMAIL\]|\[REDACTED-AADHAAR\])/g
  );
  return parts.map((part, idx) => {
    if (
      part === "[REDACTED-PHONE]" ||
      part === "[REDACTED-EMAIL]" ||
      part === "[REDACTED-AADHAAR]"
    ) {
      return (
        <span
          key={idx}
          title="Scrubbed server-side"
          className="inline-flex items-center gap-1 mx-0.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-300 font-mono text-[11px] font-semibold"
        >
          <ShieldAlert className="w-3 h-3" />
          {part}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function formatDuration(sec: number): string {
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

export function TimelineComposerPane({
  lead,
  interactions,
  loadingDossier,
  detailError,
  onRetryDetail,
  insertedDraft,
  switchChannelRequest,
  antiExfiltrationHandlers,
  onOpenInboundSim,
  onOpenVideoRoom,
  onOutboundSent,
  onError,
}: TimelineComposerPaneProps) {
  const [channelFilter, setChannelFilter] = useState<ChannelType | "ALL">("ALL");
  const [activeChannel, setActiveChannel] = useState<ChannelType>("WHATSAPP");
  const [composerBody, setComposerBody] = useState("");
  const [emailSubject, setEmailSubject] = useState(
    "VaultEdu Admissions 2027 — Program & Scholarship Guide"
  );
  const [dltTemplateId, setDltTemplateId] = useState(SMS_DLT_TEMPLATES[0].id);
  const [walkInDesk, setWalkInDesk] = useState("Main Lobby");
  const [pushInviteToWebChat, setPushInviteToWebChat] = useState(true);
  const [selectedWaMeta, setSelectedWaMeta] = useState<{
    category: "SERVICE" | "UTILITY" | "MARKETING";
    costInr: number;
  } | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [sending, setSending] = useState(false);

  // Softphone state
  const [callActive, setCallActive] = useState(false);
  const [callMuted, setCallMuted] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [callDisposition, setCallDisposition] = useState(CALL_DISPOSITIONS[0]);

  const feedContainerRef = useRef<HTMLDivElement | null>(null);
  const feedBottomRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);
  const prevLeadIdRef = useRef<string | null>(null);
  const prevInteractionIdsRef = useRef<Set<string>>(new Set());

  const handleFeedScroll = () => {
    const el = feedContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    isNearBottomRef.current = distanceFromBottom < 140;
  };

  useEffect(() => {
    const tick = setInterval(() => {
      setNowTick(Date.now());
    }, 60_000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    if (!callActive) return;
    const timer = setInterval(() => {
      setCallSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [callActive]);

  useEffect(() => {
    const currentLeadId = lead?.id ?? null;
    const nextIds = new Set(interactions.map((item) => item.id));

    if (currentLeadId !== prevLeadIdRef.current) {
      prevLeadIdRef.current = currentLeadId;
      prevInteractionIdsRef.current = nextIds;
      isNearBottomRef.current = true;
      feedBottomRef.current?.scrollIntoView({ behavior: "auto" });
      return;
    }

    if (loadingDossier) {
      prevInteractionIdsRef.current = nextIds;
      return;
    }

    const brandNew = interactions.filter(
      (item) => !prevInteractionIdsRef.current.has(item.id)
    );
    prevInteractionIdsRef.current = nextIds;

    if (brandNew.length === 0) return;

    const hasNewInbound = brandNew.some((item) => item.direction === "INBOUND");
    const hasNewOutbound = brandNew.some(
      (item) => item.direction === "OUTBOUND"
    );

    if (hasNewOutbound || (hasNewInbound && isNearBottomRef.current)) {
      feedBottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [interactions, lead?.id, loadingDossier]);

  // Reset call timer and template selection if lead changes
  useEffect(() => {
    setCallActive(false);
    setCallSeconds(0);
    setCallMuted(false);
    setSelectedWaMeta(null);
    setPushInviteToWebChat(true);
  }, [lead?.id]);

  const waWindowState = useMemo(() => {
    let latestInboundMs = 0;
    for (const item of interactions) {
      if (item.channel === "WHATSAPP" && item.direction === "INBOUND") {
        const ts = new Date(item.createdAt).getTime();
        if (Number.isFinite(ts) && ts > latestInboundMs) {
          latestInboundMs = ts;
        }
      }
    }
    if (!latestInboundMs) {
      return { isOpen: false, hoursLeft: 0, minsLeft: 0 };
    }
    const remainingMs = latestInboundMs + 24 * 60 * 60 * 1000 - nowTick;
    if (remainingMs <= 0) {
      return { isOpen: false, hoursLeft: 0, minsLeft: 0 };
    }
    const hoursLeft = Math.floor(remainingMs / 3_600_000);
    const minsLeft = Math.floor((remainingMs % 3_600_000) / 60_000);
    return { isOpen: true, hoursLeft, minsLeft };
  }, [interactions, nowTick]);

  // Apply 1-click AI draft inserted from DossierInspectorPane
  useEffect(() => {
    if (!insertedDraft) return;
    setComposerBody(insertedDraft.text);
    setActiveChannel((prev) =>
      prev === "CALL" || prev === "VIDEO" ? "WHATSAPP" : prev
    );
  }, [insertedDraft]);

  // Switch active composer tab when triggered from Dossier Online-Now quick buttons
  useEffect(() => {
    if (!switchChannelRequest) return;
    setActiveChannel(switchChannelRequest.channel);
  }, [switchChannelRequest]);

  const filteredInteractions = useMemo(() => {
    if (channelFilter === "ALL") return interactions;
    return interactions.filter((item) => item.channel === channelFilter);
  }, [interactions, channelFilter]);

  if (!lead) {
    return (
      <section className="flex-1 flex items-center justify-center bg-[#F8FAFC] p-8 text-center">
        <div className="max-w-sm space-y-2">
          <ShieldCheck className="w-10 h-10 text-indigo-500 mx-auto" />
          <h3 className="text-base font-bold text-slate-800">
            Select a Student Lead
          </h3>
          <p className="text-xs text-slate-500 leading-relaxed">
            Choose a lead from the queue on the left to inspect their masked
            7-channel timeline and dispatch zero-PII communications.
          </p>
        </div>
      </section>
    );
  }

  const consentBlocked = lead.consentStatus !== "GRANTED";
  const minorRemoteLocked =
    lead.isMinor && !lead.guardianConsentVerified && activeChannel !== "WALK_IN";
  const composerDisabled = consentBlocked || minorRemoteLocked || sending;

  async function dispatchGateway(
    channel: ChannelType,
    bodyText: string,
    metadata?: Record<string, unknown>
  ) {
    if (!lead) return;
    setSending(true);
    try {
      const res = await fetch("/api/gateway/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId: lead.id,
          channel,
          body: bodyText.trim(),
          metadata,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onError(
          `Blocked (${data.code ?? res.status})`,
          data.message ?? "Gateway rejected communication."
        );
        setSending(false);
        return;
      }

      onOutboundSent(
        data.interaction,
        data.lead,
        data.gatewayReceipt?.provider ?? "VaultEdu-Gateway",
        Boolean(data.gatewayReceipt?.webChatInviteSent),
        typeof data.gatewayReceipt?.emailDeliveryMode === "string"
          ? data.gatewayReceipt.emailDeliveryMode
          : undefined
      );
      setComposerBody("");
      setSelectedWaMeta(null);
      setSending(false);

      if (channel === "VIDEO") {
        const meta = data.interaction?.metadata as
          | { joinUrl?: string; videoRoomId?: string }
          | undefined;
        if (meta?.joinUrl) {
          onOpenVideoRoom(meta.joinUrl, meta.videoRoomId ?? "ephemeral-room");
        }
      }
    } catch {
      onError("Gateway Error", "Network error while dispatching message.");
      setSending(false);
    }
  }

  function handleSendCurrentChannel(e?: React.FormEvent) {
    e?.preventDefault();
    if (composerDisabled) return;

    if (activeChannel === "VIDEO") {
      const agenda =
        composerBody.trim() ||
        `Live 1-on-1 video counselling session for ${lead?.programInterest}.`;
      void dispatchGateway("VIDEO", agenda, { pushInviteToWebChat });
      return;
    }

    if (activeChannel === "CALL") {
      const summary =
        composerBody.trim() ||
        `Completed masked outbound call (${callDisposition}).`;
      const duration = Math.max(callSeconds, 12);
      setCallActive(false);
      setCallSeconds(0);
      void dispatchGateway("CALL", summary, {
        durationSec: duration,
        disposition: callDisposition,
      });
      return;
    }

    if (!composerBody.trim()) return;

    if (activeChannel === "EMAIL") {
      void dispatchGateway("EMAIL", composerBody, { subject: emailSubject });
    } else if (activeChannel === "SMS") {
      void dispatchGateway("SMS", composerBody, { dltTemplateId });
    } else if (activeChannel === "WALK_IN") {
      void dispatchGateway("WALK_IN", composerBody, { kioskDesk: walkInDesk });
    } else if (activeChannel === "WHATSAPP") {
      const defaultCategory = waWindowState.isOpen ? "SERVICE" : "UTILITY";
      const whatsappCategory = selectedWaMeta?.category ?? defaultCategory;
      const estimatedCostInr = selectedWaMeta?.costInr ?? 0.115;
      void dispatchGateway("WHATSAPP", composerBody, {
        whatsappCategory,
        estimatedCostInr,
      });
    } else {
      void dispatchGateway(activeChannel, composerBody);
    }
  }

  return (
    <section className="flex-1 flex flex-col min-w-0 bg-[#F8FAFC] lg:h-full min-h-0">
      {/* Sticky Timeline Header */}
      <div className="bg-white border-b border-slate-200 px-4 py-3 space-y-2.5 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-base font-bold text-slate-900">
              {lead.fullName}
            </h2>
            <span className="text-xs font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
              {lead.programInterest}
            </span>
            <span className="font-mono text-xs text-slate-500">
              {lead.phoneMasked}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Live • 4s
            </span>

            <button
              type="button"
              onClick={onOpenInboundSim}
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 text-xs font-semibold text-indigo-700 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Simulate Inbound
            </button>
          </div>
        </div>

        {/* Channel Filter Pills */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setChannelFilter("ALL")}
            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer ${
              channelFilter === "ALL"
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            ALL ({interactions.length})
          </button>
          {ALL_CHANNELS.map((ch) => {
            const meta = CHANNEL_STYLE_MAP[ch];
            const active = channelFilter === ch;
            return (
              <button
                key={ch}
                type="button"
                onClick={() => setChannelFilter(ch)}
                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                  active
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {meta.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Chronological 7-Channel Timeline Feed (Copy/Right-Click Protected) */}
      <div
        ref={feedContainerRef}
        onScroll={handleFeedScroll}
        {...antiExfiltrationHandlers}
        className="flex-1 overflow-y-auto p-4 space-y-3"
      >
        {loadingDossier ? (
          <div className="space-y-3 py-2" aria-busy="true" aria-label="Loading timeline">
            <div className="flex items-center justify-center gap-2 text-slate-500 text-xs pb-1">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
              Loading masked timeline &amp; logging VIEW_PROFILE...
            </div>
            {[
              { align: "justify-start", width: "w-3/4" },
              { align: "justify-end", width: "w-2/3" },
              { align: "justify-start", width: "w-1/2" },
            ].map((row, idx) => (
              <div key={idx} className={`flex ${row.align}`}>
                <div
                  className={`${row.width} rounded-2xl border border-slate-200 bg-white p-3.5 space-y-2 animate-pulse`}
                >
                  <div className="flex items-center gap-2">
                    <div className="h-4 w-16 rounded-full bg-slate-200" />
                    <div className="h-3 w-24 rounded bg-slate-100" />
                  </div>
                  <div className="h-3 w-full rounded bg-slate-100" />
                  <div className="h-3 w-4/5 rounded bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        ) : detailError ? (
          <div className="py-10 flex items-center justify-center">
            <div className="max-w-md w-full rounded-2xl border border-rose-200 bg-rose-50/80 p-5 text-center space-y-3">
              <ShieldAlert className="w-7 h-7 text-rose-600 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-rose-900">
                  Could not load timeline
                </p>
                <p className="text-xs text-rose-700 leading-relaxed">
                  {detailError}
                </p>
              </div>
              {onRetryDetail && (
                <button
                  type="button"
                  onClick={onRetryDetail}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 px-4 py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
                >
                  {detailError.toLowerCase().includes("took too long")
                    ? "Timeline took too long — Click to Retry"
                    : "Could not load timeline — Click to Retry"}
                </button>
              )}
            </div>
          </div>
        ) : filteredInteractions.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">
            No interactions recorded for this filter yet.
          </div>
        ) : (
          filteredInteractions.map((item) => {
            const isOutbound = item.direction === "OUTBOUND";
            const chMeta = CHANNEL_STYLE_MAP[item.channel];
            const Icon = chMeta.icon;
            const meta = (item.metadata ?? {}) as Record<string, unknown>;
            const metaType =
              typeof meta.type === "string" ? meta.type : "";
            const isPortalActivity =
              metaType === "PORTAL_ACTIVITY" ||
              (item.direction === "INBOUND" &&
                item.bodyRedacted.startsWith("[Portal Activity]"));
            const isMeetingEvent =
              metaType === "MEETING_SCHEDULED" ||
              metaType === "MEETING_REMINDER";
            const isLiveSmtpEmail =
              item.channel === "EMAIL" &&
              meta.emailDeliveryMode === "LIVE_SMTP_GMAIL";
            const joinUrl =
              typeof meta.joinUrl === "string" ? meta.joinUrl : null;
            const videoRoomId =
              typeof meta.videoRoomId === "string"
                ? meta.videoRoomId
                : typeof meta.meetingId === "string"
                  ? `mtg-${meta.meetingId.slice(-6)}`
                  : "room";

            if (isPortalActivity) {
              const activityLabel = item.bodyRedacted.replace(
                /^\[Portal Activity\]\s*/i,
                ""
              );
              return (
                <div key={item.id} className="flex justify-start">
                  <div className="max-w-[85%] rounded-xl border border-amber-300 bg-gradient-to-r from-amber-50 to-emerald-50/70 px-3.5 py-2.5 shadow-xs flex items-center gap-2.5">
                    <div className="p-1.5 rounded-lg bg-amber-500/20 text-amber-700 shrink-0">
                      <Zap className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 leading-snug">
                        ⚡ Portal Activity:{" "}
                        <span className="font-semibold text-amber-950">
                          {activityLabel}
                        </span>
                      </p>
                      <p className="text-[10px] text-slate-500 font-mono mt-0.5">
                        LIVE SIGNAL •{" "}
                        {new Date(item.createdAt).toLocaleString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                          timeZone: "Asia/Kolkata",
                        })}{" "}
                        IST
                      </p>
                    </div>
                  </div>
                </div>
              );
            }

            if (isMeetingEvent) {
              const mtgWhen =
                typeof meta.scheduledAt === "string"
                  ? new Date(meta.scheduledAt).toLocaleString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                      hour12: true,
                      timeZone: "Asia/Kolkata",
                    })
                  : null;
              return (
                <div key={item.id} className="flex justify-end">
                  <div className="max-w-[85%] sm:max-w-[78%] rounded-2xl border-2 border-indigo-200 bg-indigo-50/90 p-3.5 shadow-xs space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 text-white">
                          <CalendarClock className="w-3 h-3" />
                          {metaType === "MEETING_REMINDER"
                            ? "Meeting Reminder"
                            : "Meeting Scheduled"}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${chMeta.badge}`}
                        >
                          <Icon className="w-3 h-3" />
                          {chMeta.label}
                        </span>
                      </div>
                      <span className="text-[10px] text-indigo-700/80 font-mono">
                        {new Date(item.createdAt).toLocaleString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                          timeZone: "Asia/Kolkata",
                        })}{" "}
                        IST
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm font-medium text-slate-900 leading-relaxed">
                      {renderRedactedBody(item.bodyRedacted)}
                    </p>

                    <div className="flex items-center gap-1.5 flex-wrap text-[10px]">
                      {mtgWhen && (
                        <span className="px-2 py-0.5 rounded-md bg-white border border-indigo-200 text-indigo-900 font-semibold">
                          Slot: {mtgWhen} IST
                        </span>
                      )}
                      {isLiveSmtpEmail && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 border border-emerald-300 font-bold">
                          <MailCheck className="w-3 h-3" />
                          Delivered to Real Inbox (Masked)
                        </span>
                      )}
                      {joinUrl && (
                        <button
                          type="button"
                          onClick={() => onOpenVideoRoom(joinUrl, videoRoomId)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
                        >
                          <ExternalLink className="w-3 h-3" />
                          Join Video Room
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={item.id}
                className={`flex ${isOutbound ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] sm:max-w-[78%] rounded-2xl border p-3.5 shadow-xs ${
                    isOutbound
                      ? "bg-indigo-50/80 border-indigo-200"
                      : "bg-white border-slate-200"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 mb-1.5 flex-wrap">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${chMeta.badge}`}
                      >
                        <Icon className="w-3 h-3" />
                        {chMeta.label}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500">
                        {item.direction}
                        {item.actor?.name ? ` • ${item.actor.name}` : ""}
                      </span>
                    </div>

                    <span className="text-[10px] text-slate-400 font-mono">
                      {new Date(item.createdAt).toLocaleString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
                    {renderRedactedBody(item.bodyRedacted)}
                  </p>

                  {/* Rich Metadata Pills */}
                  <div className="mt-2 flex items-center gap-1.5 flex-wrap text-[10px]">
                    {item.piiRedactedCount > 0 && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-semibold">
                        <ShieldAlert className="w-3 h-3" />
                        {item.piiRedactedCount} PII Scrubbed Server-Side
                      </span>
                    )}
                    {typeof meta.durationSec === "number" && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono">
                        Duration: {formatDuration(meta.durationSec)}
                      </span>
                    )}
                    {typeof meta.disposition === "string" && (
                      <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                        {meta.disposition}
                      </span>
                    )}
                    {(typeof meta.dltTemplateId === "string" ||
                      typeof meta.templateId === "string") && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-mono">
                        {String(meta.dltTemplateId ?? meta.templateId)}
                      </span>
                    )}
                    {typeof meta.subject === "string" && (
                      <span className="px-1.5 py-0.5 rounded bg-violet-50 text-violet-800 border border-violet-200">
                        Subj: {meta.subject}
                      </span>
                    )}
                    {typeof meta.kioskDesk === "string" && (
                      <span className="px-1.5 py-0.5 rounded bg-orange-50 text-orange-800 border border-orange-200">
                        Desk: {meta.kioskDesk}
                      </span>
                    )}
                    {typeof meta.whatsappCategory === "string" && (
                      <span
                        className={`px-1.5 py-0.5 rounded border font-mono font-semibold ${
                          meta.whatsappCategory === "MARKETING"
                            ? "bg-amber-50 text-amber-800 border-amber-200"
                            : "bg-emerald-50 text-emerald-800 border-emerald-200"
                        }`}
                      >
                        {meta.whatsappCategory}
                        {typeof meta.estimatedCostInr === "number"
                          ? ` • ₹${meta.estimatedCostInr}`
                          : ""}
                      </span>
                    )}
                    {isLiveSmtpEmail && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-300 font-bold">
                        <MailCheck className="w-3 h-3" />
                        Delivered to Real Inbox (Masked)
                      </span>
                    )}
                    {typeof meta.gatewayProvider === "string" && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                        via {meta.gatewayProvider}
                      </span>
                    )}
                    {item.channel === "VIDEO" && joinUrl && (
                      <button
                        type="button"
                        onClick={() => onOpenVideoRoom(joinUrl, videoRoomId)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Rejoin Video Room
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={feedBottomRef} />
      </div>

      {/* Single-Gateway Composer Bar (Pinned Bottom) */}
      <div className="bg-white border-t border-slate-200 p-3.5 space-y-2.5 shrink-0">
        {/* 7 Channel Tabs */}
        <div className="flex items-center gap-1 flex-wrap">
          {ALL_CHANNELS.map((ch) => {
            const meta = CHANNEL_STYLE_MAP[ch];
            const Icon = meta.icon;
            const active = activeChannel === ch;
            return (
              <button
                key={ch}
                type="button"
                onClick={() => {
                  setActiveChannel(ch);
                  if (ch === "SMS" && !composerBody) {
                    setComposerBody(SMS_DLT_TEMPLATES[0].body);
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {meta.label}
              </button>
            );
          })}
        </div>

        {/* Policy Banners */}
        {consentBlocked && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
            Outbound permanently blocked — DPDP Consent Withdrawn / Erased
          </div>
        )}

        {!consentBlocked && minorRemoteLocked && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
            DPDP Rule 10 Minor Safeguard: Verify Guardian Consent in the Right
            Pane to unlock remote outreach (Walk-In Notes remain available).
          </div>
        )}

        {/* Channel-Specific Composer Controls */}
        {!consentBlocked && !minorRemoteLocked && (
          <form onSubmit={handleSendCurrentChannel} className="space-y-2.5">
            {activeChannel === "CALL" && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
                  <div className="text-xs">
                    <span className="font-mono font-semibold text-slate-800">
                      {lead.phoneMasked}
                    </span>
                    <span className="text-slate-400 ml-2">
                      • Resolved Server-Side
                    </span>
                  </div>

                  {!callActive ? (
                    <button
                      type="button"
                      onClick={() => {
                        setCallActive(true);
                        setCallSeconds(0);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      Dial Masked Number
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-800 px-2.5 py-1 text-xs font-mono font-bold">
                        <span
                          aria-hidden="true"
                          className="inline-flex items-end gap-[2px] h-3"
                        >
                          {[0, 150, 300, 450].map((delay) => (
                            <span
                              key={delay}
                              className="vaultedu-eq-bar w-[2.5px] h-full rounded-full bg-emerald-600"
                              style={{
                                animationDelay: `${delay}ms`,
                                animationPlayState: callMuted
                                  ? "paused"
                                  : "running",
                              }}
                            />
                          ))}
                        </span>
                        {formatDuration(callSeconds)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setCallMuted((m) => !m)}
                        className={`p-1.5 rounded-lg border text-xs cursor-pointer ${
                          callMuted
                            ? "bg-amber-100 border-amber-300 text-amber-900"
                            : "bg-white border-slate-200 text-slate-700"
                        }`}
                        title={callMuted ? "Unmute" : "Mute"}
                      >
                        {callMuted ? (
                          <MicOff className="w-3.5 h-3.5" />
                        ) : (
                          <Mic className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="submit"
                        disabled={sending}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                      >
                        <PhoneOff className="w-3.5 h-3.5" />
                        End &amp; Log Call
                      </button>
                    </div>
                  )}
                </div>

                {callActive && (
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[10px] font-semibold text-emerald-800">
                    <ShieldCheck className="w-3 h-3 text-emerald-600 shrink-0" />
                    Simulated Audio Leg • Real Server AES-256, DPDP &amp;
                    SHA-256 Pipeline
                  </div>
                )}

                <div className="grid sm:grid-cols-3 gap-2">
                  <select
                    value={callDisposition}
                    onChange={(e) => setCallDisposition(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
                  >
                    {CALL_DISPOSITIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={composerBody}
                    onChange={(e) => setComposerBody(e.target.value)}
                    placeholder="Call summary notes (auto-scrubbed for PII)..."
                    className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
              </div>
            )}

            {activeChannel === "WHATSAPP" && (
              <div className="space-y-2">
                {waWindowState.isOpen ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] text-emerald-900 space-y-0.5">
                    <p className="font-semibold">
                      24h Service Window Open ({waWindowState.hoursLeft}h{" "}
                      {waWindowState.minsLeft}m left) • ₹0.115/msg (1st 1,000/mo
                      free) vs ₹0.8631 Marketing — Saving ₹0.75/msg
                    </p>
                    <p className="text-[10px] text-emerald-700">
                      Tip: Combine details into 1 message (Meta Oct 2026
                      per-message billing)
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900 font-semibold">
                    24h Window Closed • Auto-routing via ₹0.115 Utility Template
                    (Direct Meta API • ₹0 BSP Markup — Saving ₹0.75/msg vs
                    Marketing)
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {WHATSAPP_TEMPLATES.map((tpl) => {
                    const isMarketing = tpl.category === "MARKETING";
                    return (
                      <button
                        key={tpl.label}
                        type="button"
                        onClick={() => {
                          setComposerBody(tpl.text);
                          setSelectedWaMeta({
                            category: tpl.category,
                            costInr: tpl.costInr,
                          });
                        }}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold cursor-pointer ${
                          isMarketing
                            ? "bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-900"
                            : "bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-800"
                        }`}
                      >
                        <span>+ {tpl.label}</span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[9px] font-mono ${
                            isMarketing
                              ? "bg-amber-200/70 text-amber-950"
                              : "bg-emerald-200/70 text-emerald-950"
                          }`}
                        >
                          {tpl.tag}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-2">
                  <textarea
                    rows={2}
                    value={composerBody}
                    onChange={(e) => setComposerBody(e.target.value)}
                    placeholder="Type WhatsApp message (dispatched via Meta Cloud Direct)..."
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={composerDisabled || !composerBody.trim()}
                    className="self-end inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                  >
                    {sending ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    Send
                  </button>
                </div>
              </div>
            )}

            {activeChannel === "SMS" && (
              <div className="space-y-2">
                <select
                  value={dltTemplateId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setDltTemplateId(id);
                    const found = SMS_DLT_TEMPLATES.find((t) => t.id === id);
                    if (found) setComposerBody(found.body);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium"
                >
                  {SMS_DLT_TEMPLATES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <textarea
                    rows={2}
                    value={composerBody}
                    onChange={(e) => setComposerBody(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={composerDisabled || !composerBody.trim()}
                    className="self-end inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Send SMS
                  </button>
                </div>
              </div>
            )}

            {activeChannel === "EMAIL" && (
              <div className="space-y-2">
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  placeholder="Email subject..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium"
                />
                <div className="flex gap-2">
                  <textarea
                    rows={2}
                    value={composerBody}
                    onChange={(e) => setComposerBody(e.target.value)}
                    placeholder="Compose email body (dispatched via AWS SES Mumbai)..."
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={composerDisabled || !composerBody.trim()}
                    className="self-end inline-flex items-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Send Email
                  </button>
                </div>
              </div>
            )}

            {activeChannel === "WEB_CHAT" && (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={composerBody}
                  onChange={(e) => setComposerBody(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSendCurrentChannel();
                    }
                  }}
                  placeholder="Reply to student's live /widget Web Chat (Press Enter to send)..."
                  className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs focus:border-cyan-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={composerDisabled || !composerBody.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Send Chat
                </button>
              </div>
            )}

            {activeChannel === "VIDEO" && (
              <div className="space-y-2">
                <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={pushInviteToWebChat}
                    onChange={(e) => setPushInviteToWebChat(e.target.checked)}
                    className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                  />
                  Also push live Video Invite card to Student Web Chat
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={composerBody}
                    onChange={(e) => setComposerBody(e.target.value)}
                    placeholder="Optional counselling agenda (auto-creates ephemeral Jitsi room)..."
                    className="flex-1 min-w-[200px] rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={composerDisabled}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                  >
                    {sending ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Video className="w-3.5 h-3.5" />
                    )}
                    Start Ephemeral Video Counselling
                  </button>
                </div>
              </div>
            )}

            {activeChannel === "WALK_IN" && (
              <div className="flex flex-wrap gap-2">
                <select
                  value={walkInDesk}
                  onChange={(e) => setWalkInDesk(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
                >
                  <option value="Main Lobby">Main Lobby</option>
                  <option value="Desk A">Desk A</option>
                  <option value="Desk B">Desk B</option>
                </select>
                <input
                  type="text"
                  value={composerBody}
                  onChange={(e) => setComposerBody(e.target.value)}
                  placeholder="Log in-person campus walk-in counselling summary..."
                  className="flex-1 min-w-[200px] rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={composerDisabled || !composerBody.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Log Walk-In
                </button>
              </div>
            )}
          </form>
        )}
      </div>
    </section>
  );
}
