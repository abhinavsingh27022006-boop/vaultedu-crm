"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  BarChart3,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Shuffle,
  TrendingUp,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PerimeterBlockedScreen } from "@/components/PerimeterBlockedScreen";
import { CsvImportModal } from "@/components/CsvImportModal";
import { useAntiExfiltrationGuard } from "@/components/ForensicWatermark";
import { useToast } from "@/components/ToastProvider";
import type {
  BlockedState,
  ChannelType,
  PerimeterInfo,
  PipelineStage,
  SafeUser,
} from "@/components/cockpit/types";

interface CounsellorStat {
  id: string;
  name: string;
  email: string;
  specialization: string;
  maxActiveLeads: number;
  activeLeadCount: number;
  enrolledCount: number;
  slaBreachedCount: number;
  utilizationPct: number;
}

interface SlaBreachLead {
  id: string;
  fullName: string;
  phoneMasked: string;
  programInterest: string;
  campusOrTrack: string;
  sourceChannel: ChannelType;
  assignedToId: string | null;
  assignedToName: string;
  minutesOverdue: number;
  slaDueAt: string;
}

interface TeamInteractionRow {
  id: string;
  leadId: string;
  studentName: string;
  studentPhoneMasked: string;
  programInterest: string;
  counsellorName: string;
  channel: ChannelType;
  direction: "INBOUND" | "OUTBOUND" | "SYSTEM";
  bodyRedacted: string;
  piiRedactedCount: number;
  createdAt: string;
}

interface TeamOverviewPayload {
  counsellors: CounsellorStat[];
  slaBreaches: SlaBreachLead[];
  funnel: Record<PipelineStage, number>;
  recentInteractions: TeamInteractionRow[];
  slaMinutes: number;
}

const FUNNEL_STAGES: Array<{
  key: PipelineStage;
  label: string;
  barClass: string;
}> = [
  { key: "NEW_LEAD", label: "New Lead", barClass: "bg-sky-500" },
  { key: "ATTEMPTED", label: "Attempted", barClass: "bg-slate-500" },
  { key: "CONNECTED", label: "Connected", barClass: "bg-indigo-500" },
  { key: "COUNSELLING", label: "Counselling", barClass: "bg-violet-500" },
  {
    key: "APPLICATION_STARTED",
    label: "Application Started",
    barClass: "bg-amber-500",
  },
  { key: "ENROLLED", label: "Enrolled", barClass: "bg-emerald-500" },
];

const CHANNEL_BADGE_CLASS: Record<ChannelType, string> = {
  CALL: "bg-blue-100 text-blue-800 border-blue-200",
  WHATSAPP: "bg-emerald-100 text-emerald-800 border-emerald-200",
  SMS: "bg-amber-100 text-amber-800 border-amber-200",
  EMAIL: "bg-violet-100 text-violet-800 border-violet-200",
  WEB_CHAT: "bg-cyan-100 text-cyan-800 border-cyan-200",
  VIDEO: "bg-rose-100 text-rose-800 border-rose-200",
  WALK_IN: "bg-orange-100 text-orange-800 border-orange-200",
};

