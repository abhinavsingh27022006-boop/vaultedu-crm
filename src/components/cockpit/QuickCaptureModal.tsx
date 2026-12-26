"use client";

import { useState } from "react";
import { Loader2, UserPlus, X } from "lucide-react";
import type { ChannelType } from "@/components/cockpit/types";

interface QuickCaptureModalProps {
  open: boolean;
  onClose: () => void;
  onCaptured: (info: {
    leadId: string;
    isExistingLead: boolean;
    assignedCounsellorName: string;
  }) => void;
}

const PROGRAMS = [
  "B.Tech CSE",
  "MBA Marketing",
  "MBA Finance",
  "BBA Honors",
  "NEET-UG 2027",
  "PGP Data Science",
];

const CAPTURE_CHANNELS: ChannelType[] = [
  "CALL",
  "WHATSAPP",
  "WALK_IN",
  "WEB_CHAT",
  "EMAIL",
  "SMS",
];

export function QuickCaptureModal({
  open,
  onClose,
  onCaptured,
}: QuickCaptureModalProps) {
  const [fullName, setFullName] = useState("");
  const [age, setAge] = useState("20");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [programInterest, setProgramInterest] = useState(PROGRAMS[0]);
  const [sourceChannel, setSourceChannel] = useState<ChannelType>("CALL");
  const [guardianName, setGuardianName] = useState("");
  const [guardianConsentVerified, setGuardianConsentVerified] = useState(false);
  const [notes, setNotes] = useState("");
  const [consentGranted, setConsentGranted] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const numericAge = Number(age) || 18;
  const isMinor = numericAge < 18;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/leads/capture", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          age: numericAge,
          phone,
          email: email.trim() || undefined,
          programInterest,
          sourceChannel,
          consentGranted,
          guardianName: isMinor ? guardianName.trim() || undefined : undefined,
          guardianConsentVerified: isMinor ? guardianConsentVerified : false,
          notes: notes.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message ?? "Failed to capture lead.");
        setSubmitting(false);
        return;
      }

      setFullName("");
      setPhone("");
      setEmail("");
      setNotes("");
      setSubmitting(false);
      onCaptured({
        leadId: data.lead.id,
        isExistingLead: Boolean(data.isExistingLead),
        assignedCounsellorName: data.assignedCounsellorName,
      });
      onClose();
    } catch {
      setError("Network error while capturing lead.");
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-indigo-600" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Quick Lead Capture (Encrypted &amp; Auto-Routed)
              </h3>
              <p className="text-xs text-slate-500">
                Deduplicates via HMAC-SHA256 &amp; assigns specialist counsellor
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 text-xs">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800">
              {error}
            </div>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">
                Student Full Name
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Aarav Kulkarni"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Age
              </label>
              <input
                type="number"
                min={14}
                max={80}
                required
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Mobile (Encrypted at Rest)
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="98XXXXXXXX"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Email (Optional)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@gmail.com"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Program Interest
              </label>
              <select
                value={programInterest}
                onChange={(e) => setProgramInterest(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {PROGRAMS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Source Channel
              </label>
              <select
                value={sourceChannel}
                onChange={(e) =>
                  setSourceChannel(e.target.value as ChannelType)
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {CAPTURE_CHANNELS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {isMinor && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-2">
              <p className="font-semibold text-amber-900">
                DPDP Rule 10 Minor Detected (&lt;18)
              </p>
              <input
                type="text"
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
                placeholder="Guardian Full Name (Optional)"
                className="w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs"
              />
              <label className="flex items-center gap-2 text-amber-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={guardianConsentVerified}
                  onChange={(e) =>
                    setGuardianConsentVerified(e.target.checked)
                  }
                />
                <span>Verifiable guardian consent obtained</span>
              </label>
            </div>
          )}

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Initial Enquiry Note (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Scholarship interest, campus preference, etc."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              required
              checked={consentGranted}
              onChange={(e) => setConsentGranted(e.target.checked)}
            />
            <span>
              Student granted explicit DPDP-2027-v1.0 admissions counselling
              consent
            </span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-3.5 py-2 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2 font-semibold text-white disabled:opacity-60 cursor-pointer"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Save &amp; Route Lead
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
