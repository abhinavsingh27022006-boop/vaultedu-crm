"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CalendarClock,
  Kanban,
  LayoutGrid,
  Loader2,
  PhoneCall,
  X,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PerimeterBlockedScreen } from "@/components/PerimeterBlockedScreen";
import { useAntiExfiltrationGuard } from "@/components/ForensicWatermark";
import { useToast } from "@/components/ToastProvider";
import { LeadQueuePane } from "@/components/cockpit/LeadQueuePane";
import { TimelineComposerPane } from "@/components/cockpit/TimelineComposerPane";
import { DossierInspectorPane } from "@/components/cockpit/DossierInspectorPane";
import { KanbanPipelineBoard } from "@/components/cockpit/KanbanPipelineBoard";
import { PowerDialerModal } from "@/components/cockpit/PowerDialerModal";
import { ScheduleAgendaView } from "@/components/cockpit/ScheduleAgendaView";
import { ScheduleMeetingModal } from "@/components/cockpit/ScheduleMeetingModal";
import { VideoRoomModal } from "@/components/cockpit/VideoRoomModal";
import { ZeroTrustProofModal } from "@/components/cockpit/ZeroTrustProofModal";
import { InboundSimulatorModal } from "@/components/cockpit/InboundSimulatorModal";
import { QuickCaptureModal } from "@/components/cockpit/QuickCaptureModal";
import type {
  BlockedState,
  ChannelType,
  InsertedDraftPayload,
  InteractionItem,
  LastAuditEntry,
  MeetingDispatchNotifications,
  PerimeterInfo,
  PipelineStage,
  SafeLeadRow,
  SafeUser,
  ScheduledMeetingItem,
} from "@/components/cockpit/types";

type WorkspaceViewMode = "cockpit" | "kanban" | "schedule" | "dialer";

interface LeadDetailCacheEntry {
  lead: SafeLeadRow;
  rawLeadPayload: Record<string, unknown> | null;
  interactions: InteractionItem[];
  lastAuditEntry: LastAuditEntry | null;
  auditLogged: boolean;
}

const DETAIL_REQUEST_TIMEOUT_MS = 10_000;

