"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Copy,
  FileWarning,
  IndianRupee,
  Laptop,
  Loader2,
  Lock,
  Network,
  Plus,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PerimeterBlockedScreen } from "@/components/PerimeterBlockedScreen";
import { useToast } from "@/components/ToastProvider";
import type {
  BlockedState,
  PerimeterInfo,
  SafeLeadRow,
  SafeUser,
} from "@/components/cockpit/types";

type GovernanceTab = "network" | "audit" | "dpdp" | "economics";
type AuditFilter = "ALL" | "ANOMALIES" | "BLOCKED";

interface OrgSettingDTO {
  id: string;
  institutionName: string;
  institutionMode: "EDTECH_200" | "UNIVERSITY_50";
  enforceIpLock: boolean;
  enforceDeviceLock: boolean;
  slaMinutes: number;
}

interface DeviceRow {
  id: string;
  userId: string;
  deviceName: string;
  status: "PENDING" | "APPROVED" | "REVOKED";
  lastIp: string | null;
  approvedBy: string | null;
  revokedAt: string | null;
  createdAt: string;
  user: { name: string; email: string; role: string };
}

interface AllowlistRow {
  id: string;
  label: string;
  ipOrCidr: string;
  isActive: boolean;
  createdBy: string | null;
  createdAt: string;
}

interface AuditLogRow {
  id: string;
  sequenceNumber: number;
  actorEmail: string | null;
  leadId: string | null;
  action: string;
  ipAddress: string;
  details: string | null;
  anomalyFlag: boolean;
  anomalyReason: string | null;
  recordHash: string;
  createdAt: string;
}

interface GovernanceOverview {
  orgSetting: OrgSettingDTO;
  currentDeviceId: string | null;
  currentIp: string;
  devices: DeviceRow[];
  ipAllowlist: AllowlistRow[];
  auditLogs: AuditLogRow[];
  auditSummary: {
    totalAuditLogs: number;
    anomalyCount: number;
    blockedPerimeterCount: number;
  };
  dpdpSummary: {
    totalLeads: number;
    grantedCount: number;
    withdrawnCount: number;
    erasedCount: number;
    minorsTotal: number;
    minorsLocked: number;
    minorsVerified: number;
    totalInlinePiiRedactions: number;
  };
  dpdpLeads: SafeLeadRow[];
}

interface VerifyChainResult {
  valid: boolean;
  totalRecords: number;
  brokenAtSequence?: number;
  verifiedAt: string;
}

interface BreachReportPayload {
  reportId: string;
  regulation: string;
  generatedAt: string;
  statutoryDeadlineAt: string;
  dataFiduciary: string;
  preparedBy: string;
  chainIntegrityValid: boolean;
  chainRecordsVerified: number;
  severity: string;
  incidentSummary: {
    flaggedAnomalyEvents: number;
    totalBlockedAttempts: number;
    rawPiiExfiltrated: boolean;
    summaryText: string;
  };
  flaggedActors: Array<{
    actorEmail: string;
    flaggedEventCount: number;
    lastSeenAt: string;
    sourceIps: string[];
    reasons: string[];
  }>;
  blockedExfiltrationAttempts: {
    counts: Record<string, number>;
    recentEvents: Array<{
      sequenceNumber: number;
      action: string;
      actorEmail: string;
      ipAddress: string;
      details: string;
      createdAt: string;
    }>;
  };
  containmentActionsTaken: string[];
  recommendedNextSteps: string[];
}

function truncateHash(hash: string): string {
  if (hash.length <= 12) return hash;
  return `${hash.slice(0, 6)}...${hash.slice(-4)}`;
}