function renderRedactedText(text: string) {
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
          className="inline-flex items-center gap-0.5 mx-0.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-300 font-mono text-[10px] font-semibold"
        >
          {part}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export default function TeamPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [user, setUser] = useState<SafeUser | null>(null);
  const [perimeter, setPerimeter] = useState<PerimeterInfo | null>(null);
  const [blocked, setBlocked] = useState<BlockedState | null>(null);
  const [roleRestricted, setRoleRestricted] = useState(false);
  const [overview, setOverview] = useState<TeamOverviewPayload | null>(null);
  const [reassigningId, setReassigningId] = useState<string | null>(null);
  const [csvImportOpen, setCsvImportOpen] = useState(false);

  const handleBlockedCopy = useCallback(
    (msg: string) => {
      showToast({
        tone: "warning",
        title: "Zero-Trust Anti-Exfiltration Guard",
        description: msg,
      });
    },
    [showToast]
  );
  const antiExfiltrationHandlers = useAntiExfiltrationGuard(handleBlockedCopy);

  const loadData = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setBlocked(null);
      setRoleRestricted(false);

      try {
        const meRes = await fetch("/api/auth/me", { cache: "no-store" });
        if (meRes.status === 401) {
          router.push("/login");
          return;
        }
        const meData = await meRes.json();
        setUser(meData.user);
        setPerimeter(meData.perimeter);

        const res = await fetch("/api/team/overview", { cache: "no-store" });
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        const data = await res.json();

        if (
          res.status === 403 &&
          (data.code === "BLOCKED_IP" || data.code === "BLOCKED_DEVICE")
        ) {
          setBlocked({
            code: data.code,
            detectedIp: data.detectedIp ?? meData.perimeter?.detectedIp,
            deviceStatus: data.deviceStatus,
            isSimulatedHomeIp: data.isSimulatedHomeIp,
            message: data.message,
          });
          return;
        }

        if (res.status === 403 && data.code === "FORBIDDEN_ROLE") {
          setRoleRestricted(true);
          setTimeout(() => {
            router.replace("/dashboard");
          }, 2200);
          return;
        }

        if (res.ok) {
          setOverview(data as TeamOverviewPayload);
        } else {
          showToast({
            tone: "error",
            title: "Team Console Error",
            description: data.message ?? "Could not load team metrics.",
          });
        }
      } catch {
        showToast({
          tone: "error",
          title: "Network Error",
          description: "Unable to reach /api/team/overview.",
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [router, showToast]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  async function handleReassign(
    leadId: string,
    opts: { autoAllocate?: boolean; targetCounsellorId?: string }
  ) {
    setReassigningId(leadId);
    try {
      const res = await fetch("/api/team/reassign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadIds: [leadId],
          ...opts,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast({
          tone: "error",
          title: "Reassignment Failed",
          description: data.message ?? "Could not reassign lead.",
        });
        return;
      }

      const assignedName =
        data.assignments?.[0]?.assignedToName ?? "next available counsellor";
      showToast({
        tone: "success",
        title: "Lead Reassigned & SLA Reset",
        description: `Moved to ${assignedName} and logged to SHA-256 Audit Ledger.`,
      });
      await loadData(true);
    } catch {
      showToast({
        tone: "error",
        title: "Network Error",
        description: "Unable to reach /api/team/reassign.",
      });
    } finally {
      setReassigningId(null);
    }
  }

  async function handleBlockedExportClick() {
    const res = await fetch("/api/leads/export", { cache: "no-store" });
    const data = await res.json().catch(() => ({}));
    showToast({
      tone: "error",
      title: `HTTP ${res.status} ${data.code ?? "BLOCKED_EXPORT"}`,
      description:
        "Bulk export is permanently blocked & logged to SHA-256 Audit Ledger.",
    });
  }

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
          Loading Team Lead Command Center...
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
        onResolved={() => void loadData(false)}
        onLogout={() => void handleLogout()}
      />
    );
  }

  if (!user || !perimeter) return null;

  if (roleRestricted) {
    return (
      <AppShell
        user={user}
        perimeter={perimeter}
        onSimulateHomeIp={() => loadData(false)}
      >
        <main className="max-w-xl mx-auto px-6 py-16">
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-8 text-center space-y-3 shadow-xs">
            <ShieldAlert className="w-10 h-10 text-amber-600 mx-auto" />
            <h1 className="text-lg font-bold text-amber-950">
              Team Lead / Manager Role Required
            </h1>
            <p className="text-xs text-amber-900 leading-relaxed">
              Your account ({user.role}) is scoped to the Counsellor Cockpit.
              Redirecting you back to <strong>/dashboard</strong>...
            </p>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 hover:bg-amber-600 px-4 py-2 text-xs font-semibold text-white"
            >
              Return to Cockpit
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </main>
      </AppShell>
    );
  }

  const counsellors = overview?.counsellors ?? [];
  const slaBreaches = overview?.slaBreaches ?? [];
  const funnel = overview?.funnel ?? {
    NEW_LEAD: 0,
    ATTEMPTED: 0,
    CONNECTED: 0,
    COUNSELLING: 0,
    APPLICATION_STARTED: 0,
    ENROLLED: 0,
    LOST: 0,
  };
  const recentInteractions = overview?.recentInteractions ?? [];

  const totalActivePipeline = counsellors.reduce(
    (sum, c) => sum + c.activeLeadCount,
    0
  );
  const totalEnrolled = funnel.ENROLLED ?? 0;
  const totalCapacity = counsellors.reduce(
    (sum, c) => sum + c.maxActiveLeads,
    0
  );
  const avgUtilization =
    totalCapacity > 0
      ? Math.round((totalActivePipeline / totalCapacity) * 100)
      : 0;
  const maxFunnelCount = Math.max(
    1,
    ...FUNNEL_STAGES.map((s) => funnel[s.key] ?? 0)
  );

  return (
    <AppShell
      user={user}
      perimeter={perimeter}
      onSimulateHomeIp={() => loadData(false)}
      onPerimeterRevoked={setBlocked}
    >
      <main className="max-w-[1600px] w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Page Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-5 h-5 text-indigo-600" />
              Team Lead Command Center
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Real-time SLA breach radar, counsellor capacity balancing, and
              masked interaction quality audit (zero bulk export).
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setCsvImportOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white shadow-xs cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Encrypted CSV Import
            </button>

            <button
              type="button"
              onClick={() => void handleBlockedExportClick()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 px-3 py-1.5 text-xs font-semibold text-rose-700 cursor-pointer"
            >
              <Ban className="w-3.5 h-3.5" />
              Bulk Export (Blocked 403)
            </button>

            <button
              type="button"
              disabled={refreshing}
              onClick={() => void loadData(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              Refresh Live Metrics
            </button>
          </div>
        </div>

        {/* Top KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Total Active Pipeline
            </p>
            <p className="text-2xl font-bold text-slate-900 mt-1">
              {totalActivePipeline}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Across {counsellors.length} active counsellor(s)
            </p>
          </div>

          <div
            className={`rounded-2xl border p-4 shadow-xs ${
              slaBreaches.length > 0
                ? "border-rose-300 bg-rose-50"
                : "border-emerald-200 bg-emerald-50/70"
            }`}
          >
            <p
              className={`text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1 ${
                slaBreaches.length > 0 ? "text-rose-700" : "text-emerald-700"
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              SLA Breaches Active
            </p>
            <p
              className={`text-2xl font-bold mt-1 ${
                slaBreaches.length > 0 ? "text-rose-800" : "text-emerald-800"
              }`}
            >
              {slaBreaches.length}
            </p>
            <p
              className={`text-[11px] mt-0.5 ${
                slaBreaches.length > 0 ? "text-rose-700" : "text-emerald-700"
              }`}
            >
              Untouched past {overview?.slaMinutes ?? 15}-min SLA
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
              Enrolled Conversions
            </p>
            <p className="text-2xl font-bold text-emerald-700 mt-1">
              {totalEnrolled}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Anonymized funnel preserved
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Team Capacity Utilization
            </p>
            <p className="text-2xl font-bold text-indigo-700 mt-1">
              {avgUtilization}%
            </p>
            <div className="w-full h-1.5 rounded-full bg-slate-100 mt-2 overflow-hidden">
              <div
                className="h-full rounded-full bg-indigo-600 transition-all"
                style={{ width: `${Math.min(100, avgUtilization)}%` }}
              />
            </div>
          </div>
        </div>

        {/* SLA Breach Radar (Actionable Table) */}
        <section className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
            <div className="flex items-center gap-2">
              {slaBreaches.length > 0 ? (
                <AlertTriangle className="w-4 h-4 text-rose-600" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              )}
              <h2 className="text-sm font-bold text-slate-900">
                SLA Breach Radar
              </h2>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  slaBreaches.length > 0
                    ? "bg-rose-100 text-rose-800"
                    : "bg-emerald-100 text-emerald-800"
                }`}
              >
                {slaBreaches.length} Overdue
              </span>
            </div>
            <span className="text-[11px] text-slate-500">
              Reassignment resets SLA clock &amp; writes REASSIGN_LEAD to audit
              ledger
            </span>
          </div>

          {slaBreaches.length === 0 ? (
            <div className="p-8 text-center text-xs text-emerald-700 font-medium">
              All untouched leads are currently within the{" "}
              {overview?.slaMinutes ?? 15}-minute first-response SLA.
            </div>
          ) : (
            <div className="overflow-x-auto" {...antiExfiltrationHandlers}>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5">Student (Masked)</th>
                    <th className="px-4 py-2.5">Program</th>
                    <th className="px-4 py-2.5">Source</th>
                    <th className="px-4 py-2.5">Current Owner</th>
                    <th className="px-4 py-2.5">Overdue</th>
                    <th className="px-4 py-2.5 text-right">Instant Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {slaBreaches.map((lead) => {
                    const busy = reassigningId === lead.id;
                    const otherCounsellors = counsellors.filter(
                      (c) => c.id !== lead.assignedToId
                    );
                    return (
                      <tr key={lead.id} className="hover:bg-rose-50/30">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">
                            {lead.fullName}
                          </p>
                          <p className="font-mono text-[11px] text-slate-500">
                            {lead.phoneMasked}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-800">
                            {lead.programInterest}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {lead.campusOrTrack}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              CHANNEL_BADGE_CLASS[lead.sourceChannel]
                            }`}
                          >
                            {lead.sourceChannel}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-700">
                          {lead.assignedToName}
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 border border-rose-200 px-2.5 py-0.5 text-[11px] font-bold text-rose-800">
                            <Clock className="w-3 h-3" />+{lead.minutesOverdue}m
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-2 flex-wrap">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleReassign(lead.id, {
                                  autoAllocate: true,
                                })
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-2.5 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50 cursor-pointer"
                            >
                              {busy ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Shuffle className="w-3 h-3" />
                              )}
                              Auto-Reassign (Smart)
                            </button>

                            <select
                              disabled={busy}
                              defaultValue=""
                              onChange={(e) => {
                                const targetId = e.target.value;
                                if (!targetId) return;
                                void handleReassign(lead.id, {
                                  targetCounsellorId: targetId,
                                });
                                e.target.value = "";
                              }}
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 cursor-pointer disabled:opacity-50"
                            >
                              <option value="">Reassign to...</option>
                              {otherCounsellors.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name} ({c.specialization} •{" "}
                                  {c.activeLeadCount}/{c.maxActiveLeads})
                                </option>
                              ))}
                            </select>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Counsellor Workload + 6-Stage Funnel */}
        <div className="grid lg:grid-cols-2 gap-6">
          {/* Workload Balance */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-indigo-600" />
                Counsellor Workload Balance
              </h2>
              <span className="text-[11px] text-slate-500">
                Active / Max Capacity
              </span>
            </div>

            <div className="space-y-4">
              {counsellors.map((c) => {
                const barColor =
                  c.utilizationPct >= 85
                    ? "bg-rose-500"
                    : c.utilizationPct >= 60
                      ? "bg-amber-500"
                      : "bg-emerald-500";
                return (
                  <div key={c.id} className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">
                          {c.name}
                        </span>
                        <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                          {c.specialization}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="font-mono font-semibold text-slate-700">
                          {c.activeLeadCount} / {c.maxActiveLeads} (
                          {c.utilizationPct}%)
                        </span>
                        <span className="rounded bg-emerald-50 text-emerald-700 px-1.5 py-0.5 font-semibold">
                          {c.enrolledCount} enrolled
                        </span>
                        {c.slaBreachedCount > 0 && (
                          <span className="rounded bg-rose-100 text-rose-800 px-1.5 py-0.5 font-bold">
                            {c.slaBreachedCount} SLA
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${barColor}`}
                        style={{ width: `${Math.min(100, c.utilizationPct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 6-Stage Admissions Funnel */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-emerald-600" />
                6-Stage Admissions Funnel
              </h2>
              <span className="text-[11px] text-slate-500">
                Includes anonymized DPDP erased rows
              </span>
            </div>

            <div className="space-y-3">
              {FUNNEL_STAGES.map((stage) => {
                const count = funnel[stage.key] ?? 0;
                const widthPct = Math.round((count / maxFunnelCount) * 100);
                return (
                  <div key={stage.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700">
                        {stage.label}
                      </span>
                      <span className="font-mono font-bold text-slate-900">
                        {count}
                      </span>
                    </div>
                    <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${stage.barClass}`}
                        style={{ width: `${count > 0 ? Math.max(4, widthPct) : 0}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <span>Dropped / Closed Lost (including erased cohort)</span>
              <span className="font-mono font-semibold text-rose-700">
                {funnel.LOST ?? 0}
              </span>
            </div>
          </section>
        </div>

        {/* Masked Interaction Quality Audit */}
        <section className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
            <h2 className="text-sm font-bold text-slate-900">
              Masked Interaction Quality Audit (Latest 20)
            </h2>
            <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
              Read-Only • Zero PII • Export Disabled
            </span>
          </div>

          <div className="overflow-x-auto" {...antiExfiltrationHandlers}>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5">Time</th>
                  <th className="px-4 py-2.5">Channel</th>
                  <th className="px-4 py-2.5">Student (Masked)</th>
                  <th className="px-4 py-2.5">Counsellor</th>
                  <th className="px-4 py-2.5">Redacted Message Summary</th>
                  <th className="px-4 py-2.5 text-right">PII Guard</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentInteractions.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {new Date(item.createdAt).toLocaleString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          CHANNEL_BADGE_CLASS[item.channel]
                        }`}
                      >
                        {item.channel}
                      </span>
                      <span className="ml-1.5 text-[10px] text-slate-500 font-semibold">
                        {item.direction}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="font-semibold text-slate-900">
                        {item.studentName}
                      </p>
                      <p className="font-mono text-[10px] text-slate-500">
                        {item.studentPhoneMasked}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-700 font-medium whitespace-nowrap">
                      {item.counsellorName}
                    </td>
                    <td className="px-4 py-3 text-slate-700 max-w-md">
                      {renderRedactedText(item.bodyRedacted)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {item.piiRedactedCount > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 text-rose-800 border border-rose-200 px-2 py-0.5 text-[10px] font-bold">
                          <ShieldAlert className="w-3 h-3" />
                          {item.piiRedactedCount} scrubbed
                        </span>
                      ) : (
                        <span className="text-[10px] text-emerald-700 font-semibold">
                          Clean
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      <CsvImportModal
        open={csvImportOpen}
        onClose={() => setCsvImportOpen(false)}
        onImported={(summary) => {
          showToast({
            tone: "success",
            title: `Imported ${summary.created} Encrypted Lead(s)`,
            description: `${summary.deduplicated} deduplicated • ${summary.minorsLocked} minor(s) locked • ${summary.skippedNoConsent} rejected (no consent).`,
          });
          void loadData(true);
        }}
      />
    </AppShell>
  );
}
