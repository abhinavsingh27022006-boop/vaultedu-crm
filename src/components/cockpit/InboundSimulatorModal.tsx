"use client";

import { useState } from "react";
import { Loader2, ShieldAlert, Sparkles, X } from "lucide-react";
import type { ChannelType } from "@/components/cockpit/types";

interface InboundSimulatorModalProps {
  open: boolean;
  leadId: string;
  studentName: string;
  onClose: () => void;
  onSimulated: (piiRedactedCount: number) => void;
}

const SIM_CHANNELS: ChannelType[] = [
  "WHATSAPP",
  "WEB_CHAT",
  "SMS",
  "EMAIL",
  "CALL",
];

export function InboundSimulatorModal({
  open,
  leadId,
  studentName,
  onClose,
  onSimulated,
}: InboundSimulatorModalProps) {
  const [channel, setChannel] = useState<ChannelType>("WHATSAPP");
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/gateway/simulate-inbound", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId,
          channel,
          body: body.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message ?? "Failed to simulate inbound message.");
        setSubmitting(false);
        return;
      }
      setBody("");
      setSubmitting(false);
      onSimulated(Number(data.piiRedactedCount ?? 0));
      onClose();
    } catch {
      setError("Network error while simulating inbound message.");
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Simulate Inbound Student Message
            </h3>
            <p className="text-xs text-slate-500">
              Target: {studentName} · Passes through live PII Scrubber
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Inbound Channel
            </label>
            <div className="flex flex-wrap gap-1.5">
              {SIM_CHANNELS.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setChannel(ch)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                    channel === ch
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {ch}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Inbound Message Content
              </label>
              <button
                type="button"
                onClick={() =>
                  setBody(
                    "Call my dad on 9876543210 or email rajesh@gmail.com with Aadhaar 4321 8765 1098 for scholarship."
                  )
                }
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 hover:text-rose-800 cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                Insert PII-Leak Test Preset
              </button>
            </div>
            <textarea
              rows={3}
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Type a student reply (phone/email/Aadhaar will be scrubbed automatically)..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Inline Indian mobile numbers, emails, and 12-digit Aadhaar numbers
              are deterministically scrubbed before DB persistence.
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 cursor-pointer"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Ingest Inbound Message
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
