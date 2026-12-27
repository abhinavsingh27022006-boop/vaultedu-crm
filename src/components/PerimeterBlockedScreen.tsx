"use client";

import { useState } from "react";
import {
  ShieldAlert,
  WifiOff,
  Laptop,
  CheckCircle2,
  Loader2,
  KeyRound,
  LogOut,
  FileWarning,
} from "lucide-react";

interface PerimeterBlockedScreenProps {
  code: "BLOCKED_IP" | "BLOCKED_DEVICE" | "ACCOUNT_SUSPENDED";
  detectedIp: string;
  deviceStatus?: string;
  isSimulatedHomeIp?: boolean;
  message?: string;
  onResolved: () => void;
  onLogout?: () => void;
}

export function PerimeterBlockedScreen({
  code,
  detectedIp,
  deviceStatus = "UNREGISTERED",
  isSimulatedHomeIp = false,
  message,
  onResolved,
  onLogout,
}: PerimeterBlockedScreenProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isIpBlock = code === "BLOCKED_IP";
  const isSuspended = code === "ACCOUNT_SUSPENDED";

  async function handleReturnToOfficeNetwork() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/security/simulate-perimeter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ simulateHomeIp: false }),
      });
      if (!res.ok) {
        const data = await res.json();
        setError(data?.message ?? "Failed to restore office network state.");
        setBusy(false);
        return;
      }
      onResolved();
    } catch {
      setError("Network error while restoring office network state.");
      setBusy(false);
    }
  }

  async function handleSandboxEnroll() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/security/sandbox-enroll", {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message ?? "Workstation enrollment failed.");
        setBusy(false);
        return;
      }
      onResolved();
    } catch {
      setError("Network error during sandbox workstation enrollment.");
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
      <div className="w-full max-w-2xl rounded-2xl border border-rose-500/40 bg-slate-900/90 shadow-2xl overflow-hidden">
        {/* Top Crimson Alert Header */}
        <div className="bg-gradient-to-r from-rose-950 via-rose-900/80 to-slate-900 px-6 py-5 border-b border-rose-500/30 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-300">
              {isIpBlock ? (
                <WifiOff className="w-6 h-6" />
              ) : (
                <Laptop className="w-6 h-6" />
              )}
            </div>
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-rose-300">
                <ShieldAlert className="w-3.5 h-3.5" />
                Zero-Trust Perimeter Lockout
              </div>
              <h1 className="text-xl font-bold text-white mt-0.5">
                {isSuspended
                  ? "Staff Account Suspended by Management"
                  : isIpBlock
                    ? "Unrecognized Network Location Blocked"
                    : "Unapproved Workstation Blocked"}
              </h1>
            </div>
          </div>

          <span className="shrink-0 rounded-full bg-rose-500/20 border border-rose-400/40 px-3 py-1 text-xs font-mono font-semibold text-rose-200">
            HTTP 403 · {code}
          </span>
        </div>

        <div className="p-6 space-y-6">
          <p className="text-sm text-slate-300 leading-relaxed">
            {message ??
              (isSuspended
                ? "This staff account has been suspended by Management. Active sessions are terminated immediately."
                : isIpBlock
                  ? "Access denied. Only registered office networks can access student data."
                  : "Access denied. This device is not an approved office workstation.")}
          </p>

          {/* Real Security Telemetry Grid */}
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5">
              <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                Violation Code
              </p>
              <p className="mt-1 font-mono text-sm font-semibold text-rose-300">
                {code}
              </p>
            </div>

            <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5">
              <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                Detected Client IP
              </p>
              <p className="mt-1 font-mono text-sm font-semibold text-amber-300">
                {detectedIp}
                {isSimulatedHomeIp ? " (Sim Home)" : ""}
              </p>
            </div>

            <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5">
              <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                Workstation Status
              </p>
              <p className="mt-1 font-mono text-sm font-semibold text-slate-200">
                {deviceStatus}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 rounded-xl bg-emerald-950/40 border border-emerald-500/30 px-4 py-3 text-xs text-emerald-200">
            <FileWarning className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              {isSuspended ? (
                <>
                  This suspension event is cryptographically recorded in the
                  immutable SHA-256 Audit Ledger (
                  <code>STAFF_STATUS_CHANGE</code>).
                </>
              ) : (
                <>
                  Security incident has been cryptographically recorded in the
                  immutable SHA-256 Audit Ledger (<code>{code}</code>).
                </>
              )}
            </span>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-950/60 px-4 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          {/* Hackathon Judge Sandbox Action Card */}
          <div className="rounded-xl border border-indigo-500/40 bg-indigo-950/40 p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-300">
              <KeyRound className="w-4 h-4" />
              {isSuspended
                ? "Zero-Trust Offboarding Kill-Switch"
                : "Hackathon Judge Sandbox Action"}
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {isSuspended
                ? "Your session was terminated automatically by the 8-second heartbeat kill-switch. Contact Management in /governance to reactivate this account."
                : isSimulatedHomeIp
                  ? "You are currently simulating an unauthorized residential IP (49.36.122.18). Disable the simulation to return to your allowlisted office network."
                  : "Running from your own laptop or browser? Enroll this browser as an approved office workstation and whitelist your current IP in the database."}
            </p>

            {code === "BLOCKED_DEVICE" && (
              <p className="rounded-lg border border-indigo-400/30 bg-indigo-950/60 px-3 py-2 text-[11px] text-indigo-200 leading-relaxed">
                Zero-Trust Binding: Each workstation token is bound strictly to
                one staff account—enrolling here registers this browser
                specifically for your active role.
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {!isSuspended &&
                (isSimulatedHomeIp ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleReturnToOfficeNetwork}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-white transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {busy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    Return to Office Network
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSandboxEnroll}
                    className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {busy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    Enroll This Workstation &amp; Whitelist My Office IP
                  </button>
                ))}

              {onLogout && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onLogout}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3.5 py-2.5 text-sm font-medium text-slate-200 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  Switch Role / Logout
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
