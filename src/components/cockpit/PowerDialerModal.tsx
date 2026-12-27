"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  ShieldAlert,
  ShieldCheck,
  SkipForward,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import {
  STAGE_BADGE_MAP,
  type AiAssistResponse,
  type InteractionItem,
  type PipelineStage,
  type SafeLeadRow,
} from "@/components/cockpit/types";

interface PowerDialerModalProps {
  leads: SafeLeadRow[];
  antiExfiltrationHandlers: {
    onCopy: React.ClipboardEventHandler;
    onCut: React.ClipboardEventHandler;
    onContextMenu: React.MouseEventHandler;
  };
  onExit: () => void;
  onLeadUpdated: (updated: SafeLeadRow) => void;
  onToast: (tone: "success" | "warning" | "error" | "info", title: string, description: string) => void;
}

const DISPOSITIONS = [
  "Connected - Interested",
  "Callback Requested",
  "Fee/Scholarship Query",
  "Campus Visit Booked",
  "No Answer / Busy",
] as const;

type FollowupPreset = "2H" | "TOMORROW_11" | "3D";

function formatTimer(sec: number): string {
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function computeFollowupIso(preset: FollowupPreset): string {
  const now = new Date();
  if (preset === "2H") {
    return new Date(now.getTime() + 2 * 3_600_000).toISOString();
  }
  if (preset === "TOMORROW_11") {
    const next = new Date(now);
    next.setDate(next.getDate() + 1);
    next.setHours(11, 0, 0, 0);
    return next.toISOString();
  }
  return new Date(now.getTime() + 3 * 24 * 3_600_000).toISOString();
}

function computeNextStage(
  currentStage: PipelineStage,
  disposition: string
): PipelineStage {
  if (disposition === "No Answer / Busy" || disposition === "Callback Requested") {
    return currentStage === "NEW_LEAD" ? "ATTEMPTED" : currentStage;
  }
  if (disposition === "Campus Visit Booked") {
    return currentStage === "NEW_LEAD" ||
      currentStage === "ATTEMPTED" ||
      currentStage === "CONNECTED"
      ? "COUNSELLING"
      : currentStage;
  }
  return currentStage === "NEW_LEAD" || currentStage === "ATTEMPTED"
    ? "CONNECTED"
    : currentStage;
}

function getPriorityRank(lead: SafeLeadRow, nowMs: number): number {
  // Warm online leads ALWAYS take #1 top priority above SLA breaches
  if (lead.isOnlineNow) return -1;

  const isBreached =
    lead.stage === "NEW_LEAD" &&
    !lead.firstContactedAt &&
    new Date(lead.slaDueAt).getTime() < nowMs;
  if (isBreached) return 0;

  const isOverdueFollowup =
    lead.nextFollowupAt && new Date(lead.nextFollowupAt).getTime() < nowMs;
  if (isOverdueFollowup) return 1;

  if (lead.stage === "NEW_LEAD" || lead.stage === "ATTEMPTED") return 2;
  return 3;
}

export function PowerDialerModal({
  leads,
  antiExfiltrationHandlers,
  onExit,
  onLeadUpdated,
  onToast,
}: PowerDialerModalProps) {
  const callableQueue = useMemo(() => {
    const nowMs = Date.now();
    return leads
      .filter(
        (l) => l.consentStatus === "GRANTED" && l.stage !== "ENROLLED" && l.stage !== "LOST"
      )
      .sort((a, b) => {
        const diff = getPriorityRank(a, nowMs) - getPriorityRank(b, nowMs);
        if (diff !== 0) return diff;
        return new Date(a.slaDueAt).getTime() - new Date(b.slaDueAt).getTime();
      });
    // Freeze queue order per session load so logging a call doesn't reshuffle mid-session
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leads.length]);

  const [currentIdx, setCurrentIdx] = useState(0);
  const [callsLogged, setCallsLogged] = useState(0);
  const [sessionDone, setSessionDone] = useState(false);

  const [recentMsgs, setRecentMsgs] = useState<InteractionItem[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);

  const [aiBrief, setAiBrief] = useState<AiAssistResponse | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);

  const [callActive, setCallActive] = useState(false);
  const [callMuted, setCallMuted] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [disposition, setDisposition] = useState<string>(DISPOSITIONS[0]);
  const [followupPreset, setFollowupPreset] =
    useState<FollowupPreset>("TOMORROW_11");
  const [note, setNote] = useState("");
  const [loggingCall, setLoggingCall] = useState(false);

  const [guardianName, setGuardianName] = useState("");
  const [verifyingGuardian, setVerifyingGuardian] = useState(false);

  const currentLead = callableQueue[currentIdx] ?? null;

  // Sync live latest lead fields from parent state (e.g. after guardian verification)
  const liveLead = useMemo(() => {
    if (!currentLead) return null;
    return leads.find((l) => l.id === currentLead.id) ?? currentLead;
  }, [currentLead, leads]);

  const isLockedMinor = Boolean(
    liveLead && liveLead.isMinor && !liveLead.guardianConsentVerified
  );

  // Load latest 3 interactions via non-auditing /interactions endpoint (zero velocity anomaly spam)
  useEffect(() => {
    if (!liveLead) return;
    let active = true;
    setLoadingMsgs(true);
    setAiBrief(null);
    setCallActive(false);
    setCallMuted(false);
    setCallSeconds(0);
    setNote("");
    setGuardianName("");

    void (async () => {
      try {
        const res = await fetch(`/api/leads/${liveLead.id}/interactions`, {
          cache: "no-store",
        });
        if (!active || !res.ok) return;
        const data = await res.json();
        const all: InteractionItem[] = data.interactions ?? [];
        setRecentMsgs(all.slice(-3));
      } catch {
        if (active) setRecentMsgs([]);
      } finally {
        if (active) setLoadingMsgs(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [liveLead?.id]);

  // Call timer tick
  useEffect(() => {
    if (!callActive) return;
    const timer = setInterval(() => {
      setCallSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [callActive]);

  // Keyboard shortcuts: Space (start/end timer when not in input), Esc (exit Focus Mode)
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onExit();
        return;
      }
      if (e.code === "Space") {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName?.toUpperCase() ?? "";
        if (
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          tag === "BUTTON" ||
          target?.isContentEditable
        ) {
          return;
        }
        if (isLockedMinor || sessionDone || !liveLead) return;
        e.preventDefault();
        setCallActive((prev) => !prev);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isLockedMinor, liveLead, onExit, sessionDone]);

  const advanceToNext = useCallback(() => {
    if (currentIdx + 1 >= callableQueue.length) {
      setSessionDone(true);
    } else {
      setCurrentIdx((idx) => idx + 1);
    }
  }, [callableQueue.length, currentIdx]);

  async function handleLoadAiBrief() {
    if (!liveLead) return;
    setLoadingAi(true);
    try {
      const res = await fetch("/api/ai/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId: liveLead.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast("error", "AI Brief Unavailable", data?.message ?? "Error loading brief.");
        return;
      }
      setAiBrief(data as AiAssistResponse);
    } catch {
      onToast("error", "AI Gateway Error", "Could not reach /api/ai/assist.");
    } finally {
      setLoadingAi(false);
    }
  }

  async function handleVerifyGuardian() {
    if (!liveLead || !guardianName.trim()) return;
    setVerifyingGuardian(true);
    try {
      const res = await fetch(`/api/leads/${liveLead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          guardianConsentVerified: true,
          guardianName: guardianName.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast("error", "Verification Failed", data?.message ?? "Unable to update lead.");
        return;
      }
      onLeadUpdated({ ...liveLead, ...data.lead });
      onToast(
        "success",
        "DPDP Rule 10 Guardian Verified",
        "Remote calling unlocked for this minor lead."
      );
    } finally {
      setVerifyingGuardian(false);
    }
  }

  async function handleLogAndAdvance() {
    if (!liveLead || isLockedMinor) return;
    setLoggingCall(true);
    setCallActive(false);

    const durationSec = Math.max(callSeconds, 12);
    const nextStage = computeNextStage(liveLead.stage, disposition);
    const nextFollowupAt = computeFollowupIso(followupPreset);
    const callBody =
      note.trim() || `Power-Dialer call logged (${disposition}).`;

    try {
      const gwRes = await fetch("/api/gateway/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId: liveLead.id,
          channel: "CALL",
          body: callBody,
          metadata: {
            durationSec,
            disposition,
            powerDialer: true,
          },
        }),
      });
      const gwData = await gwRes.json();
      if (!gwRes.ok) {
        onToast(
          "error",
          `Call Blocked (${gwData.code ?? gwRes.status})`,
          gwData.message ?? "Gateway rejected call log."
        );
        return;
      }

      const patchRes = await fetch(`/api/leads/${liveLead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stage: nextStage,
          nextFollowupAt,
        }),
      });
      const patchData = await patchRes.json().catch(() => null);
      const updatedLead: SafeLeadRow = {
        ...liveLead,
        ...(patchData?.lead ?? gwData.lead ?? {}),
        interactionCount: (liveLead.interactionCount ?? 0) + 1,
      };
      onLeadUpdated(updatedLead);

      setCallsLogged((c) => c + 1);
      onToast(
        "success",
        `Logged Call • ${liveLead.fullName}`,
        `Disposition: ${disposition} • Stage: ${nextStage}`
      );
      advanceToNext();
    } catch {
      onToast("error", "Network Error", "Could not log call.");
    } finally {
      setLoggingCall(false);
    }
  }

  if (callableQueue.length === 0 || sessionDone || !liveLead) {
    return (
      <div className="flex-1 flex items-center justify-center p-6 bg-[#F8FAFC]">
        <div className="max-w-md w-full rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-sm space-y-4">
          <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
          <h2 className="text-xl font-bold text-slate-900">
            {callableQueue.length === 0
              ? "No Callable Leads in Queue"
              : "Focus Calling Session Complete"}
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Calls logged this session:{" "}
            <span className="font-mono font-bold text-emerald-700">
              {callsLogged}
            </span>
            . Erased &amp; withdrawn DPDP leads were skipped automatically.
          </p>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
          >
            Return to Cockpit View
          </button>
        </div>
      </div>
    );
  }

  const progressPct = Math.round(
    ((currentIdx + 1) / Math.max(callableQueue.length, 1)) * 100
  );
  const isBreached =
    liveLead.stage === "NEW_LEAD" &&
    !liveLead.firstContactedAt &&
    new Date(liveLead.slaDueAt).getTime() < Date.now();

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#F8FAFC] p-4 sm:p-6 gap-4 overflow-y-auto">
      {/* Top Focus Progress Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
              <PhoneCall className="w-3.5 h-3.5" />
              Power-Dialer Focus Queue
            </span>
            <span className="text-xs font-semibold text-slate-800">
              Session Progress: Lead{" "}
              <span className="font-mono font-bold text-indigo-700">
                {currentIdx + 1} of {callableQueue.length}
              </span>{" "}
              • Calls Logged Today:{" "}
              <span className="font-mono font-bold text-emerald-700">
                {callsLogged}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-3 text-[11px] text-slate-500">
            <span className="hidden md:inline font-mono">
              [Space] Start/End Timer • [Esc] Exit
            </span>
            <button
              type="button"
              onClick={advanceToNext}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" />
              Skip
            </button>
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 hover:bg-slate-800 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Exit
            </button>
          </div>
        </div>

        <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-emerald-500 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Main Split Focus Cards */}
      <div className="grid lg:grid-cols-12 gap-5 max-w-6xl w-full mx-auto">
        {/* Left Card: Masked Student Dossier + Latest 3 Messages + Gemini Brief */}
        <section
          {...antiExfiltrationHandlers}
          className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              {liveLead.isOnlineNow && (
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow-xs">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-200 animate-pulse" />
                    ● LIVE ONLINE • WARM
                  </span>
                  {liveLead.lastActivity && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-900 max-w-xs truncate">
                      <Zap className="w-3 h-3 text-emerald-600 shrink-0" />
                      <span className="truncate">{liveLead.lastActivity}</span>
                    </span>
                  )}
                </div>
              )}
              <h2 className="text-lg font-bold text-slate-900">
                {liveLead.fullName}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {liveLead.programInterest} • {liveLead.campusOrTrack} •{" "}
                {liveLead.sourceChannel}
              </p>
            </div>
            <div className="flex flex-col items-end gap-1">
              <span
                className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                  STAGE_BADGE_MAP[liveLead.stage]
                }`}
              >
                {liveLead.stage}
              </span>
              {isBreached && (
                <span className="inline-flex rounded bg-rose-100 border border-rose-200 px-2 py-0.5 text-[10px] font-bold text-rose-800 animate-pulse">
                  SLA BREACHED
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <p className="text-[10px] uppercase font-bold text-slate-400">
                Masked Phone
              </p>
              <p className="font-mono text-sm font-bold text-slate-900 mt-0.5">
                {liveLead.phoneMasked}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <p className="text-[10px] uppercase font-bold text-slate-400">
                Age &amp; DPDP Status
              </p>
              <p className="text-sm font-bold text-slate-900 mt-0.5">
                {liveLead.age} yrs{" "}
                {liveLead.isMinor ? (
                  <span className="text-amber-700 text-xs">(Minor &lt;18)</span>
                ) : (
                  <span className="text-emerald-700 text-xs">(Adult)</span>
                )}
              </p>
            </div>
          </div>

          {/* 1-Click Gemini 3-Bullet Brief */}
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3.5 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-indigo-900 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                Pre-Call AI Brief (Zero-PII)
              </span>
              {!aiBrief && (
                <button
                  type="button"
                  disabled={loadingAi}
                  onClick={() => void handleLoadAiBrief()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-[11px] font-semibold text-white disabled:opacity-60 cursor-pointer"
                >
                  {loadingAi && <Loader2 className="w-3 h-3 animate-spin" />}
                  Load Gemini 3-Bullet Brief
                </button>
              )}
            </div>

            {aiBrief && (
              <ul className="space-y-1 text-[11px] text-slate-800 leading-relaxed bg-white rounded-lg border border-indigo-100 p-2.5">
                <li>
                  <strong className="text-slate-900">Program:</strong>{" "}
                  {aiBrief.brief.targetProgram}
                </li>
                <li>
                  <strong className="text-slate-900">Blocker:</strong>{" "}
                  {aiBrief.brief.keyBlocker}
                </li>
                <li>
                  <strong className="text-slate-900">Next Step:</strong>{" "}
                  {aiBrief.brief.recommendedNextStep}
                </li>
              </ul>
            )}
          </div>

          {/* Latest 3 Timeline Messages */}
          <div className="space-y-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Latest 3 Timeline Interactions
            </h3>
            {loadingMsgs ? (
              <div className="py-4 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                Loading context...
              </div>
            ) : recentMsgs.length === 0 ? (
              <p className="text-xs text-slate-400 italic py-2">
                No prior interactions recorded yet.
              </p>
            ) : (
              <div className="space-y-2">
                {recentMsgs.map((msg) => (
                  <div
                    key={msg.id}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px]"
                  >
                    <div className="flex items-center justify-between text-[10px] text-slate-500 font-semibold mb-0.5">
                      <span>
                        {msg.channel} • {msg.direction}
                      </span>
                      <span className="font-mono">
                        {new Date(msg.createdAt).toLocaleString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <p className="text-slate-700 leading-relaxed line-clamp-2">
                      {msg.bodyRedacted}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Right Card: Softphone Dialer & Auto-Advance Controls */}
        <section className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between gap-4">
          {isLockedMinor ? (
            <div className="flex-1 flex flex-col justify-center rounded-xl border border-amber-300 bg-amber-50 p-5 space-y-4">
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-amber-950">
                    DPDP Rule 10 Minor (&lt;18) Remote Call Lock
                  </h3>
                  <p className="text-xs text-amber-900 mt-1 leading-relaxed">
                    Remote dialing is blocked until verifiable guardian consent
                    is recorded. Either verify consent below or skip to the next
                    callable lead.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <input
                  type="text"
                  value={guardianName}
                  onChange={(e) => setGuardianName(e.target.value)}
                  placeholder="Parent / Guardian Full Name"
                  className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={verifyingGuardian || !guardianName.trim()}
                    onClick={() => void handleVerifyGuardian()}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 px-3 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                  >
                    {verifyingGuardian && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    )}
                    Verify Guardian Consent
                  </button>
                  <button
                    type="button"
                    onClick={advanceToNext}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    Skip Locked Minor
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Large Dial Button & Timer */}
              {!callActive ? (
                <button
                  type="button"
                  onClick={() => setCallActive(true)}
                  className="w-full rounded-2xl bg-emerald-600 hover:bg-emerald-500 py-4 px-5 text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
                >
                  <PhoneCall className="w-5 h-5" />
                  Dial Masked Number (Server-Resolved)
                </button>
              ) : (
                <div className="rounded-2xl border-2 border-emerald-400 bg-emerald-50 px-5 py-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden="true"
                        className="inline-flex items-end gap-[3px] h-6"
                      >
                        {[0, 150, 300, 450].map((delay) => (
                          <span
                            key={delay}
                            className="vaultedu-eq-bar w-[3.5px] h-full rounded-full bg-emerald-600"
                            style={{
                              animationDelay: `${delay}ms`,
                              animationPlayState: callMuted
                                ? "paused"
                                : "running",
                            }}
                          />
                        ))}
                      </span>
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                          Live Call Connected
                        </p>
                        <p className="font-mono text-2xl font-bold text-emerald-950">
                          {formatTimer(callSeconds)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setCallMuted((m) => !m)}
                        title={callMuted ? "Unmute" : "Mute"}
                        className={`p-2.5 rounded-xl border cursor-pointer ${
                          callMuted
                            ? "bg-amber-100 border-amber-300 text-amber-900"
                            : "bg-white border-emerald-200 text-emerald-800"
                        }`}
                      >
                        {callMuted ? (
                          <MicOff className="w-4 h-4" />
                        ) : (
                          <Mic className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setCallActive(false)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 px-3.5 py-2.5 text-xs font-bold text-white cursor-pointer"
                      >
                        <PhoneOff className="w-4 h-4" />
                        End
                      </button>
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-white/80 border border-emerald-300 px-2.5 py-1 text-[10px] font-semibold text-emerald-900">
                    <ShieldCheck className="w-3 h-3 text-emerald-600 shrink-0" />
                    Simulated Audio Leg • Real Server AES-256, DPDP &amp;
                    SHA-256 Pipeline
                  </div>
                </div>
              )}

              {/* 1-Click Disposition Chips */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  1-Click Call Disposition
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {DISPOSITIONS.map((chip) => {
                    const active = disposition === chip;
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setDisposition(chip)}
                        className={`px-3 py-1.5 rounded-full border text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? "bg-indigo-600 text-white border-indigo-600"
                            : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        {chip}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quick Follow-Up Chips */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                  <CalendarClock className="w-3.5 h-3.5 text-indigo-600" />
                  Next Follow-Up Slot
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: "2H", label: "+2 hrs" },
                      { id: "TOMORROW_11", label: "Tomorrow 11 AM" },
                      { id: "3D", label: "+3 Days" },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setFollowupPreset(p.id)}
                      className={`rounded-xl border py-2 px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                        followupPreset === p.id
                          ? "bg-slate-900 text-white border-slate-900"
                          : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Optional 1-line note */}
              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Optional 1-Line Call Note (Auto-Scrubbed)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Asked about merit scholarship slab and weekend tour..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                />
              </div>

              {/* Primary Log & Auto-Advance CTA */}
              <button
                type="button"
                disabled={loggingCall}
                onClick={() => void handleLogAndAdvance()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-indigo-600 hover:bg-indigo-500 py-3.5 px-5 text-sm font-bold text-white shadow-sm disabled:opacity-60 transition-colors cursor-pointer"
              >
                {loggingCall ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                Log Call &amp; Auto-Advance to Next Student
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
