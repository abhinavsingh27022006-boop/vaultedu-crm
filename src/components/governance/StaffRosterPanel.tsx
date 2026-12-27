"use client";

import { useState } from "react";
import {
  AlertTriangle,
  KeyRound,
  Loader2,
  RotateCcw,
  ShieldAlert,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";

export interface StaffRosterRow {
  id: string;
  name: string;
  email: string;
  role: "MANAGER" | "TEAM_LEAD" | "COUNSELLOR";
  isActive: boolean;
  specialization: string;
  specialties: string[];
  maxActiveLeads: number;
  openLeadCount: number;
  approvedDeviceCount: number;
  totalDeviceCount: number;
  createdAt: string;
}

interface StaffRosterPanelProps {
  staffRoster: StaffRosterRow[];
  currentUserId: string;
  onChanged: () => Promise<void> | void;
}

const PROGRAM_SPECIALTY_OPTIONS = [
  "B.Tech CSE",
  "MBA Marketing",
  "BBA Honors",
  "NEET-UG 2027",
  "PGP Data Science",
] as const;

const ROLE_BADGE_CLASS: Record<StaffRosterRow["role"], string> = {
  MANAGER: "bg-indigo-100 text-indigo-800 border-indigo-200",
  TEAM_LEAD: "bg-amber-100 text-amber-800 border-amber-200",
  COUNSELLOR: "bg-slate-100 text-slate-700 border-slate-200",
};

export function StaffRosterPanel({
  staffRoster,
  currentUserId,
  onChanged,
}: StaffRosterPanelProps) {
  const { showToast } = useToast();

  // Onboard modal state
  const [onboardOpen, setOnboardOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [workEmail, setWorkEmail] = useState("");
  const [role, setRole] = useState<"COUNSELLOR" | "TEAM_LEAD">("COUNSELLOR");
  const [selectedSpecialties, setSelectedSpecialties] = useState<string[]>([
    "B.Tech CSE",
  ]);
  const [tempPassword, setTempPassword] = useState("");
  const [submittingOnboard, setSubmittingOnboard] = useState(false);
  const [onboardError, setOnboardError] = useState<string | null>(null);

  // Suspend modal state
  const [suspendTarget, setSuspendTarget] = useState<StaffRosterRow | null>(
    null
  );
  const [revokeAllDevices, setRevokeAllDevices] = useState(true);
  const [reassignOpenLeads, setReassignOpenLeads] = useState(true);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  function toggleSpecialty(spec: string) {
    setSelectedSpecialties((prev) =>
      prev.includes(spec) ? prev.filter((item) => item !== spec) : [...prev, spec]
    );
  }

  function resetOnboardForm() {
    setFullName("");
    setWorkEmail("");
    setRole("COUNSELLOR");
    setSelectedSpecialties(["B.Tech CSE"]);
    setTempPassword("");
    setOnboardError(null);
  }

  async function handleOnboardSubmit(e: React.FormEvent) {
    e.preventDefault();
    setOnboardError(null);
    setSubmittingOnboard(true);
    try {
      const res = await fetch("/api/governance/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: fullName.trim(),
          email: workEmail.trim(),
          role,
          specialties: selectedSpecialties,
          tempPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOnboardError(data.message ?? "Could not provision staff account.");
        return;
      }

      setOnboardOpen(false);
      resetOnboardForm();
      showToast({
        tone: "success",
        title: `${data.user.name} provisioned (Key 1 Active)`,
        description:
          data.onboardingNote ??
          "Account created (Key 1). Workstation approval (Key 2) required on first desk login.",
      });
      await onChanged();
    } catch {
      setOnboardError("Network error while provisioning staff account.");
    } finally {
      setSubmittingOnboard(false);
    }
  }

  function openSuspendModal(member: StaffRosterRow) {
    setSuspendTarget(member);
    setRevokeAllDevices(true);
    setReassignOpenLeads(true);
  }

  async function handleConfirmSuspend() {
    if (!suspendTarget) return;
    setBusyUserId(suspendTarget.id);
    try {
      const res = await fetch(`/api/governance/users/${suspendTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isActive: false,
          revokeAllDevices,
          reassignOpenLeads,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast({
          tone: "error",
          title: "Suspension Failed",
          description: data.message ?? "Could not suspend staff account.",
        });
        return;
      }

      const revokedCount = Number(data.revokedDevicesCount ?? 0);
      const reassignedCount = Number(data.reassignedLeadsCount ?? 0);
      const devLabel = revokedCount === 1 ? "workstation" : "workstations";
      const leadLabel = reassignedCount === 1 ? "lead" : "leads";

      showToast({
        tone: "warning",
        title: `${suspendTarget.name} suspended • ${revokedCount} ${devLabel} revoked • ${reassignedCount} ${leadLabel} reassigned`,
        description:
          "Active sessions are killed within 8 seconds and recorded in the SHA-256 Audit Ledger.",
      });
      setSuspendTarget(null);
      await onChanged();
    } catch {
      showToast({
        tone: "error",
        title: "Network Error",
        description: "Unable to reach /api/governance/users.",
      });
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleReactivate(member: StaffRosterRow) {
    setBusyUserId(member.id);
    try {
      const res = await fetch(`/api/governance/users/${member.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isActive: true,
          revokeAllDevices: false,
          reassignOpenLeads: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast({
          tone: "error",
          title: "Reactivation Failed",
          description: data.message ?? "Could not reactivate staff account.",
        });
        return;
      }

      showToast({
        tone: "success",
        title: `${member.name} reactivated`,
        description:
          "Key 1 identity restored. Desk workstation must still be approved (Key 2) if previously revoked.",
      });
      await onChanged();
    } catch {
      showToast({
        tone: "error",
        title: "Network Error",
        description: "Unable to reach /api/governance/users.",
      });
    } finally {
      setBusyUserId(null);
    }
  }

  const activeCount = staffRoster.filter((s) => s.isActive).length;
  const suspendedCount = staffRoster.length - activeCount;

  return (
    <>
      <section className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
          <div className="space-y-0.5">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600" />
              Staff Provisioning &amp; Offboarding (Two-Key Zero-Trust Lifecycle)
              <span className="ml-1 rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                {activeCount} active{suspendedCount > 0 ? ` • ${suspendedCount} suspended` : ""}
              </span>
            </h2>
            <p className="text-[11px] text-slate-500">
              No open self-signup: Manager provisions identity (Key 1) -&gt; Desk
              workstation requires approval (Key 2).
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              resetOnboardForm();
              setOnboardOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />+ Onboard Staff Member
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5">Staff Member</th>
                <th className="px-4 py-2.5">Role</th>
                <th className="px-4 py-2.5">Specialties</th>
                <th className="px-4 py-2.5 text-center">Active Leads</th>
                <th className="px-4 py-2.5 text-center">
                  Approved Workstations
                </th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {staffRoster.map((member) => {
                const isSelf = member.id === currentUserId;
                const busy = busyUserId === member.id;
                const specs =
                  member.specialties.length > 0
                    ? member.specialties
                    : [member.specialization];

                return (
                  <tr
                    key={member.id}
                    className={
                      member.isActive
                        ? "hover:bg-slate-50/80"
                        : "bg-rose-50/30 hover:bg-rose-50/50"
                    }
                  >
                    <td className="px-4 py-3">
                      <p
                        className={`font-semibold ${
                          member.isActive
                            ? "text-slate-900"
                            : "text-slate-500 line-through"
                        }`}
                      >
                        {member.name}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500">
                        {member.email}
                      </p>
                    </td>

                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${ROLE_BADGE_CLASS[member.role]}`}
                      >
                        {member.role}
                      </span>
                    </td>

                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {specs.map((spec) => (
                          <span
                            key={spec}
                            className="inline-flex rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-700"
                          >
                            {spec}
                          </span>
                        ))}
                      </div>
                    </td>

                    <td className="px-4 py-3 text-center font-mono font-semibold text-slate-800">
                      {member.openLeadCount}
                    </td>

                    <td className="px-4 py-3 text-center font-mono">
                      <span
                        className={
                          member.approvedDeviceCount > 0
                            ? "text-emerald-700 font-semibold"
                            : "text-amber-700 font-semibold"
                        }
                      >
                        {member.approvedDeviceCount}
                      </span>
                      <span className="text-slate-400">
                        {" "}
                        / {member.totalDeviceCount}
                      </span>
                    </td>

                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                          member.isActive
                            ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                            : "bg-rose-50 text-rose-800 border-rose-200"
                        }`}
                      >
                        {member.isActive ? "ACTIVE" : "SUSPENDED"}
                      </span>
                    </td>

                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {isSelf ? (
                        <span className="inline-flex items-center rounded-lg bg-slate-100 border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-500">
                          Current Session
                        </span>
                      ) : member.isActive ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => openSuspendModal(member)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 px-2.5 py-1.5 text-[11px] font-semibold text-rose-800 disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          {busy ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <ShieldAlert className="w-3 h-3" />
                          )}
                          Suspend &amp; Revoke
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleReactivate(member)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          {busy ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <RotateCcw className="w-3 h-3" />
                          )}
                          Reactivate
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

      {/* + Onboard Staff Member Modal */}
      {onboardOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-indigo-600" />
                  Onboard Staff Member (Key 1 Provisioning)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  No approved workstation is auto-created. Key 2 approval triggers
                  on first login.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOnboardOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleOnboardSubmit(e)}
              className="p-5 space-y-4 text-xs"
            >
              {onboardError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800 font-medium">
                  {onboardError}
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="staff-name"
                    className="block font-semibold text-slate-700"
                  >
                    Full Name
                  </label>
                  <input
                    id="staff-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Neha Onboarding"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="staff-role"
                    className="block font-semibold text-slate-700"
                  >
                    Role
                  </label>
                  <select
                    id="staff-role"
                    value={role}
                    onChange={(e) =>
                      setRole(e.target.value as "COUNSELLOR" | "TEAM_LEAD")
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    <option value="COUNSELLOR">COUNSELLOR</option>
                    <option value="TEAM_LEAD">TEAM_LEAD</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="staff-email"
                  className="block font-semibold text-slate-700"
                >
                  Work Email
                </label>
                <input
                  id="staff-email"
                  type="email"
                  required
                  maxLength={120}
                  value={workEmail}
                  onChange={(e) => setWorkEmail(e.target.value)}
                  placeholder="neha@vaultedu.in"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="space-y-1.5">
                <p className="font-semibold text-slate-700">
                  Program Specialties
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {PROGRAM_SPECIALTY_OPTIONS.map((spec) => {
                    const active = selectedSpecialties.includes(spec);
                    return (
                      <button
                        key={spec}
                        type="button"
                        onClick={() => toggleSpecialty(spec)}
                        className={`rounded-full px-3 py-1 text-[11px] font-semibold border transition-colors cursor-pointer ${
                          active
                            ? "bg-indigo-600 text-white border-indigo-600"
                            : "bg-white text-slate-600 border-slate-300 hover:border-indigo-300 hover:text-indigo-700"
                        }`}
                      >
                        {spec}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="staff-temp-password"
                    className="block font-semibold text-slate-700"
                  >
                    Temporary Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setTempPassword("VaultEdu@2026")}
                    className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-500 cursor-pointer"
                  >
                    Use Demo Default
                  </button>
                </div>
                <input
                  id="staff-temp-password"
                  type="password"
                  required
                  minLength={8}
                  maxLength={64}
                  value={tempPassword}
                  onChange={(e) => setTempPassword(e.target.value)}
                  placeholder="Min 8 characters"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 text-[11px] text-indigo-900 leading-relaxed">
                <strong>Two-Key Zero-Trust Guarantee:</strong> Provisioning
                creates identity only (Key 1). On first desk login, VaultEdu
                blocks CRM access with{" "}
                <span className="font-mono font-bold">403 BLOCKED_DEVICE</span>{" "}
                until a Manager approves their workstation below (Key 2).
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setOnboardOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingOnboard}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 cursor-pointer"
                >
                  {submittingOnboard ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <UserPlus className="w-3.5 h-3.5" />
                  )}
                  Provision Staff Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Suspend & Revoke Confirmation Modal */}
      {suspendTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-rose-200 max-w-md w-full shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-rose-200 bg-rose-50 flex items-center justify-between">
              <div className="flex items-center gap-2 text-rose-900">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                <h3 className="text-sm font-bold">
                  Suspend &amp; Offboard {suspendTarget.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSuspendTarget(null)}
                className="p-1 rounded-lg hover:bg-rose-100 text-rose-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <p className="text-slate-700 leading-relaxed">
                Immediately locks{" "}
                <span className="font-mono font-semibold text-slate-900">
                  {suspendTarget.email}
                </span>{" "}
                out of VaultEdu CRM. Any open session is terminated within 8
                seconds with{" "}
                <span className="font-mono font-bold text-rose-700">
                  403 ACCOUNT_SUSPENDED
                </span>
                .
              </p>

              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={revokeAllDevices}
                    onChange={(e) => setRevokeAllDevices(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                  />
                  <span>
                    <strong className="text-slate-900">
                      Revoke all approved workstations (8s kill-switch)
                    </strong>
                    <span className="block text-[11px] text-slate-500">
                      {suspendTarget.approvedDeviceCount} approved /{" "}
                      {suspendTarget.totalDeviceCount} total registered device(s)
                    </span>
                  </span>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reassignOpenLeads}
                    onChange={(e) => setReassignOpenLeads(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                  />
                  <span>
                    <strong className="text-slate-900">
                      Auto-reassign open student leads to active counsellors
                    </strong>
                    <span className="block text-[11px] text-slate-500">
                      {suspendTarget.openLeadCount} active non-erased lead(s)
                      will be redistributed cleanly
                    </span>
                  </span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={busyUserId === suspendTarget.id}
                  onClick={() => setSuspendTarget(null)}
                  className="rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busyUserId === suspendTarget.id}
                  onClick={() => void handleConfirmSuspend()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 cursor-pointer"
                >
                  {busyUserId === suspendTarget.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ShieldAlert className="w-3.5 h-3.5" />
                  )}
                  Confirm Suspend &amp; Revoke
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
