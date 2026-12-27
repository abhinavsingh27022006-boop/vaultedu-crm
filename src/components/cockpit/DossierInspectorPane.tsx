"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  FileCheck2,
  ShieldAlert,
  Sparkles,
  CalendarClock,
  CalendarPlus,
  Loader2,
  Lock,
  RefreshCw,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Eye,
  ShieldCheck,
  MessageSquare,
  Video,
  MailCheck,
  Zap,
} from "lucide-react";
import {
  ALL_PIPELINE_STAGES,
  type AiAssistResponse,
  type ChannelType,
  type LastAuditEntry,
  type PipelineStage,
  type SafeLeadRow,
} from "@/components/cockpit/types";

interface DossierInspectorPaneProps {
  lead: SafeLeadRow | null;
  auditLogged: boolean;
  lastAuditEntry?: LastAuditEntry | null;
  antiExfiltrationHandlers: {
    onCopy: React.ClipboardEventHandler;
    onCut: React.ClipboardEventHandler;
    onContextMenu: React.MouseEventHandler;
  };
  onLeadUpdated: (updated: SafeLeadRow, summaryMsg: string) => void;
  onInsertDraft: (text: string) => void;
  onOpenZeroTrustProof?: () => void;
  onQuickSwitchChannel?: (channel: ChannelType) => void;
  onOpenScheduleModal?: (lead: SafeLeadRow) => void;
  onError: (title: string, message: string) => void;
}

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function DossierInspectorPane({
  lead,
  auditLogged,
  lastAuditEntry,
  antiExfiltrationHandlers,
  onLeadUpdated,
  onInsertDraft,
  onOpenZeroTrustProof,
  onQuickSwitchChannel,
  onOpenScheduleModal,
  onError,
}: DossierInspectorPaneProps) {
  const [stage, setStage] = useState<PipelineStage>("NEW_LEAD");
  const [followupLocal, setFollowupLocal] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [saving, setSaving] = useState(false);

  const [aiResult, setAiResult] = useState<AiAssistResponse | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [draftTab, setDraftTab] = useState<"en" | "hinglish">("en");
  const [showPromptProof, setShowPromptProof] = useState(false);

  useEffect(() => {
    if (!lead) return;
    setStage(lead.stage);
    setFollowupLocal(toDatetimeLocalValue(lead.nextFollowupAt));
    setGuardianName(lead.guardianName ?? "");
  }, [lead]);

  useEffect(() => {
    setAiResult(null);
    setShowPromptProof(false);
    setDraftTab("en");
  }, [lead?.id]);

  async function runAiAssist(forceRefresh = false) {
    if (!lead) return;
    setAiLoading(true);
    try {
      const res = await fetch("/api/ai/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId: lead.id, forceRefresh }),
      });
      const data = await res.json();
      if (!res.ok) {
        onError(
          `AI Assist (${data?.code ?? res.status})`,
          data?.message ?? "Unable to generate counselling brief."
        );
        return;
      }
      setAiResult(data as AiAssistResponse);
    } catch {
      onError("AI Gateway Error", "Could not reach /api/ai/assist.");
    } finally {
      setAiLoading(false);
    }
  }

  if (!lead) {
    return (
      <aside className="hidden xl:flex w-[320px] shrink-0 bg-white border-l border-slate-200 items-center justify-center p-6 text-center text-xs text-slate-400">
        Dossier &amp; DPDP controls appear here when a lead is selected.
      </aside>
    );
  }

  async function patchLead(
    payload: Record<string, unknown>,
    successMsg: string
  ) {
    if (!lead) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/leads/${lead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        onError("Update Failed", data?.message ?? "Unable to update lead.");
        setSaving(false);
        return;
      }
      onLeadUpdated(data.lead, successMsg);
    } catch {
      onError("Network Error", "Could not update lead record.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <aside className="w-full lg:w-[290px] xl:w-[320px] shrink-0 bg-white border-t lg:border-t-0 lg:border-l border-slate-200 overflow-y-auto lg:h-full min-h-0 p-4 space-y-4">
      {/* Live Online Warm-Lead Priority Banner */}
      {lead.isOnlineNow && (
        <div className="rounded-xl border-2 border-emerald-400 bg-gradient-to-br from-emerald-50 via-white to-teal-50 p-3.5 space-y-2.5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-900">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Student Online Now on Portal
            </span>
          </div>
          {lead.lastActivity && (
            <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-800 bg-emerald-100/80 border border-emerald-200 rounded-lg px-2 py-1 w-full">
              <Zap className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="truncate">{lead.lastActivity}</span>
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onQuickSwitchChannel?.("WEB_CHAT")}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Live Chat
            </button>
            <button
              type="button"
              onClick={() => onQuickSwitchChannel?.("VIDEO")}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
            >
              <Video className="w-3.5 h-3.5" />
              Push Video
            </button>
          </div>
        </div>
      )}

      {/* Audit Confirmation & Action Bar */}
      <div className="space-y-2">
        {auditLogged && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-800">
            <span className="flex items-center gap-1.5 min-w-0">
              <FileCheck2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span className="truncate">VIEW_PROFILE SHA-256 chained</span>
            </span>
            {lastAuditEntry && (
              <span className="font-mono text-[10px] bg-white border border-emerald-200 px-1.5 py-0.5 rounded text-emerald-700 shrink-0">
                #{lastAuditEntry.sequenceNumber}
              </span>
            )}
          </div>
        )}

        {onOpenScheduleModal && (
          <button
            type="button"
            disabled={lead.consentStatus !== "GRANTED"}
            onClick={() => onOpenScheduleModal(lead)}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 px-3 py-2 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
          >
            <CalendarPlus className="w-4 h-4" />
            Schedule Meeting / Call
          </button>
        )}

        {onOpenZeroTrustProof && (
          <button
            type="button"
            onClick={onOpenZeroTrustProof}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-slate-950 hover:bg-emerald-950 px-3 py-2 text-xs font-semibold text-emerald-300 shadow-xs transition-colors cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            Zero-Trust Proof
          </button>
        )}
      </div>

      {/* Masked Contact Dossier (Protected by Copy/Right-Click Guard) */}
      <div
        {...antiExfiltrationHandlers}
        className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5 text-xs"
      >
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Masked Student Dossier
          </span>
          <Lock className="w-3.5 h-3.5 text-emerald-600" />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg bg-white border border-slate-200 p-2">
            <p className="text-[10px] text-slate-400 uppercase font-semibold">
              Phone
            </p>
            <p className="font-mono font-semibold text-slate-800 mt-0.5">
              {lead.phoneMasked}
            </p>
          </div>
          <div className="rounded-lg bg-white border border-slate-200 p-2">
            <p className="text-[10px] text-slate-400 uppercase font-semibold">
              Age
            </p>
            <p className="font-semibold text-slate-800 mt-0.5">
              {lead.age} yrs {lead.isMinor ? "(Minor)" : ""}
            </p>
          </div>
        </div>

        <div className="rounded-lg bg-white border border-slate-200 p-2 space-y-1">
          <div className="flex items-center justify-between gap-1.5 flex-wrap">
            <p className="text-[10px] text-slate-400 uppercase font-semibold">
              Masked Email
            </p>
            {lead.allowLiveEmail && (
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[9px] font-bold text-indigo-700">
                <MailCheck className="w-2.5 h-2.5" />
                Live SMTP Inbox Enabled
              </span>
            )}
          </div>
          <p className="font-mono font-semibold text-slate-800 truncate">
            {lead.emailMasked ?? "Not provided"}
          </p>
        </div>

        <div className="text-[11px] text-slate-600 space-y-1 pt-1">
          <div className="flex justify-between">
            <span className="text-slate-400">Campus/Track</span>
            <span className="font-medium text-slate-800">
              {lead.campusOrTrack}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Source</span>
            <span className="font-medium text-slate-800">
              {lead.sourceChannel}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Owner</span>
            <span className="font-medium text-slate-800">
              {lead.assignedTo?.name ?? "Assigned"}
            </span>
          </div>
        </div>
      </div>

      {/* Pipeline Stage & Follow-Up Controls */}
      <div className="rounded-xl border border-slate-200 p-3.5 space-y-3 text-xs">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          <CalendarClock className="w-3.5 h-3.5 text-indigo-600" />
          Pipeline &amp; Follow-Up
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">
            Admissions Stage
          </label>
          <select
            value={stage}
            disabled={saving}
            onChange={(e) => {
              const next = e.target.value as PipelineStage;
              setStage(next);
              void patchLead({ stage: next }, `Stage updated to ${next}`);
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800"
          >
            {ALL_PIPELINE_STAGES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">
            Next Follow-Up Slot
          </label>
          <div className="flex gap-1.5">
            <input
              type="datetime-local"
              value={followupLocal}
              onChange={(e) => setFollowupLocal(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
            />
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                void patchLead(
                  {
                    nextFollowupAt: followupLocal
                      ? new Date(followupLocal).toISOString()
                      : null,
                  },
                  "Next follow-up schedule saved"
                )
              }
              className="rounded-lg bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
            >
              Save
            </button>
          </div>
        </div>
      </div>

      {/* DPDP Act 2027 & Rule 10 Minor Safeguard */}
      <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            DPDP Act 2027 Compliance
          </span>
          <span
            className={`inline-flex items-center gap-1 font-semibold ${
              lead.consentStatus === "GRANTED"
                ? "text-emerald-700"
                : "text-rose-700"
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {lead.consentStatus}
          </span>
        </div>

        <p className="text-[11px] text-slate-500">
          Notice: <span className="font-mono">{lead.consentNoticeVersion}</span>
        </p>

        {lead.isMinor && (
          <div
            className={`rounded-lg border p-3 space-y-2 ${
              lead.guardianConsentVerified
                ? "border-emerald-200 bg-emerald-50"
                : "border-amber-200 bg-amber-50"
            }`}
          >
            <div className="flex items-center gap-1.5 font-semibold text-slate-900">
              <ShieldAlert
                className={`w-4 h-4 ${
                  lead.guardianConsentVerified
                    ? "text-emerald-600"
                    : "text-amber-600"
                }`}
              />
              <span>Rule 10 Minor (&lt;18) Gate</span>
            </div>

            {lead.guardianConsentVerified ? (
              <p className="text-[11px] text-emerald-800">
                Verified Guardian:{" "}
                <span className="font-semibold">
                  {lead.guardianName ?? "On File"}
                </span>
              </p>
            ) : (
              <div className="space-y-2">
                <p className="text-[11px] text-amber-900 leading-relaxed">
                  Remote outreach is locked until a parent/guardian verifies
                  consent.
                </p>
                <input
                  type="text"
                  value={guardianName}
                  onChange={(e) => setGuardianName(e.target.value)}
                  placeholder="Parent / Guardian Full Name"
                  className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={saving || !guardianName.trim()}
                  onClick={() =>
                    void patchLead(
                      {
                        guardianConsentVerified: true,
                        guardianName: guardianName.trim(),
                      },
                      "DPDP Rule 10 Guardian Consent Verified"
                    )
                  }
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Verify Guardian Consent
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Surgical Zero-PII Gemini AI Ease-of-Use Assist Card */}
      <div className="rounded-xl border border-indigo-200 bg-gradient-to-b from-indigo-50/70 to-white p-3.5 text-xs space-y-3 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-bold text-indigo-900">
            <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
            AI Ease-of-Use Assist
          </div>
          {aiResult && (
            <button
              type="button"
              disabled={aiLoading}
              onClick={() => void runAiAssist(true)}
              title="Force refresh (bypass Postgres cache)"
              className="p-1 rounded-md border border-indigo-200 bg-white hover:bg-indigo-50 text-indigo-700 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw
                className={`w-3 h-3 ${aiLoading ? "animate-spin" : ""}`}
              />
            </button>
          )}
        </div>

        {lead.consentStatus !== "GRANTED" ? (
          <p className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5 font-medium">
            Blocked per DPDP Act: consent is {lead.consentStatus.toLowerCase()}.
          </p>
        ) : !aiResult ? (
          <div className="space-y-2">
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Generate a zero-PII 3-bullet catch-up brief plus English &amp;
              Hinglish reply drafts powered by{" "}
              <span className="font-mono font-semibold text-indigo-700">
                gemini-3.5-flash-lite
              </span>
              .
            </p>
            <button
              type="button"
              disabled={aiLoading}
              onClick={() => void runAiAssist(false)}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-2 text-xs font-semibold text-white shadow-xs disabled:opacity-60 transition-colors cursor-pointer"
            >
              {aiLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              {aiLoading ? "Tokenizing & Drafting..." : "Catch Me Up & Draft Reply"}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Source Pill + Priority Signal */}
            <div className="flex flex-wrap gap-1.5">
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                  aiResult.source === "gemini-live"
                    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                    : aiResult.source === "postgres-cache"
                      ? "bg-cyan-50 text-cyan-800 border-cyan-200"
                      : "bg-slate-100 text-slate-700 border-slate-200"
                }`}
              >
                {aiResult.source === "gemini-live"
                  ? `Live: ${aiResult.model}`
                  : aiResult.source === "postgres-cache"
                    ? "Cached • 0 Tokens"
                    : "Local Fallback"}
              </span>

              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold border leading-tight ${
                  aiResult.minorSafeguardActive
                    ? "bg-amber-50 text-amber-900 border-amber-300"
                    : "bg-indigo-50 text-indigo-800 border-indigo-200"
                }`}
              >
                {aiResult.prioritySignal}
              </span>
            </div>

            {/* 3-Bullet Catch-Me-Up Brief */}
            <div className="rounded-lg bg-white border border-slate-200 p-2.5 space-y-1.5 text-[11px]">
              <p className="font-bold uppercase tracking-wider text-[10px] text-slate-400">
                3-Bullet Catch Me Up
              </p>
              <ul className="space-y-1.5 text-slate-700 leading-relaxed">
                <li>
                  <span className="font-semibold text-slate-900">
                    Target Program:
                  </span>{" "}
                  {aiResult.brief.targetProgram}
                </li>
                <li>
                  <span className="font-semibold text-slate-900">
                    Key Blocker:
                  </span>{" "}
                  {aiResult.brief.keyBlocker}
                </li>
                <li>
                  <span className="font-semibold text-slate-900">
                    Recommended Next Step:
                  </span>{" "}
                  {aiResult.brief.recommendedNextStep}
                </li>
              </ul>
            </div>

            {/* EN / Hinglish Draft Tabs */}
            <div className="space-y-2">
              <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg">
                <button
                  type="button"
                  onClick={() => setDraftTab("en")}
                  className={`flex-1 rounded-md py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    draftTab === "en"
                      ? "bg-white text-indigo-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  English Draft
                </button>
                <button
                  type="button"
                  onClick={() => setDraftTab("hinglish")}
                  className={`flex-1 rounded-md py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    draftTab === "hinglish"
                      ? "bg-white text-indigo-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Hinglish Draft
                </button>
              </div>

              <div className="rounded-lg border border-indigo-100 bg-white p-2.5 text-[11px] text-slate-700 leading-relaxed whitespace-pre-wrap">
                {draftTab === "en" ? aiResult.draftEn : aiResult.draftHinglish}
              </div>

              <button
                type="button"
                onClick={() =>
                  onInsertDraft(
                    draftTab === "en"
                      ? aiResult.draftEn
                      : aiResult.draftHinglish
                  )
                }
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 hover:bg-indigo-700 px-3 py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                Insert Into Composer
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Collapsible Zero-PII Prompt Proof */}
            <div className="pt-1 border-t border-indigo-100">
              <button
                type="button"
                onClick={() => setShowPromptProof((v) => !v)}
                className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-700 hover:text-indigo-900 cursor-pointer"
              >
                <Eye className="w-3 h-3" />
                Inspect Zero-PII Prompt
                {showPromptProof ? (
                  <ChevronUp className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
              </button>
              {showPromptProof && (
                <div className="mt-1.5 rounded-lg bg-slate-950 text-emerald-300 font-mono text-[10px] p-2 leading-relaxed break-words">
                  <p className="text-slate-400 mb-1">
                    rawNameRemoved:{" "}
                    {String(aiResult.piiStrippedProof.rawNameRemoved)} •
                    rawContactRemoved:{" "}
                    {String(aiResult.piiStrippedProof.rawContactRemoved)}
                  </p>
                  <p>{aiResult.piiStrippedProof.payloadPreview}</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