function getIstDateKey(d: Date): string {
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export default function DashboardPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<SafeUser | null>(null);
  const [perimeter, setPerimeter] = useState<PerimeterInfo | null>(null);
  const [blocked, setBlocked] = useState<BlockedState | null>(null);

  const [leads, setLeads] = useState<SafeLeadRow[]>([]);
  const [totalLeads, setTotalLeads] = useState(0);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [selectedLead, setSelectedLead] = useState<SafeLeadRow | null>(null);
  const [interactions, setInteractions] = useState<InteractionItem[]>([]);
  const [loadingDossier, setLoadingDossier] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [auditLogged, setAuditLogged] = useState(false);
  const [lastAuditEntry, setLastAuditEntry] = useState<LastAuditEntry | null>(
    null
  );
  const [rawLeadPayload, setRawLeadPayload] = useState<Record<
    string,
    unknown
  > | null>(null);
  const [zeroTrustOpen, setZeroTrustOpen] = useState(false);
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>("cockpit");

  const [inboundSimOpen, setInboundSimOpen] = useState(false);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [insertedDraft, setInsertedDraft] =
    useState<InsertedDraftPayload | null>(null);
  const [switchChannelRequest, setSwitchChannelRequest] = useState<{
    nonce: number;
    channel: ChannelType;
  } | null>(null);
  const [videoModal, setVideoModal] = useState<{
    open: boolean;
    joinUrl: string;
    roomId: string;
  }>({ open: false, joinUrl: "", roomId: "" });

  // Meetings & Schedule Planner state
  const [meetings, setMeetings] = useState<ScheduledMeetingItem[]>([]);
  const [loadingMeetings, setLoadingMeetings] = useState(false);
  const [scheduleModal, setScheduleModal] = useState<{
    open: boolean;
    lead: SafeLeadRow | null;
  }>({ open: false, lead: null });

  // Interactive Warm-Lead Online Toast Banner
  const [warmLeadAlert, setWarmLeadAlert] = useState<{
    leadId: string;
    fullName: string;
    lastActivity: string;
  } | null>(null);

  const latestTimestampRef = useRef<string | null>(null);
  const prevOnlineIdsRef = useRef<Set<string>>(new Set());
  const seededOnlineIdsRef = useRef(false);
  const selectedLeadIdRef = useRef<string | null>(null);
  const leadsRef = useRef<SafeLeadRow[]>([]);
  const detailReqSeqRef = useRef(0);
  const detailLoadedLeadIdRef = useRef<string | null>(null);
  const detailCacheRef = useRef<Map<string, LeadDetailCacheEntry>>(new Map());
  const detailAbortRef = useRef<AbortController | null>(null);
  const loadingDossierRef = useRef(false);
  const queueInFlightRef = useRef(false);
  const meetingsInFlightRef = useRef(false);
  const initialMeetingsStartedRef = useRef(false);

  const patchCachedLead = useCallback(
    (leadId: string, updater: (lead: SafeLeadRow) => SafeLeadRow) => {
      const existing = detailCacheRef.current.get(leadId);
      if (!existing) return;
      detailCacheRef.current.set(leadId, {
        ...existing,
        lead: updater(existing.lead),
      });
    },
    []
  );

  useEffect(() => {
    selectedLeadIdRef.current = selectedLeadId;
  }, [selectedLeadId]);

  useEffect(() => {
    leadsRef.current = leads;
  }, [leads]);

  useEffect(() => {
    loadingDossierRef.current = loadingDossier;
  }, [loadingDossier]);

  useEffect(() => {
    return () => {
      detailReqSeqRef.current += 1;
      detailAbortRef.current?.abort();
      detailAbortRef.current = null;
    };
  }, []);

  const handleBlockedAction = useCallback(
    (msg: string) => {
      showToast({
        tone: "warning",
        title: "Zero-Trust Anti-Exfiltration Guard",
        description: msg,
      });
    },
    [showToast]
  );

  const antiExfiltrationHandlers = useAntiExfiltrationGuard(
    handleBlockedAction,
    {
      leadId: selectedLeadId ?? undefined,
    }
  );

  const loadMeetings = useCallback(async (showSpinner = false) => {
    if (meetingsInFlightRef.current) return;
    meetingsInFlightRef.current = true;
    if (showSpinner) setLoadingMeetings(true);
    try {
      const res = await fetch("/api/meetings", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.meetings)) {
        setMeetings(data.meetings as ScheduledMeetingItem[]);
      }
    } catch {
      // Ignore transient meeting fetch errors
    } finally {
      meetingsInFlightRef.current = false;
      if (showSpinner) setLoadingMeetings(false);
    }
  }, []);

  const maybeStartInitialMeetings = useCallback(() => {
    if (initialMeetingsStartedRef.current) return;
    initialMeetingsStartedRef.current = true;
    void loadMeetings(true);
  }, [loadMeetings]);

  const loadDossier = useCallback(
    async (leadId: string, summaryOverride?: SafeLeadRow) => {
      const seq = ++detailReqSeqRef.current;
      detailAbortRef.current?.abort();
      detailAbortRef.current = null;

      const isSwitchingLead = selectedLeadIdRef.current !== leadId;
      const cached = detailCacheRef.current.get(leadId) ?? null;
      const hasCachedData = Boolean(cached);
      const summary =
        summaryOverride ??
        leadsRef.current.find((row) => row.id === leadId) ??
        null;

      selectedLeadIdRef.current = leadId;
      setSelectedLeadId(leadId);
      setDetailError(null);

      if (cached) {
        // Instant 0ms paint from client cache; refresh silently in the background.
        loadingDossierRef.current = false;
        setLoadingDossier(false);
        setSelectedLead(cached.lead);
        setRawLeadPayload(cached.rawLeadPayload);
        setInteractions(cached.interactions);
        setLastAuditEntry(cached.lastAuditEntry);
        setAuditLogged(cached.auditLogged);
        detailLoadedLeadIdRef.current = leadId;
        latestTimestampRef.current =
          cached.interactions.length > 0
            ? cached.interactions[cached.interactions.length - 1].createdAt
            : null;
      } else {
        loadingDossierRef.current = true;
        setLoadingDossier(true);
        setAuditLogged(false);

        // Immediately render clicked lead summary so center/right panes never stick on "Select a Student Lead"
        if (summary) {
          setSelectedLead((prev) =>
            !isSwitchingLead && prev?.id === leadId ? prev : summary
          );
        } else if (isSwitchingLead) {
          setSelectedLead(null);
        }

        if (isSwitchingLead) {
          latestTimestampRef.current = null;
          detailLoadedLeadIdRef.current = null;
          setInteractions([]);
          setRawLeadPayload(null);
          setLastAuditEntry(null);
        }
      }

      const retryDelays = hasCachedData ? [] : [350, 800];
      try {
        for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
          if (detailReqSeqRef.current !== seq) return;
          const controller = new AbortController();
          detailAbortRef.current = controller;
          let timedOut = false;
          const timeoutId = setTimeout(() => {
            timedOut = true;
            controller.abort();
          }, DETAIL_REQUEST_TIMEOUT_MS);

          try {
            const res = await fetch(`/api/leads/${leadId}`, {
              cache: "no-store",
              signal: controller.signal,
            });
            clearTimeout(timeoutId);
            if (detailReqSeqRef.current !== seq) return;

            let data: Record<string, unknown> | null = null;
            try {
              data = (await res.json()) as Record<string, unknown>;
            } catch {
              data = null;
            }

            if (res.status === 401) {
              router.push("/login");
              return;
            }
            if (
              res.status === 403 &&
              data &&
              (data.code === "BLOCKED_IP" || data.code === "BLOCKED_DEVICE")
            ) {
              setBlocked({
                code: data.code as "BLOCKED_IP" | "BLOCKED_DEVICE",
                detectedIp: String(data.detectedIp ?? "unknown"),
                deviceStatus:
                  typeof data.deviceStatus === "string"
                    ? data.deviceStatus
                    : undefined,
                isSimulatedHomeIp: Boolean(data.isSimulatedHomeIp),
                message:
                  typeof data.message === "string" ? data.message : undefined,
              });
              loadingDossierRef.current = false;
              setLoadingDossier(false);
              return;
            }

            if (res.ok && data && data.lead) {
              const fullLead: SafeLeadRow = {
                ...(data.lead as SafeLeadRow),
                assignedTo:
                  (data.assignedTo as SafeLeadRow["assignedTo"]) ?? null,
              };
              const list: InteractionItem[] = Array.isArray(data.interactions)
                ? (data.interactions as InteractionItem[])
                : [];
              const nextRawPayload = (data.lead ?? null) as Record<
                string,
                unknown
              > | null;
              const nextAuditEntry = (data.lastAuditEntry ??
                null) as LastAuditEntry | null;
              const nextAuditLogged = Boolean(data.auditLogged);

              detailCacheRef.current.set(leadId, {
                lead: fullLead,
                rawLeadPayload: nextRawPayload,
                interactions: list,
                lastAuditEntry: nextAuditEntry,
                auditLogged: nextAuditLogged,
              });

              setSelectedLead(fullLead);
              setRawLeadPayload(nextRawPayload);
              setLastAuditEntry(nextAuditEntry);
              setInteractions(list);
              setAuditLogged(nextAuditLogged);
              setDetailError(null);
              detailLoadedLeadIdRef.current = leadId;
              latestTimestampRef.current =
                list.length > 0 ? list[list.length - 1].createdAt : null;
              loadingDossierRef.current = false;
              setLoadingDossier(false);
              return;
            }

            if (res.status >= 400 && res.status < 500) {
              detailCacheRef.current.delete(leadId);
              const msg =
                typeof data?.message === "string"
                  ? data.message
                  : `Access denied (HTTP ${res.status}).`;
              setDetailError(msg);
              showToast({
                tone: "error",
                title: "Unable to open dossier",
                description: msg,
              });
              loadingDossierRef.current = false;
              setLoadingDossier(false);
              return;
            }

            if (attempt < retryDelays.length) {
              await sleep(retryDelays[attempt]);
              continue;
            }

            if (!hasCachedData) {
              const errMsg =
                typeof data?.message === "string"
                  ? data.message
                  : `Server temporarily busy (HTTP ${res.status}).`;
              setDetailError(errMsg);
              showToast({
                tone: "error",
                title: "Could not load timeline",
                description: errMsg,
              });
            }
            loadingDossierRef.current = false;
            setLoadingDossier(false);
            return;
          } catch {
            clearTimeout(timeoutId);
            if (detailReqSeqRef.current !== seq) return;

            if (timedOut) {
              if (!hasCachedData) {
                const timeoutMsg = "Timeline took too long — Click to Retry";
                setDetailError(timeoutMsg);
                showToast({
                  tone: "error",
                  title: "Timeline request timed out",
                  description: timeoutMsg,
                });
              }
              loadingDossierRef.current = false;
              setLoadingDossier(false);
              return;
            }

            if (attempt < retryDelays.length) {
              await sleep(retryDelays[attempt]);
              continue;
            }
            if (!hasCachedData) {
              const errMsg =
                "Network error while loading timeline. Click below to retry.";
              setDetailError(errMsg);
              showToast({
                tone: "error",
                title: "Could not load timeline",
                description: errMsg,
              });
            }
            loadingDossierRef.current = false;
            setLoadingDossier(false);
            return;
          }
        }
      } finally {
        if (detailReqSeqRef.current === seq) {
          detailAbortRef.current = null;
          maybeStartInitialMeetings();
        }
      }
    },
    [maybeStartInitialMeetings, router, showToast]
  );

  const refreshQueueSilent = useCallback(async () => {
    if (queueInFlightRef.current || loadingDossierRef.current) return;
    queueInFlightRef.current = true;
    try {
      const res = await fetch("/api/leads?limit=25", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const rows: SafeLeadRow[] = data.leads ?? [];
      leadsRef.current = rows;
      setLeads(rows);
      setTotalLeads(data.total ?? rows.length);

      // Sync live presence fields into cached and currently selected dossiers without wiping detail state
      for (const fresh of rows) {
        patchCachedLead(fresh.id, (prev) => ({
          ...prev,
          isOnlineNow: fresh.isOnlineNow,
          lastOnlineAt: fresh.lastOnlineAt,
          lastActivity: fresh.lastActivity,
          allowLiveEmail: fresh.allowLiveEmail,
          hasStudentAccount: fresh.hasStudentAccount,
          interactionCount: fresh.interactionCount,
        }));
      }

      const currentSelectedId = selectedLeadIdRef.current;
      if (currentSelectedId) {
        const fresh = rows.find((r) => r.id === currentSelectedId);
        if (fresh) {
          setSelectedLead((prev) =>
            prev && prev.id === currentSelectedId
              ? {
                  ...prev,
                  isOnlineNow: fresh.isOnlineNow,
                  lastOnlineAt: fresh.lastOnlineAt,
                  lastActivity: fresh.lastActivity,
                  allowLiveEmail: fresh.allowLiveEmail,
                  hasStudentAccount: fresh.hasStudentAccount,
                  interactionCount: fresh.interactionCount,
                }
              : prev
          );
        }
      }

      // Detect newly-online warm leads
      const currentOnlineIds = new Set(
        rows.filter((r) => Boolean(r.isOnlineNow)).map((r) => r.id)
      );
      if (seededOnlineIdsRef.current) {
        const newlyOnline = rows.find(
          (r) => r.isOnlineNow && !prevOnlineIdsRef.current.has(r.id)
        );
        if (newlyOnline) {
          setWarmLeadAlert({
            leadId: newlyOnline.id,
            fullName: newlyOnline.fullName,
            lastActivity:
              newlyOnline.lastActivity ?? "Active on Admissions Portal",
          });
        }
      }
      prevOnlineIdsRef.current = currentOnlineIds;
      seededOnlineIdsRef.current = true;
    } catch {
      // Ignore transient poll errors
    } finally {
      queueInFlightRef.current = false;
    }
  }, [patchCachedLead]);

  const loadWorkspace = useCallback(
    async (preferLeadId?: string) => {
      setLoading(true);
      setBlocked(null);
      initialMeetingsStartedRef.current = false;

      try {
        const meRes = await fetch("/api/auth/me", { cache: "no-store" });
        if (meRes.status === 401) {
          router.push("/login");
          return;
        }
        const meData = await meRes.json();
        setUser(meData.user);
        setPerimeter(meData.perimeter);

        const leadsRes = await fetch("/api/leads?limit=25", {
          cache: "no-store",
        });
        if (leadsRes.status === 401) {
          router.push("/login");
          return;
        }
        const leadsData = await leadsRes.json();

        if (
          leadsRes.status === 403 &&
          (leadsData.code === "BLOCKED_IP" ||
            leadsData.code === "BLOCKED_DEVICE")
        ) {
          setBlocked({
            code: leadsData.code,
            detectedIp:
              leadsData.detectedIp ?? meData.perimeter?.detectedIp ?? "unknown",
            deviceStatus:
              leadsData.deviceStatus ?? meData.perimeter?.deviceStatus,
            isSimulatedHomeIp:
              leadsData.isSimulatedHomeIp ??
              meData.perimeter?.isSimulatedHomeIp,
            message: leadsData.message,
          });
          setLoading(false);
          return;
        }

        if (leadsRes.ok) {
          const rows: SafeLeadRow[] = leadsData.leads ?? [];
          leadsRef.current = rows;
          setLeads(rows);
          setTotalLeads(leadsData.total ?? rows.length);

          // Seed initial online IDs so already-online students don't spam toast on load
          prevOnlineIdsRef.current = new Set(
            rows.filter((r) => Boolean(r.isOnlineNow)).map((r) => r.id)
          );
          seededOnlineIdsRef.current = true;

          const currentSelectedId = selectedLeadIdRef.current;
          const targetId =
            preferLeadId ??
            (currentSelectedId && rows.some((r) => r.id === currentSelectedId)
              ? currentSelectedId
              : rows[0]?.id ?? null);

          if (targetId) {
            const targetSummary = rows.find((r) => r.id === targetId);
            void loadDossier(targetId, targetSummary);
          } else {
            detailReqSeqRef.current += 1;
            detailAbortRef.current?.abort();
            detailAbortRef.current = null;
            detailLoadedLeadIdRef.current = null;
            selectedLeadIdRef.current = null;
            setSelectedLeadId(null);
            setSelectedLead(null);
            setInteractions([]);
            setDetailError(null);
            maybeStartInitialMeetings();
          }
        }
      } catch {
        showToast({
          tone: "error",
          title: "Gateway Error",
          description: "Failed to reach VaultEdu security gateway.",
        });
      } finally {
        setLoading(false);
      }
    },
    [loadDossier, maybeStartInitialMeetings, router, showToast]
  );

  useEffect(() => {
    void loadWorkspace();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Silent 5-second live queue sync (pauses when tab is hidden or dossier is loading; detects newly-online warm leads)
  useEffect(() => {
    if (blocked || loading) return;

    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      if (loadingDossierRef.current) return;
      void refreshQueueSilent();
    }, 5000);

    return () => clearInterval(timer);
  }, [blocked, loading, refreshQueueSilent]);

  // Silent 30-second meetings sync
  useEffect(() => {
    if (blocked || loading) return;
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      void loadMeetings(false);
    }, 30_000);
    return () => clearInterval(timer);
  }, [blocked, loading, loadMeetings]);

  // Live 4-second polling via /api/leads/[id]/interactions (ZERO VIEW_PROFILE audit spam)
  useEffect(() => {
    if (!selectedLeadId || blocked) return;

    let active = true;
    let inFlight = false;
    const pollLeadId = selectedLeadId;

    const timer = setInterval(async () => {
      if (!active || inFlight || loadingDossierRef.current) return;
      // Avoid competing with initial dossier load or retrying state
      if (detailLoadedLeadIdRef.current !== pollLeadId) return;
      if (typeof document !== "undefined" && document.hidden) return;
      inFlight = true;
      try {
        const afterParam = latestTimestampRef.current
          ? `?after=${encodeURIComponent(latestTimestampRef.current)}`
          : "";
        const res = await fetch(
          `/api/leads/${pollLeadId}/interactions${afterParam}`,
          { cache: "no-store" }
        );
        if (!active || !res.ok) return;
        const data = await res.json();
        if (!active || selectedLeadIdRef.current !== pollLeadId) return;
        const incoming: InteractionItem[] = data.interactions ?? [];
        if (incoming.length > 0) {
          setInteractions((prev) => {
            const existingIds = new Set(prev.map((p) => p.id));
            const uniqueNew = incoming.filter((i) => !existingIds.has(i.id));
            if (uniqueNew.length === 0) return prev;
            const merged = [...prev, ...uniqueNew];
            latestTimestampRef.current =
              merged[merged.length - 1]?.createdAt ?? latestTimestampRef.current;
            const cached = detailCacheRef.current.get(pollLeadId);
            if (cached) {
              detailCacheRef.current.set(pollLeadId, {
                ...cached,
                interactions: merged,
              });
            }
            return merged;
          });
        }
        if (data.leadStage) {
          const applyStagePatch = (prev: SafeLeadRow): SafeLeadRow => ({
            ...prev,
            stage: data.leadStage,
            consentStatus: data.consentStatus ?? prev.consentStatus,
            guardianConsentVerified:
              typeof data.guardianConsentVerified === "boolean"
                ? data.guardianConsentVerified
                : prev.guardianConsentVerified,
          });
          patchCachedLead(pollLeadId, applyStagePatch);
          setSelectedLead((prev) =>
            prev && prev.id === pollLeadId ? applyStagePatch(prev) : prev
          );
        }
      } catch {
        // Ignore transient poll hiccups
      } finally {
        inFlight = false;
      }
    }, 4000);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [selectedLeadId, blocked, patchCachedLead]);

  const handleKanbanStageMove = useCallback(
    async (
      leadId: string,
      previousStage: PipelineStage,
      nextStage: PipelineStage
    ) => {
      // Optimistic update
      setLeads((prev) =>
        prev.map((row) =>
          row.id === leadId ? { ...row, stage: nextStage } : row
        )
      );
      setSelectedLead((prev) =>
        prev && prev.id === leadId ? { ...prev, stage: nextStage } : prev
      );
      patchCachedLead(leadId, (prev) => ({ ...prev, stage: nextStage }));

      try {
        const res = await fetch(`/api/leads/${leadId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ stage: nextStage }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.message ?? `HTTP ${res.status}`);
        }
        setLeads((prev) =>
          prev.map((row) =>
            row.id === leadId ? { ...row, ...data.lead } : row
          )
        );
        setSelectedLead((prev) =>
          prev && prev.id === leadId ? { ...prev, ...data.lead } : prev
        );
        patchCachedLead(leadId, (prev) => ({ ...prev, ...data.lead }));
        showToast({
          tone: "success",
          title: `Stage Updated → ${nextStage}`,
          description: "UPDATE_STAGE logged & SHA-256 chained.",
        });
      } catch (err) {
        // Rollback on rejection
        setLeads((prev) =>
          prev.map((row) =>
            row.id === leadId ? { ...row, stage: previousStage } : row
          )
        );
        setSelectedLead((prev) =>
          prev && prev.id === leadId ? { ...prev, stage: previousStage } : prev
        );
        patchCachedLead(leadId, (prev) => ({ ...prev, stage: previousStage }));
        showToast({
          tone: "error",
          title: "Stage Move Rejected",
          description:
            err instanceof Error
              ? err.message
              : "Rolled back to previous stage.",
        });
      }
    },
    [patchCachedLead, showToast]
  );

  const todayMeetingsCount = useMemo(() => {
    const todayIst = getIstDateKey(new Date());
    return meetings.filter(
      (m) =>
        m.status === "SCHEDULED" &&
        getIstDateKey(new Date(m.scheduledAt)) === todayIst
    ).length;
  }, [meetings]);

  const nextUpcomingToday = useMemo(() => {
    const nowMs = Date.now();
    const todayIst = getIstDateKey(new Date(nowMs));
    return (
      meetings
        .filter((m) => {
          if (m.status !== "SCHEDULED") return false;
          const start = new Date(m.scheduledAt);
          if (getIstDateKey(start) !== todayIst) return false;
          return start.getTime() + m.durationMins * 60_000 >= nowMs;
        })
        .sort(
          (a, b) =>
            new Date(a.scheduledAt).getTime() -
            new Date(b.scheduledAt).getTime()
        )[0] ?? null
    );
  }, [meetings]);

  const handleMeetingScheduled = useCallback(
    async (
      meeting: ScheduledMeetingItem,
      notifications: MeetingDispatchNotifications
    ) => {
      const emailDesc =
        notifications.emailDeliveryMode === "LIVE_SMTP_GMAIL"
          ? "Real SMTP Email + .ics Sent (Masked)"
          : `Email + .ics (${notifications.emailDeliveryMode})`;
      showToast({
        tone: "success",
        title: `Scheduled: ${meeting.title}`,
        description: `${emailDesc} • Portal Pop-Up Card Sent • WhatsApp Receipt Logged`,
      });
      await loadMeetings(false);
      await refreshQueueSilent();
      if (meeting.leadId === selectedLeadIdRef.current) {
        try {
          const res = await fetch(
            `/api/leads/${meeting.leadId}/interactions`,
            { cache: "no-store" }
          );
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data.interactions)) {
              setInteractions(data.interactions);
              const cached = detailCacheRef.current.get(meeting.leadId);
              if (cached) {
                detailCacheRef.current.set(meeting.leadId, {
                  ...cached,
                  interactions: data.interactions as InteractionItem[],
                });
              }
              latestTimestampRef.current =
                data.interactions[data.interactions.length - 1]?.createdAt ??
                latestTimestampRef.current;
            }
          }
        } catch {
          // Next 5s queue poll / 4s timeline poll will catch up
        }
      }
    },
    [loadMeetings, refreshQueueSilent, showToast]
  );

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] text-slate-600 gap-2.5">
        <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
        <span className="text-sm font-medium">
          Verifying zero-trust office perimeter...
        </span>
      </div>
    );
  }

  if (blocked) {
    return (
      <PerimeterBlockedScreen
        code={blocked.code}
        detectedIp={blocked.detectedIp}
        deviceStatus={blocked.deviceStatus}
        isSimulatedHomeIp={blocked.isSimulatedHomeIp}
        message={blocked.message}
        onResolved={() => void loadWorkspace()}
        onLogout={() => void handleLogout()}
      />
    );
  }

  if (!user || !perimeter) {
    return null;
  }

  return (
    <AppShell
      user={user}
      perimeter={perimeter}
      lockViewport={viewMode === "cockpit"}
      onSimulateHomeIp={() => loadWorkspace()}
      onPerimeterRevoked={setBlocked}
    >
      <div
        className={`flex-1 min-h-0 flex flex-col max-w-[1600px] w-full mx-auto overflow-x-hidden ${
          viewMode === "cockpit" ? "lg:overflow-hidden" : ""
        }`}
      >
        {/* Interactive Warm-Lead Online Now Floating Banner */}
        {warmLeadAlert && (
          <div className="fixed top-20 right-4 z-50 max-w-md w-[calc(100vw-2rem)] rounded-2xl border-2 border-emerald-400 bg-gradient-to-r from-emerald-50 via-white to-teal-50 p-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="p-2 rounded-xl bg-emerald-600 text-white shrink-0 shadow-xs">
                  <Zap className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    Warm Lead Online Now: {warmLeadAlert.fullName}
                  </p>
                  <p className="text-[11px] text-emerald-800 mt-0.5 truncate">
                    {warmLeadAlert.lastActivity}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWarmLeadAlert(null)}
                className="p-0.5 text-emerald-700 hover:text-emerald-950 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  const targetId = warmLeadAlert.leadId;
                  setWarmLeadAlert(null);
                  setViewMode("cockpit");
                  void loadDossier(targetId);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                Open Now
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Workspace Mode Switcher Bar */}
        <div className="bg-white border-b border-slate-200 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0 min-w-0">
          <div className="inline-flex items-center gap-0.5 rounded-xl bg-slate-100 p-0.5 flex-wrap min-w-0">
            <button
              type="button"
              onClick={() => setViewMode("cockpit")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                viewMode === "cockpit"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Cockpit View
            </button>
            <button
              type="button"
              onClick={() => setViewMode("kanban")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                viewMode === "kanban"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Kanban className="w-3.5 h-3.5" />
              Kanban Pipeline
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode("schedule");
                void loadMeetings(false);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                viewMode === "schedule"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-slate-600 hover:text-indigo-700"
              }`}
            >
              <CalendarClock className="w-3.5 h-3.5" />
              My Schedule ({todayMeetingsCount})
            </button>
            <button
              type="button"
              onClick={() => setViewMode("dialer")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                viewMode === "dialer"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "text-slate-600 hover:text-emerald-700"
              }`}
            >
              <PhoneCall className="w-3.5 h-3.5" />
              Power-Dialer Mode
            </button>
          </div>

          <div className="flex items-center gap-2 min-w-0">
            {nextUpcomingToday && (
              <button
                type="button"
                onClick={() => setViewMode("schedule")}
                className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 text-[11px] font-semibold text-indigo-800 transition-colors cursor-pointer min-w-0 max-w-[260px] xl:max-w-[360px]"
              >
                <CalendarClock className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span className="truncate">
                  Next Meet:{" "}
                  {new Date(nextUpcomingToday.scheduledAt).toLocaleTimeString(
                    "en-IN",
                    {
                      hour: "numeric",
                      minute: "2-digit",
                      hour12: true,
                      timeZone: "Asia/Kolkata",
                    }
                  )}{" "}
                  • {nextUpcomingToday.lead.fullName} (
                  {nextUpcomingToday.channel === "VIDEO"
                    ? "Video"
                    : nextUpcomingToday.channel === "CALL"
                      ? "Call"
                      : "Walk-In"}
                  )
                </span>
              </button>
            )}

            <span className="text-[11px] font-mono text-slate-500 hidden sm:inline shrink-0 whitespace-nowrap">
              Queue loaded: {leads.length} / {totalLeads} masked lead(s)
            </span>
          </div>
        </div>

        {viewMode === "kanban" ? (
          <KanbanPipelineBoard
            leads={leads}
            antiExfiltrationHandlers={antiExfiltrationHandlers}
            onStageMoved={handleKanbanStageMove}
            onOpenInCockpit={(id) => {
              setViewMode("cockpit");
              void loadDossier(id);
            }}
          />
        ) : viewMode === "schedule" ? (
          <ScheduleAgendaView
            meetings={meetings}
            loading={loadingMeetings}
            onOpenNewSchedule={() =>
              setScheduleModal({ open: true, lead: null })
            }
            onOpenVideoRoom={(joinUrl, roomId) =>
              setVideoModal({ open: true, joinUrl, roomId })
            }
            onOpenDossier={(leadId) => {
              setViewMode("cockpit");
              void loadDossier(leadId);
            }}
            onMeetingChanged={() => loadMeetings(false)}
            onToast={(tone, title, description) =>
              showToast({ tone, title, description })
            }
          />
        ) : viewMode === "dialer" ? (
          <PowerDialerModal
            leads={leads}
            antiExfiltrationHandlers={antiExfiltrationHandlers}
            onExit={() => setViewMode("cockpit")}
            onLeadUpdated={(updated) => {
              setLeads((prev) =>
                prev.map((row) =>
                  row.id === updated.id ? { ...row, ...updated } : row
                )
              );
              setSelectedLead((prev) =>
                prev && prev.id === updated.id ? { ...prev, ...updated } : prev
              );
              patchCachedLead(updated.id, (prev) => ({ ...prev, ...updated }));
            }}
            onToast={(tone, title, description) =>
              showToast({ tone, title, description })
            }
          />
        ) : (
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-x-hidden">
            <LeadQueuePane
              leads={leads}
              totalLeads={totalLeads}
              selectedLeadId={selectedLeadId}
              onSelectLead={(id) => void loadDossier(id)}
              onOpenCapture={() => setCaptureOpen(true)}
            />

            <TimelineComposerPane
              lead={selectedLead}
              interactions={interactions}
              loadingDossier={loadingDossier}
              detailError={detailError}
              onRetryDetail={() => {
                if (selectedLeadIdRef.current) {
                  void loadDossier(selectedLeadIdRef.current);
                }
              }}
              insertedDraft={insertedDraft}
              switchChannelRequest={switchChannelRequest}
              antiExfiltrationHandlers={antiExfiltrationHandlers}
              onOpenInboundSim={() => setInboundSimOpen(true)}
              onOpenVideoRoom={(joinUrl, roomId) =>
                setVideoModal({ open: true, joinUrl, roomId })
              }
              onOutboundSent={(
                newInteraction,
                updatedLead,
                provider,
                webChatInviteSent,
                emailDeliveryMode
              ) => {
                setInteractions((prev) => {
                  if (prev.some((p) => p.id === newInteraction.id)) return prev;
                  latestTimestampRef.current = newInteraction.createdAt;
                  const merged = [...prev, newInteraction];
                  const cached = detailCacheRef.current.get(updatedLead.id);
                  if (cached) {
                    detailCacheRef.current.set(updatedLead.id, {
                      ...cached,
                      lead: { ...cached.lead, ...updatedLead },
                      interactions: merged,
                    });
                  }
                  return merged;
                });
                setSelectedLead((prev) =>
                  prev ? { ...prev, ...updatedLead } : updatedLead
                );
                patchCachedLead(updatedLead.id, (prev) => ({
                  ...prev,
                  ...updatedLead,
                }));
                setLeads((prev) =>
                  prev.map((row) =>
                    row.id === updatedLead.id
                      ? {
                          ...row,
                          ...updatedLead,
                          interactionCount: (row.interactionCount ?? 0) + 1,
                        }
                      : row
                  )
                );
                const isLiveSmtp = emailDeliveryMode === "LIVE_SMTP_GMAIL";
                showToast({
                  tone: "success",
                  title: webChatInviteSent
                    ? `Video Room Started + Invite Pushed to /widget`
                    : isLiveSmtp
                      ? `Delivered to Real Inbox (Masked)`
                      : `Dispatched via ${provider}`,
                  description: webChatInviteSent
                    ? "Live Video Counselling Invite Card landed inside the Student Web Chat."
                    : isLiveSmtp
                      ? "Sent via Gmail SMTP Gateway while email stayed masked to staff."
                      : `Channel ${newInteraction.channel} logged & audited.`,
                });
              }}
              onError={(title, message) =>
                showToast({ tone: "error", title, description: message })
              }
            />

            <DossierInspectorPane
              lead={selectedLead}
              auditLogged={auditLogged}
              lastAuditEntry={lastAuditEntry}
              antiExfiltrationHandlers={antiExfiltrationHandlers}
              onOpenZeroTrustProof={() => setZeroTrustOpen(true)}
              onQuickSwitchChannel={(channel) =>
                setSwitchChannelRequest({ nonce: Date.now(), channel })
              }
              onOpenScheduleModal={(lead) =>
                setScheduleModal({ open: true, lead })
              }
              onInsertDraft={(text) => {
                setInsertedDraft({ nonce: Date.now(), text });
                showToast({
                  tone: "info",
                  title: "Draft Inserted into Composer",
                  description: "Review and hit Send when ready.",
                });
              }}
              onLeadUpdated={(updated, summaryMsg) => {
                setSelectedLead((prev) =>
                  prev ? { ...prev, ...updated } : updated
                );
                patchCachedLead(updated.id, (prev) => ({
                  ...prev,
                  ...updated,
                }));
                setLeads((prev) =>
                  prev.map((row) =>
                    row.id === updated.id ? { ...row, ...updated } : row
                  )
                );
                showToast({
                  tone: "success",
                  title: "Dossier Updated",
                  description: summaryMsg,
                });
              }}
              onError={(title, message) =>
                showToast({ tone: "error", title, description: message })
              }
            />
          </div>
        )}
      </div>

      {selectedLead && (
        <InboundSimulatorModal
          open={inboundSimOpen}
          leadId={selectedLead.id}
          studentName={selectedLead.fullName}
          onClose={() => setInboundSimOpen(false)}
          onSimulated={(piiCount) => {
            showToast({
              tone: piiCount > 0 ? "warning" : "success",
              title: "Inbound Message Ingested",
              description:
                piiCount > 0
                  ? `${piiCount} inline PII item(s) scrubbed server-side.`
                  : "Appended to unified timeline.",
            });
          }}
        />
      )}

      <QuickCaptureModal
        open={captureOpen}
        onClose={() => setCaptureOpen(false)}
        onCaptured={({ leadId, isExistingLead, assignedCounsellorName }) => {
          showToast({
            tone: "success",
            title: isExistingLead
              ? "Deduplicated Existing Lead"
              : "New Encrypted Lead Created",
            description: `Assigned to ${assignedCounsellorName}.`,
          });
          void loadWorkspace(leadId);
        }}
      />

      <ScheduleMeetingModal
        open={scheduleModal.open}
        lead={scheduleModal.lead}
        leads={leads}
        onClose={() => setScheduleModal({ open: false, lead: null })}
        onScheduled={(meeting, notifications) =>
          void handleMeetingScheduled(meeting, notifications)
        }
        onError={(title, message) =>
          showToast({ tone: "error", title, description: message })
        }
      />

      <VideoRoomModal
        open={videoModal.open}
        studentName={selectedLead?.fullName ?? "Student"}
        joinUrl={videoModal.joinUrl}
        roomId={videoModal.roomId}
        onClose={() => setVideoModal({ open: false, joinUrl: "", roomId: "" })}
      />

      <ZeroTrustProofModal
        open={zeroTrustOpen}
        leadName={selectedLead?.fullName ?? "Student"}
        rawLeadPayload={rawLeadPayload}
        lastAuditEntry={lastAuditEntry}
        perimeter={perimeter}
        onClose={() => setZeroTrustOpen(false)}
      />
    </AppShell>
  );
}
