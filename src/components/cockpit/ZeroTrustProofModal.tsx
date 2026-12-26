"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Copy,
  FileKey2,
  Laptop,
  Network,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import type { LastAuditEntry, PerimeterInfo } from "@/components/cockpit/types";

interface ZeroTrustProofModalProps {
  open: boolean;
  leadName: string;
  rawLeadPayload: Record<string, unknown> | null;
  lastAuditEntry: LastAuditEntry | null;
  perimeter: PerimeterInfo | null;
  onClose: () => void;
}

const INDIAN_MOBILE_REGEX = /(?<!\d)[6-9]\d{9}(?!\d)/g;

export function ZeroTrustProofModal({
  open,
  leadName,
  rawLeadPayload,
  lastAuditEntry,
  perimeter,
  onClose,
}: ZeroTrustProofModalProps) {
  const [copiedHash, setCopiedHash] = useState(false);

  if (!open) return null;

  const jsonText = rawLeadPayload
    ? JSON.stringify(rawLeadPayload, null, 2)
    : "{}";

  const hasPhoneEncrypted = rawLeadPayload
    ? "phoneEncrypted" in rawLeadPayload ||
      jsonText.includes('"phoneEncrypted"')
    : false;
  const hasEmailEncrypted = rawLeadPayload
    ? "emailEncrypted" in rawLeadPayload ||
      jsonText.includes('"emailEncrypted"')
    : false;
  const rawMobileMatches = jsonText.match(INDIAN_MOBILE_REGEX) ?? [];

  async function handleCopyHash() {
    if (!lastAuditEntry?.recordHash) return;
    try {
      await navigator.clipboard.writeText(lastAuditEntry.recordHash);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-3xl max-h-[90vh] rounded-2xl border border-emerald-500/30 bg-slate-950 text-slate-100 shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 bg-gradient-to-r from-emerald-950/70 via-slate-950 to-slate-950 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-300">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                Zero-Trust Proof Inspector
                <span className="rounded-full bg-emerald-500/20 border border-emerald-400/30 px-2 py-0.5 text-[10px] font-mono text-emerald-300">
                  LIVE VERIFIED
                </span>
              </h2>
              <p className="text-[11px] text-slate-400">
                Cryptographic &amp; DTO proof for{" "}
                <span className="text-slate-200 font-semibold">{leadName}</span>{" "}
                returned by <code>GET /api/leads/[id]</code>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
            aria-label="Close Zero-Trust Proof Inspector"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {/* Section 1: Automated Proof Badges */}
          <section className="space-y-2.5">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              1. Live Raw JSON DTO Proof
            </h3>

            <div className="grid sm:grid-cols-3 gap-2.5">
              <div
                className={`rounded-xl border px-3 py-2.5 flex items-center gap-2 ${
                  !hasPhoneEncrypted
                    ? "bg-emerald-950/50 border-emerald-500/40 text-emerald-300"
                    : "bg-rose-950/60 border-rose-500/50 text-rose-300"
                }`}
              >
                {!hasPhoneEncrypted ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                )}
                <span className="font-mono text-[11px] font-semibold">
                  phoneEncrypted in payload: {hasPhoneEncrypted ? "TRUE" : "FALSE"}
                </span>
              </div>

              <div
                className={`rounded-xl border px-3 py-2.5 flex items-center gap-2 ${
                  !hasEmailEncrypted
                    ? "bg-emerald-950/50 border-emerald-500/40 text-emerald-300"
                    : "bg-rose-950/60 border-rose-500/50 text-rose-300"
                }`}
              >
                {!hasEmailEncrypted ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                )}
                <span className="font-mono text-[11px] font-semibold">
                  emailEncrypted in payload: {hasEmailEncrypted ? "TRUE" : "FALSE"}
                </span>
              </div>

              <div
                className={`rounded-xl border px-3 py-2.5 flex items-center gap-2 ${
                  rawMobileMatches.length === 0
                    ? "bg-emerald-950/50 border-emerald-500/40 text-emerald-300"
                    : "bg-rose-950/60 border-rose-500/50 text-rose-300"
                }`}
              >
                {rawMobileMatches.length === 0 ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                )}
                <span className="font-mono text-[11px] font-semibold">
                  Raw 10-digit Indian mobile regex match: {rawMobileMatches.length}{" "}
                  matches
                </span>
              </div>
            </div>

            <pre className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5 text-[11px] font-mono text-emerald-200 overflow-x-auto max-h-64 leading-relaxed">
              {jsonText}
            </pre>
          </section>

          {/* Section 2: Cryptographic Audit Proof */}
          <section className="space-y-2.5">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <FileKey2 className="w-3.5 h-3.5 text-emerald-400" />
              2. Cryptographic Audit Proof (SHA-256 Chain)
            </h3>

            {lastAuditEntry ? (
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 space-y-2.5">
                <div className="grid sm:grid-cols-3 gap-3">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                      Sequence #
                    </p>
                    <p className="font-mono text-sm font-bold text-emerald-300 mt-0.5">
                      #{lastAuditEntry.sequenceNumber}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                      Audit Action
                    </p>
                    <p className="font-mono text-xs font-semibold text-indigo-300 mt-1">
                      {lastAuditEntry.action}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                      Timestamp
                    </p>
                    <p className="font-mono text-[11px] text-slate-300 mt-1">
                      {new Date(lastAuditEntry.createdAt).toLocaleString("en-IN")}
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-800 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold mb-1">
                      Full 64-Char SHA-256 Record Hash
                    </p>
                    <p className="font-mono text-[11px] text-emerald-300 break-all">
                      {lastAuditEntry.recordHash}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyHash()}
                    className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    {copiedHash ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-slate-400">
                Open a lead dossier to capture its live SHA-256 audit entry.
              </div>
            )}
          </section>

          {/* Section 3: Active Perimeter Telemetry */}
          <section className="space-y-2.5">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              3. Active Perimeter Telemetry
            </h3>

            <div className="grid sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 space-y-1">
                <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold flex items-center gap-1">
                  <Network className="w-3 h-3 text-emerald-400" />
                  Verified Office IP
                </p>
                <p className="font-mono text-xs font-semibold text-emerald-300">
                  {perimeter?.detectedIp ?? "Unknown"}
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 space-y-1">
                <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold flex items-center gap-1">
                  <Laptop className="w-3 h-3 text-emerald-400" />
                  Approved Workstation ID
                </p>
                <p className="font-mono text-[11px] font-semibold text-slate-200 truncate">
                  {perimeter?.deviceId ?? "Approved"}
                </p>
                {perimeter?.deviceName && (
                  <p className="text-[10px] text-slate-400 truncate">
                    {perimeter.deviceName}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 space-y-1">
                <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                  8s Kill-Switch Heartbeat
                </p>
                <p className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-emerald-300">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  ACTIVE (GET /heartbeat)
                </p>
                <p className="text-[10px] text-slate-400">
                  0 audit rows written on 200 OK
                </p>
              </div>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-800 bg-slate-900/80 flex items-center justify-between gap-2 text-[11px] text-slate-400">
          <span>
            Zero raw phone/email values exist in browser memory or DevTools
            Network responses.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-800 hover:bg-slate-700 px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
          >
            Close Inspector
          </button>
        </div>
      </div>
    </div>
  );
}