export default function GovernancePage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [tab, setTab] = useState<GovernanceTab>("network");
  const [auditFilter, setAuditFilter] = useState<AuditFilter>("ALL");

  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<SafeUser | null>(null);
  const [perimeter, setPerimeter] = useState<PerimeterInfo | null>(null);
  const [blocked, setBlocked] = useState<BlockedState | null>(null);
  const [roleRestricted, setRoleRestricted] = useState(false);
  const [overview, setOverview] = useState<GovernanceOverview | null>(null);

  const [busyDeviceId, setBusyDeviceId] = useState<string | null>(null);
  const [newSubnetLabel, setNewSubnetLabel] = useState("");
  const [newSubnetIp, setNewSubnetIp] = useState("");
  const [savingSubnet, setSavingSubnet] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  const [verifyingChain, setVerifyingChain] = useState(false);
  const [chainResult, setChainResult] = useState<VerifyChainResult | null>(null);

  const [erasingLeadId, setErasingLeadId] = useState<string | null>(null);
  const [generatingReport, setGeneratingReport] = useState(false);
  const [breachReport, setBreachReport] = useState<BreachReportPayload | null>(
    null
  );

  const loadGovernance = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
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

        const res = await fetch("/api/governance/overview", {
          cache: "no-store",
        });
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
          return;
        }

        if (res.ok) {
          setOverview(data as GovernanceOverview);
        } else {
          showToast({
            tone: "error",
            title: "Governance Console Error",
            description: data.message ?? "Failed to load governance metrics.",
          });
        }
      } catch {
        showToast({
          tone: "error",
          title: "Network Error",
          description: "Could not reach /api/governance/overview.",
        });
      } finally {
        setLoading(false);
      }
    },
    [router, showToast]
  );

  useEffect(() => {
    void loadGovernance(false);
  }, [loadGovernance]);

  async function handleDeviceStatus(
    deviceId: string,
    status: "APPROVED" | "REVOKED"
  ) {
    setBusyDeviceId(deviceId);
    try {
      const res = await fetch(`/api/governance/devices/${deviceId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast({
          tone: "error",
          title: "Workstation Update Blocked",
          description: data.message ?? "Unable to update device status.",
        });
        return;
      }
      showToast({
        tone: status === "APPROVED" ? "success" : "warning",
        title: `Workstation ${status}`,
        description: `${data.device?.deviceName ?? "Device"} updated & chained in SHA-256 Audit Ledger.`,
      });
      await loadGovernance(true);
    } finally {
      setBusyDeviceId(null);
    }
  }

  async function handleAddSubnet(e: React.FormEvent) {
    e.preventDefault();
    if (!newSubnetLabel.trim() || !newSubnetIp.trim()) return;
    setSavingSubnet(true);
    try {
      const res = await fetch("/api/governance/ip-allowlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: newSubnetLabel.trim(),
          ipOrCidr: newSubnetIp.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast({
          tone: "error",
          title: "Invalid Subnet",
          description: data.message ?? "Unable to save allowlist entry.",
        });
        return;
      }
      setNewSubnetLabel("");
      setNewSubnetIp("");
      showToast({
        tone: "success",
        title: "Office Subnet Allowlisted",
        description: `${data.entry.ipOrCidr} added to active office perimeter.`,
      });
      await loadGovernance(true);
    } finally {
      setSavingSubnet(false);
    }
  }

  async function handleRemoveSubnet(entry: AllowlistRow) {
    const res = await fetch(`/api/governance/ip-allowlist/${entry.id}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok) {
      showToast({
        tone: "error",
        title: "Removal Blocked",
        description: data.message ?? "Could not delete allowlist entry.",
      });
      return;
    }
    showToast({
      tone: "info",
      title: "Subnet Removed",
      description: `${entry.ipOrCidr} removed from Office IP Allowlist.`,
    });
    await loadGovernance(true);
  }

  async function handleUpdateSettings(patch: Partial<OrgSettingDTO>) {
    setSavingSettings(true);
    try {
      const res = await fetch("/api/governance/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast({
          tone: "error",
          title: "Settings Update Failed",
          description: data.message ?? "Could not save organization settings.",
        });
        return;
      }
      setOverview((prev) =>
        prev ? { ...prev, orgSetting: data.orgSetting } : prev
      );
      showToast({
        tone: "success",
        title: "Governance Settings Updated",
        description: `Applied to ${data.orgSetting.institutionName}.`,
      });
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleVerifyChain() {
    setVerifyingChain(true);
    try {
      const res = await fetch("/api/governance/audit/verify", {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        showToast({
          tone: "error",
          title: "Verification Failed",
          description: data.message ?? "Could not verify SHA-256 chain.",
        });
        return;
      }
      setChainResult(data as VerifyChainResult);
      showToast({
        tone: data.valid ? "success" : "error",
        title: data.valid
          ? "SHA-256 Chain Verified"
          : "Tamper Alert Detected!",
        description: data.valid
          ? `All ${data.totalRecords} records cryptographically intact.`
          : `Chain broken at sequence #${data.brokenAtSequence}.`,
      });
    } finally {
      setVerifyingChain(false);
    }
  }

  async function handleEraseLead(lead: SafeLeadRow) {
    const confirmed = window.confirm(
      `Execute DPDP Rule 8 Right to Erasure for "${lead.fullName}"?\n\nThis permanently purges encrypted phone, email, guardian name, and chat bodies while preserving anonymized funnel counts.`
    );
    if (!confirmed) return;

    setErasingLeadId(lead.id);
    try {
      const res = await fetch(`/api/governance/dpdp/erase/${lead.id}`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        showToast({
          tone: "error",
          title: "Erasure Failed",
          description: data.message ?? "Unable to erase student PII.",
        });
        return;
      }
      showToast({
        tone: "warning",
        title: "DPDP Rule 8 Erasure Executed",
        description: `Record anonymized as ${data.lead.fullName}. Funnel analytics retained.`,
      });
      await loadGovernance(true);
    } finally {
      setErasingLeadId(null);
    }
  }

  async function handleGenerateBreachReport() {
    setGeneratingReport(true);
    try {
      const res = await fetch("/api/governance/dpdp/breach-report", {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        showToast({
          tone: "error",
          title: "Report Generation Failed",
          description: data.message ?? "Could not generate DPBI notice.",
        });
        return;
      }
      setBreachReport(data as BreachReportPayload);
      void loadGovernance(true);
    } finally {
      setGeneratingReport(false);
    }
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
          Loading Manager &amp; DPDP 2027 Governance Console...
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
        onResolved={() => void loadGovernance(false)}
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
        onSimulateHomeIp={() => loadGovernance(false)}
      >
        <main className="max-w-xl mx-auto px-6 py-16">
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center space-y-3 shadow-xs">
            <Lock className="w-10 h-10 text-rose-600 mx-auto" />
            <h1 className="text-lg font-bold text-rose-950">
              Manager Role Required
            </h1>
            <p className="text-xs text-rose-900 leading-relaxed">
              The DPDP 2027 Governance &amp; Audit Console is restricted strictly
              to <strong>MANAGER</strong> accounts. Current role: {user.role}.
            </p>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 px-4 py-2 text-xs font-semibold text-white"
            >
              Return to Cockpit
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </main>
      </AppShell>
    );
  }

  if (!overview) return null;

  const filteredAuditLogs = overview.auditLogs.filter((log) => {
    if (auditFilter === "ANOMALIES") return log.anomalyFlag;
    if (auditFilter === "BLOCKED") {
      return (
        log.action === "BLOCKED_IP" ||
        log.action === "BLOCKED_DEVICE" ||
        log.action === "BLOCKED_EXPORT"
      );
    }
    return true;
  });

  const anomalyActors = Array.from(
    new Set(
      overview.auditLogs
        .filter((l) => l.anomalyFlag && l.actorEmail)
        .map((l) => l.actorEmail as string)
    )
  );

  const isEdtech200 = overview.orgSetting.institutionMode === "EDTECH_200";

  return (
    <AppShell
      user={user}
      perimeter={perimeter}
      onSimulateHomeIp={() => loadGovernance(false)}
    >
      <main className="max-w-[1600px] w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* Header + 4-Tab Bar */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
              Manager &amp; DPDP 2027 Governance Console
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Zero-trust perimeter controls, cryptographic audit integrity, DPDP
              Rule 7/8/10 workflows, and sovereign unit economics.
            </p>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap bg-slate-100 p-1 rounded-xl">
            {(
              [
                { id: "network", label: "Devices & Office Network", icon: Laptop },
                { id: "audit", label: "Immutable SHA-256 Ledger", icon: Lock },
                { id: "dpdp", label: "DPDP Act 2027 Compliance", icon: ShieldCheck },
                { id: "economics", label: "Sovereign Unit Economics", icon: IndianRupee },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* TAB 1: DEVICES & OFFICE NETWORK */}
        {tab === "network" && (
          <div className="space-y-6">
            {/* Institution Scale & Perimeter Toggles */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Network className="w-4 h-4 text-indigo-600" />
                Institution Scale &amp; Perimeter Controls
              </h2>

              <div className="grid md:grid-cols-3 gap-4 text-xs">
                <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                  <p className="font-semibold text-slate-800">
                    Office IP Perimeter Lock
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Blocks API access from IPs outside OfficeIpAllowlist.
                  </p>
                  <button
                    type="button"
                    disabled={savingSettings}
                    onClick={() =>
                      void handleUpdateSettings({
                        enforceIpLock: !overview.orgSetting.enforceIpLock,
                      })
                    }
                    className={`inline-flex items-center rounded-full px-3 py-1 text-[11px] font-bold cursor-pointer ${
                      overview.orgSetting.enforceIpLock
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-200 text-slate-700"
                    }`}
                  >
                    {overview.orgSetting.enforceIpLock
                      ? "ENFORCED (ON)"
                      : "BYPASSED (OFF)"}
                  </button>
                </div>

                <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                  <p className="font-semibold text-slate-800">
                    Approved Workstation Lock
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Requires HttpOnly approved device token on every request.
                  </p>
                  <button
                    type="button"
                    disabled={savingSettings}
                    onClick={() =>
                      void handleUpdateSettings({
                        enforceDeviceLock: !overview.orgSetting.enforceDeviceLock,
                      })
                    }
                    className={`inline-flex items-center rounded-full px-3 py-1 text-[11px] font-bold cursor-pointer ${
                      overview.orgSetting.enforceDeviceLock
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-200 text-slate-700"
                    }`}
                  >
                    {overview.orgSetting.enforceDeviceLock
                      ? "ENFORCED (ON)"
                      : "BYPASSED (OFF)"}
                  </button>
                </div>

                <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                  <p className="font-semibold text-slate-800">
                    Active Deployment Mode
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={savingSettings}
                      onClick={() =>
                        void handleUpdateSettings({
                          institutionMode: "EDTECH_200",
                        })
                      }
                      className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold border cursor-pointer ${
                        isEdtech200
                          ? "bg-indigo-600 text-white border-indigo-600"
                          : "bg-white text-slate-700 border-slate-300"
                      }`}
                    >
                      200-Seat EdTech
                    </button>
                    <button
                      type="button"
                      disabled={savingSettings}
                      onClick={() =>
                        void handleUpdateSettings({
                          institutionMode: "UNIVERSITY_50",
                        })
                      }
                      className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold border cursor-pointer ${
                        !isEdtech200
                          ? "bg-indigo-600 text-white border-indigo-600"
                          : "bg-white text-slate-700 border-slate-300"
                      }`}
                    >
                      50-Seat Univ Cell
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Registered Office Workstations */}
            <section className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Laptop className="w-4 h-4 text-slate-700" />
                  Registered Office Workstations ({overview.devices.length})
                </h2>
                <span className="text-[11px] text-slate-500 font-mono">
                  Active IP: {overview.currentIp}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2.5">Workstation</th>
                      <th className="px-4 py-2.5">Owner</th>
                      <th className="px-4 py-2.5">Last IP</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right">Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {overview.devices.map((dev) => {
                      const isCurrent = dev.id === overview.currentDeviceId;
                      const busy = busyDeviceId === dev.id;
                      return (
                        <tr key={dev.id} className="hover:bg-slate-50/80">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900">
                              {dev.deviceName}{" "}
                              {isCurrent && (
                                <span className="ml-1 rounded bg-indigo-100 text-indigo-800 px-1.5 py-0.5 text-[10px] font-bold">
                                  This Browser
                                </span>
                              )}
                            </p>
                            <p className="font-mono text-[10px] text-slate-400">
                              {dev.id}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-800">
                              {dev.user.name}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {dev.user.email} • {dev.user.role}
                            </p>
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                            {dev.lastIp ?? "—"}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                                dev.status === "APPROVED"
                                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                  : dev.status === "PENDING"
                                    ? "bg-amber-50 text-amber-800 border-amber-300"
                                    : "bg-rose-50 text-rose-800 border-rose-200"
                              }`}
                            >
                              {dev.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-2">
                              {dev.status !== "APPROVED" && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleDeviceStatus(dev.id, "APPROVED")
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50 cursor-pointer"
                                >
                                  {busy && (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  )}
                                  Approve Device
                                </button>
                              )}
                              {dev.status === "APPROVED" && (
                                <button
                                  type="button"
                                  disabled={busy || isCurrent}
                                  title={
                                    isCurrent
                                      ? "Active demo workstation cannot be self-revoked"
                                      : "Revoke workstation immediately"
                                  }
                                  onClick={() =>
                                    void handleDeviceStatus(dev.id, "REVOKED")
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 px-2.5 py-1.5 text-[11px] font-semibold text-rose-800 disabled:opacity-40 cursor-pointer"
                                >
                                  {busy && (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  )}
                                  {isCurrent
                                    ? "Active Session"
                                    : "Revoke Instantly"}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Office IP Allowlist Manager */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900">
                  Office IP Allowlist Manager
                </h2>
                <span className="text-[11px] text-slate-500">
                  Exact IPv4, IPv4 CIDR, or IPv6 entries
                </span>
              </div>

              <form
                onSubmit={(e) => void handleAddSubnet(e)}
                className="flex flex-wrap gap-2"
              >
                <input
                  type="text"
                  value={newSubnetLabel}
                  onChange={(e) => setNewSubnetLabel(e.target.value)}
                  placeholder="Label (e.g. Bengaluru Campus Floor 3)"
                  className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={newSubnetIp}
                  onChange={(e) => setNewSubnetIp(e.target.value)}
                  placeholder="IP or CIDR (e.g. 103.55.12.0/24)"
                  className="w-56 rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                />
                <button
                  type="submit"
                  disabled={savingSubnet}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Office Subnet
                </button>
              </form>

              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
                {overview.ipAllowlist.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs bg-white hover:bg-slate-50"
                  >
                    <div>
                      <p className="font-semibold text-slate-800">
                        {entry.label}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500">
                        {entry.ipOrCidr}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRemoveSubnet(entry)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 px-2.5 py-1 text-[11px] font-medium text-slate-600 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: IMMUTABLE SHA-256 AUDIT LEDGER */}
        {tab === "audit" && (
          <div className="space-y-5">
            {/* Cryptographic Integrity Banner */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-slate-900">
                  Cryptographic SHA-256 Hash-Chained Ledger
                </h2>
                <p className="text-xs text-slate-500">
                  Total Records:{" "}
                  <span className="font-mono font-semibold text-slate-800">
                    {overview.auditSummary.totalAuditLogs}
                  </span>{" "}
                  • Anomalies:{" "}
                  <span className="font-mono font-semibold text-rose-700">
                    {overview.auditSummary.anomalyCount}
                  </span>{" "}
                  • Hard-Blocked Attempts:{" "}
                  <span className="font-mono font-semibold text-amber-700">
                    {overview.auditSummary.blockedPerimeterCount}
                  </span>
                </p>
                {chainResult && (
                  <p
                    className={`text-xs font-semibold flex items-center gap-1.5 pt-1 ${
                      chainResult.valid ? "text-emerald-700" : "text-rose-700"
                    }`}
                  >
                    {chainResult.valid ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        All {chainResult.totalRecords} records cryptographically
                        verified — 0 tampered hashes
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-4 h-4" />
                        Integrity failure detected at sequence #
                        {chainResult.brokenAtSequence}
                      </>
                    )}
                  </p>
                )}
              </div>

              <button
                type="button"
                disabled={verifyingChain}
                onClick={() => void handleVerifyChain()}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs font-bold text-white shadow-xs disabled:opacity-60 cursor-pointer"
              >
                {verifyingChain ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ShieldCheck className="w-4 h-4" />
                )}
                Verify SHA-256 Chain Integrity
              </button>
            </div>

            {/* Insider Threat Anomaly Alert Banner */}
            {overview.auditSummary.anomalyCount > 0 && (
              <div className="rounded-2xl border border-rose-300 bg-rose-50 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <ShieldAlert className="w-5 h-5 text-rose-600 mt-0.5 shrink-0" />
                  <div className="text-xs text-rose-950">
                    <p className="font-bold">
                      Insider Threat Velocity Alert ({overview.auditSummary.anomalyCount}{" "}
                      flagged record(s))
                    </p>
                    <p className="mt-0.5 text-rose-800">
                      Rapid profile browsing detected for{" "}
                      <span className="font-mono font-semibold">
                        {anomalyActors.join(", ") || "monitored account"}
                      </span>{" "}
                      (&gt;15 student dossiers viewed inside 5 mins).
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setAuditFilter("ANOMALIES")}
                  className="rounded-lg bg-rose-700 hover:bg-rose-600 px-3 py-1.5 text-[11px] font-semibold text-white cursor-pointer"
                >
                  Filter Anomalies
                </button>
              </div>
            )}

            {/* Filter Pills + Table */}
            <section className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { id: "ALL", label: "All Logs" },
                      { id: "ANOMALIES", label: "Anomalies Only" },
                      { id: "BLOCKED", label: "Blocked Attempts" },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setAuditFilter(f.id)}
                      className={`px-3 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                        auditFilter === f.id
                          ? "bg-slate-900 text-white"
                          : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] text-slate-500">
                  Showing {filteredAuditLogs.length} latest records
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-200 font-sans">
                    <tr>
                      <th className="px-4 py-2.5">Seq #</th>
                      <th className="px-4 py-2.5">Timestamp</th>
                      <th className="px-4 py-2.5">Actor</th>
                      <th className="px-4 py-2.5">Action</th>
                      <th className="px-4 py-2.5">IP</th>
                      <th className="px-4 py-2.5 font-sans">Details</th>
                      <th className="px-4 py-2.5 text-right">SHA-256 Hash</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAuditLogs.map((log) => (
                      <tr
                        key={log.id}
                        className={
                          log.anomalyFlag
                            ? "bg-rose-50/60 hover:bg-rose-50"
                            : "hover:bg-slate-50"
                        }
                      >
                        <td className="px-4 py-2.5 font-bold text-slate-700">
                          #{log.sequenceNumber}
                        </td>
                        <td className="px-4 py-2.5 text-[11px] text-slate-500 whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                          })}
                        </td>
                        <td className="px-4 py-2.5 text-[11px] text-slate-800 whitespace-nowrap">
                          {log.actorEmail ?? "system"}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold font-sans ${
                              log.anomalyFlag ||
                              log.action.startsWith("BLOCKED")
                                ? "bg-rose-100 text-rose-800"
                                : log.action === "ERASE_PII"
                                  ? "bg-amber-100 text-amber-900"
                                  : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {log.action}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-[11px] text-slate-600 whitespace-nowrap">
                          {log.ipAddress}
                        </td>
                        <td className="px-4 py-2.5 font-sans text-[11px] text-slate-700 max-w-xs truncate">
                          {log.anomalyReason ? (
                            <span className="font-semibold text-rose-800">
                              {log.anomalyReason}
                            </span>
                          ) : (
                            log.details ?? "—"
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right text-[11px] text-emerald-700 whitespace-nowrap">
                          {truncateHash(log.recordHash)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* TAB 3: DPDP ACT 2027 COMPLIANCE */}
        {tab === "dpdp" && (
          <div className="space-y-6">
            {/* 4 DPDP Stat Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-xs">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
                  Verified Consents
                </p>
                <p className="text-2xl font-bold text-emerald-900 mt-1">
                  {overview.dpdpSummary.grantedCount}
                </p>
                <p className="text-[11px] text-emerald-700 mt-0.5">
                  of {overview.dpdpSummary.totalLeads} total principals
                </p>
              </div>

              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-xs">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
                  Under-18 Minor Safeguards
                </p>
                <p className="text-2xl font-bold text-amber-900 mt-1">
                  {overview.dpdpSummary.minorsTotal}
                </p>
                <p className="text-[11px] text-amber-800 mt-0.5">
                  {overview.dpdpSummary.minorsLocked} locked •{" "}
                  {overview.dpdpSummary.minorsVerified} guardian-verified
                </p>
              </div>

              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 shadow-xs">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-800">
                  Inline PII Auto-Redactions
                </p>
                <p className="text-2xl font-bold text-indigo-900 mt-1">
                  {overview.dpdpSummary.totalInlinePiiRedactions}
                </p>
                <p className="text-[11px] text-indigo-700 mt-0.5">
                  Phones, Emails &amp; Aadhaar scrubbed
                </p>
              </div>

              <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 shadow-xs">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-800">
                  Erased Principals (Rule 8)
                </p>
                <p className="text-2xl font-bold text-rose-900 mt-1">
                  {overview.dpdpSummary.erasedCount}
                </p>
                <p className="text-[11px] text-rose-700 mt-0.5">
                  Ciphertext &amp; chats permanently purged
                </p>
              </div>
            </div>

            {/* 72-Hour DPBI Breach Notice Action Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <FileWarning className="w-4 h-4 text-rose-600" />
                  DPDP Rule 7 — 72-Hour Breach Notification Engine
                </h2>
                <p className="text-xs text-slate-500 max-w-2xl">
                  Compiles anomaly alerts, hard-blocked exfiltration logs, and
                  live SHA-256 integrity status into a ready-to-submit Data
                  Protection Board of India (DPBI) preliminary filing.
                </p>
              </div>

              <button
                type="button"
                disabled={generatingReport}
                onClick={() => void handleGenerateBreachReport()}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-500 px-4 py-2.5 text-xs font-bold text-white shadow-xs disabled:opacity-60 cursor-pointer"
              >
                {generatingReport ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FileWarning className="w-4 h-4" />
                )}
                Generate 72-Hour DPBI Breach Notice
              </button>
            </div>

            {/* Student Consent & Right to Erasure Table */}
            <section className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
                <h2 className="text-sm font-bold text-slate-900">
                  Student Consent &amp; Right to Erasure (Latest 25)
                </h2>
                <span className="text-[11px] text-slate-500">
                  Erasure preserves stage &amp; program counts for anonymized
                  analytics
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2.5">Principal / Masked Phone</th>
                      <th className="px-4 py-2.5">Program &amp; Stage</th>
                      <th className="px-4 py-2.5">Consent Status</th>
                      <th className="px-4 py-2.5">Minor Gate</th>
                      <th className="px-4 py-2.5 text-right">Rule 8 Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {overview.dpdpLeads.map((lead) => {
                      const erased = lead.consentStatus === "ERASED";
                      const busy = erasingLeadId === lead.id;
                      return (
                        <tr key={lead.id} className="hover:bg-slate-50/80">
                          <td className="px-4 py-3">
                            <p
                              className={`font-semibold ${
                                erased ? "text-slate-500 italic" : "text-slate-900"
                              }`}
                            >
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
                            <p className="text-[10px] font-semibold text-slate-500">
                              Stage: {lead.stage}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                                lead.consentStatus === "GRANTED"
                                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                  : lead.consentStatus === "ERASED"
                                    ? "bg-slate-100 text-slate-700 border-slate-300"
                                    : "bg-rose-50 text-rose-800 border-rose-200"
                              }`}
                            >
                              {lead.consentStatus}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            {lead.isMinor ? (
                              <span
                                className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  lead.guardianConsentVerified
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-amber-100 text-amber-900"
                                }`}
                              >
                                {lead.guardianConsentVerified
                                  ? "<18 Guardian Verified"
                                  : "<18 Remote Locked"}
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-400">
                                Adult (18+)
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {erased ? (
                              <span className="text-[11px] font-mono text-slate-400">
                                Purged
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleEraseLead(lead)}
                                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-500 px-3 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50 cursor-pointer"
                              >
                                {busy ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Trash2 className="w-3 h-3" />
                                )}
                                Withdraw &amp; Erase PII
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* TAB 4: SOVEREIGN UNIT ECONOMICS */}
        {tab === "economics" && (
          <div className="space-y-6">
            <div className="grid lg:grid-cols-2 gap-6">
              {/* 200-Counsellor EdTech Floor */}
              <div
                className={`rounded-2xl border-2 p-6 space-y-4 bg-white shadow-xs ${
                  isEdtech200 ? "border-indigo-600" : "border-slate-200"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-slate-900">
                    200-Counsellor EdTech Floor
                  </h2>
                  {isEdtech200 && (
                    <span className="rounded-full bg-indigo-100 text-indigo-800 px-2.5 py-0.5 text-[10px] font-bold">
                      ACTIVE MODE
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                    <p className="text-[11px] font-semibold text-slate-500">
                      Platform Only
                    </p>
                    <p className="text-2xl font-bold text-slate-900 mt-1">
                      ₹58
                    </p>
                    <p className="text-[11px] text-slate-500">
                      / seat / month
                    </p>
                  </div>
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5">
                    <p className="text-[11px] font-semibold text-emerald-800">
                      All-In Loaded
                    </p>
                    <p className="text-2xl font-bold text-emerald-900 mt-1">
                      ₹218
                    </p>
                    <p className="text-[11px] text-emerald-700">
                      / seat / month
                    </p>
                  </div>
                </div>

                <ul className="space-y-1.5 text-xs text-slate-700 pt-1 border-t border-slate-100">
                  <li className="flex justify-between">
                    <span>Direct India SIP Voice</span>
                    <span className="font-mono font-semibold">₹95.00</span>
                  </li>
                  <li className="flex justify-between">
                    <span>Direct Meta WhatsApp Cloud</span>
                    <span className="font-mono font-semibold">₹43.14</span>
                  </li>
                  <li className="flex justify-between">
                    <span>TRAI DLT SMS Gateway</span>
                    <span className="font-mono font-semibold">₹8.50</span>
                  </li>
                  <li className="flex justify-between">
                    <span>AWS SES (Mumbai Region)</span>
                    <span className="font-mono font-semibold">₹1.80</span>
                  </li>
                  <li className="flex justify-between">
                    <span>Gemini 3.5 Flash-Lite AI (Cached)</span>
                    <span className="font-mono font-semibold">₹12.00</span>
                  </li>
                  <li className="flex justify-between text-emerald-700 font-semibold">
                    <span>Web Chat, Ephemeral Video &amp; Walk-In</span>
                    <span className="font-mono">₹0.00</span>
                  </li>
                </ul>
              </div>

              {/* 50-Counsellor University Cell */}
              <div
                className={`rounded-2xl border-2 p-6 space-y-4 bg-white shadow-xs ${
                  !isEdtech200 ? "border-indigo-600" : "border-slate-200"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-slate-900">
                    50-Counsellor University Cell
                  </h2>
                  {!isEdtech200 && (
                    <span className="rounded-full bg-indigo-100 text-indigo-800 px-2.5 py-0.5 text-[10px] font-bold">
                      ACTIVE MODE
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                    <p className="text-[11px] font-semibold text-slate-500">
                      Platform Only
                    </p>
                    <p className="text-2xl font-bold text-slate-900 mt-1">
                      ₹124
                    </p>
                    <p className="text-[11px] text-slate-500">
                      / seat / month
                    </p>
                  </div>
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5">
                    <p className="text-[11px] font-semibold text-emerald-800">
                      All-In Loaded
                    </p>
                    <p className="text-2xl font-bold text-emerald-900 mt-1">
                      ₹284
                    </p>
                    <p className="text-[11px] text-emerald-700">
                      / seat / month
                    </p>
                  </div>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed pt-1 border-t border-slate-100">
                  Optimized for dedicated single-campus admission cells with
                  isolated Indian Postgres residency, zero middleman CPaaS
                  markups, and full DPDP Act 2027 compliance built into core
                  platform pricing.
                </p>
              </div>
            </div>

            {/* Legacy Benchmark Banner */}
            <div className="rounded-2xl border border-slate-200 bg-slate-950 text-white p-6 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                  Legacy Enterprise CRM + CPaaS Benchmark
                </p>
                <p className="text-lg font-bold">
                  ₹2,200 – ₹3,800 / seat / month → VaultEdu saves ~90%
                </p>
                <p className="text-xs text-slate-300">
                  Eliminates layered SaaS per-seat licenses, Twilio/Gupshup
                  markups, and paid third-party video add-ons while keeping
                  zero raw PII in browser RAM.
                </p>
              </div>
              <span className="rounded-xl bg-emerald-500/20 border border-emerald-400/40 px-4 py-2 text-sm font-bold text-emerald-300 font-mono">
                ~90% Sovereign Cost Reduction
              </span>
            </div>
          </div>
        )}
      </main>

      {/* Printable / Copyable 72-Hour DPBI Breach Notice Modal */}
      {breachReport && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {breachReport.regulation}
                </h3>
                <p className="text-[11px] font-mono text-slate-500">
                  Report ID: {breachReport.reportId} • Severity:{" "}
                  {breachReport.severity}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBreachReport(null)}
                className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid sm:grid-cols-2 gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                <div>
                  <p className="text-[10px] uppercase font-bold text-slate-400">
                    Data Fiduciary
                  </p>
                  <p className="font-semibold text-slate-900">
                    {breachReport.dataFiduciary}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase font-bold text-slate-400">
                    72-Hour Statutory Deadline
                  </p>
                  <p className="font-mono font-semibold text-rose-700">
                    {new Date(breachReport.statutoryDeadlineAt).toLocaleString(
                      "en-IN"
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase font-bold text-slate-400">
                    SHA-256 Chain Integrity
                  </p>
                  <p
                    className={`font-semibold ${
                      breachReport.chainIntegrityValid
                        ? "text-emerald-700"
                        : "text-rose-700"
                    }`}
                  >
                    {breachReport.chainIntegrityValid ? "VERIFIED" : "BROKEN"} (
                    {breachReport.chainRecordsVerified} records)
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase font-bold text-slate-400">
                    Raw PII Exfiltrated
                  </p>
                  <p className="font-bold text-emerald-700">
                    {breachReport.incidentSummary.rawPiiExfiltrated
                      ? "YES"
                      : "NONE (Masked Server-Side)"}
                  </p>
                </div>
              </div>

              <div className="space-y-1">
                <h4 className="font-bold text-slate-900">Incident Summary</h4>
                <p className="text-slate-700 leading-relaxed">
                  {breachReport.incidentSummary.summaryText}
                </p>
              </div>

              {breachReport.flaggedActors.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="font-bold text-rose-800">Flagged Actors</h4>
                  <div className="space-y-1.5">
                    {breachReport.flaggedActors.map((a) => (
                      <div
                        key={a.actorEmail}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2"
                      >
                        <p className="font-mono font-bold text-rose-900">
                          {a.actorEmail} — {a.flaggedEventCount} alert(s)
                        </p>
                        <p className="text-[11px] text-rose-800">
                          IPs: {a.sourceIps.join(", ")} •{" "}
                          {a.reasons.join("; ")}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <h4 className="font-bold text-slate-900">
                  Containment Actions Active
                </h4>
                <ul className="list-disc pl-5 space-y-1 text-slate-700">
                  {breachReport.containmentActionsTaken.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>

              <div className="space-y-1">
                <h4 className="font-bold text-slate-900">
                  Recommended Statutory Next Steps
                </h4>
                <ul className="list-disc pl-5 space-y-1 text-slate-700">
                  {breachReport.recommendedNextSteps.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      JSON.stringify(breachReport, null, 2)
                    );
                    showToast({
                      tone: "success",
                      title: "Report Copied",
                      description: "JSON DPBI notice copied to clipboard.",
                    });
                  } catch {
                    showToast({
                      tone: "error",
                      title: "Copy Failed",
                      description: "Clipboard permission unavailable.",
                    });
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy JSON
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Notice
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
