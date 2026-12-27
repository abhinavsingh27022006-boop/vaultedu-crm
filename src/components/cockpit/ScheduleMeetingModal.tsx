"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CalendarPlus,
  Loader2,
  MailCheck,
  MapPin,
  Phone,
  Search,
  ShieldAlert,
  Video,
  X,
} from "lucide-react";
import type {
  MeetingChannel,
  MeetingDispatchNotifications,
  SafeLeadRow,
  ScheduledMeetingItem,
} from "@/components/cockpit/types";

interface ScheduleMeetingModalProps {
  open: boolean;
  lead: SafeLeadRow | null;
  leads?: SafeLeadRow[];
  onClose: () => void;
  onScheduled: (
    meeting: ScheduledMeetingItem,
    notifications: MeetingDispatchNotifications
  ) => void;
  onError: (title: string, message: string) => void;
}

function toLocalDatetimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function ScheduleMeetingModal({
  open,
  lead,
  leads = [],
  onClose,
  onScheduled,
  onError,
}: ScheduleMeetingModalProps) {
  const [pickedLeadId, setPickedLeadId] = useState<string>("");
  const [leadSearch, setLeadSearch] = useState("");
  const [title, setTitle] = useState("");
  const [channel, setChannel] = useState<MeetingChannel>("VIDEO");
  const [scheduledLocal, setScheduledLocal] = useState("");
  const [durationMins, setDurationMins] = useState<number>(30);
  const [location, setLocation] = useState("Campus Admissions Desk");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const activeLead = useMemo(() => {
    if (lead) return lead;
    return leads.find((l) => l.id === pickedLeadId) ?? null;
  }, [lead, leads, pickedLeadId]);

  const selectableLeads = useMemo(() => {
    const q = leadSearch.trim().toLowerCase();
    return leads
      .filter((l) => l.consentStatus === "GRANTED")
      .filter((l) => {
        if (!q) return true;
        return (
          l.fullName.toLowerCase().includes(q) ||
          l.programInterest.toLowerCase().includes(q) ||
          l.phoneMasked.toLowerCase().includes(q)
        );
      });
  }, [leads, leadSearch]);

  useEffect(() => {
    if (!open) return;
    const defaultDate = new Date(Date.now() + 60 * 60_000);
    setScheduledLocal(toLocalDatetimeInput(defaultDate));
    setDurationMins(30);
    setChannel("VIDEO");
    setLocation("Campus Admissions Desk");
    setNotes("");
    setLeadSearch("");

    const initialLead =
      lead ?? leads.find((l) => l.consentStatus === "GRANTED") ?? null;
    setPickedLeadId(initialLead?.id ?? "");
    setTitle(
      initialLead
        ? `Admissions & Fee Counselling — ${initialLead.programInterest}`
        : "Admissions & Fee Counselling"
    );
  }, [open, lead, leads]);

  useEffect(() => {
    if (!open || lead || !activeLead) return;
    setTitle(`Admissions & Fee Counselling — ${activeLead.programInterest}`);
  }, [open, lead, activeLead?.id]);

  if (!open) return null;

  const consentBlocked = activeLead
    ? activeLead.consentStatus !== "GRANTED"
    : false;
  const minorLocked = Boolean(
    activeLead &&
      activeLead.isMinor &&
      !activeLead.guardianConsentVerified &&
      channel !== "WALK_IN"
  );

  function applyPreset(preset: "15M" | "1H" | "TODAY_5PM" | "TOMORROW_11AM") {
    const d = new Date();
    if (preset === "15M") {
      d.setTime(d.getTime() + 15 * 60_000);
    } else if (preset === "1H") {
      d.setTime(d.getTime() + 60 * 60_000);
    } else if (preset === "TODAY_5PM") {
      d.setHours(17, 0, 0, 0);
    } else {
      d.setDate(d.getDate() + 1);
      d.setHours(11, 0, 0, 0);
    }
    setScheduledLocal(toLocalDatetimeInput(d));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeLead || consentBlocked || minorLocked) return;
    const parsedDate = new Date(scheduledLocal);
    if (Number.isNaN(parsedDate.getTime())) {
      onError("Invalid Date", "Please select a valid date and time slot.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/meetings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId: activeLead.id,
          title: title.trim(),
          channel,
          scheduledAt: parsedDate.toISOString(),
          durationMins,
          location: channel === "WALK_IN" ? location.trim() : undefined,
          notes: notes.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onError(
          `Scheduling Blocked (${data?.code ?? res.status})`,
          data?.message ?? "Unable to schedule counselling session."
        );
        return;
      }
      onScheduled(
        data.meeting as ScheduledMeetingItem,
        data.notifications as MeetingDispatchNotifications
      );
      onClose();
    } catch {
      onError("Network Error", "Could not reach /api/meetings.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="bg-slate-950 text-white px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-lg bg-indigo-500/25 text-indigo-300 shrink-0">
              <CalendarPlus className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold truncate">
                Schedule Counselling Session
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                Auto-sends Email + .ics Calendar Invite • Portal Pop-Up •
                WhatsApp Receipt
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto p-5 space-y-4 text-xs"
        >
          {/* Student Selector (if opened from Agenda View without a fixed lead) */}
          {!lead && (
            <div className="space-y-2">
              <label className="block font-bold text-slate-700">
                Select Student Lead (Masked Zero-PII)
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={leadSearch}
                  onChange={(e) => setLeadSearch(e.target.value)}
                  placeholder="Filter student by name, program, or masked phone..."
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 pl-8 pr-3 py-1.5 text-xs focus:border-indigo-500 focus:bg-white focus:outline-none"
                />
              </div>
              <select
                required
                value={pickedLeadId}
                onChange={(e) => setPickedLeadId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900"
              >
                {selectableLeads.length === 0 ? (
                  <option value="">No eligible leads match filter</option>
                ) : (
                  selectableLeads.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.isOnlineNow ? "● LIVE • " : ""}
                      {item.fullName} — {item.programInterest} (
                      {item.phoneMasked})
                    </option>
                  ))
                )}
              </select>
            </div>
          )}

          {/* Masked Student Header Card */}
          {activeLead && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-bold text-slate-900">
                    {activeLead.fullName}
                  </span>
                  {activeLead.isOnlineNow && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[9px] font-bold uppercase text-white">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-200 animate-pulse" />
                      Live Online
                    </span>
                  )}
                </div>
                <p className="text-[11px] font-mono text-slate-600 truncate">
                  {activeLead.phoneMasked} •{" "}
                  {activeLead.emailMasked ?? "No email on file"}
                </p>
              </div>
              {activeLead.allowLiveEmail && (
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 border border-indigo-200 px-2.5 py-0.5 text-[10px] font-bold text-indigo-800 shrink-0">
                  <MailCheck className="w-3 h-3" />
                  Real Email + .ics Invite Active
                </span>
              )}
            </div>
          )}

          {/* DPDP Guards */}
          {consentBlocked && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800 font-semibold flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              Scheduling blocked: DPDP consent withdrawn or erased.
            </div>
          )}

          {!consentBlocked && minorLocked && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900 font-semibold flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              DPDP Rule 10: Minor (&lt;18) requires guardian verification for
              remote VIDEO/CALL. Choose Campus Walk-In or verify guardian first.
            </div>
          )}

          {/* Session Title */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Session Title
            </label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Admissions & Fee Counselling"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {/* Channel Selector */}
          <div className="space-y-1.5">
            <label className="block font-bold text-slate-700">
              Meeting Channel
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  {
                    id: "VIDEO",
                    label: "Video Call",
                    sub: "Auto Jitsi Link",
                    icon: Video,
                    activeCls:
                      "border-indigo-600 bg-indigo-50 text-indigo-900 ring-1 ring-indigo-500",
                  },
                  {
                    id: "CALL",
                    label: "Masked Phone",
                    sub: "Server-Resolved",
                    icon: Phone,
                    activeCls:
                      "border-emerald-600 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-500",
                  },
                  {
                    id: "WALK_IN",
                    label: "Campus Walk-In",
                    sub: "On-Prem Desk",
                    icon: MapPin,
                    activeCls:
                      "border-amber-600 bg-amber-50 text-amber-900 ring-1 ring-amber-500",
                  },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = channel === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setChannel(opt.id)}
                    className={`rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                      active
                        ? opt.activeCls
                        : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-bold text-xs">
                      <Icon className="w-3.5 h-3.5" />
                      {opt.label}
                    </div>
                    <p className="text-[10px] opacity-75 mt-0.5">{opt.sub}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick Time Presets + Datetime Input */}
          <div className="space-y-2">
            <label className="block font-bold text-slate-700">
              Date &amp; Time (Local / IST)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "15M", label: "+15 Mins" },
                  { id: "1H", label: "+1 Hour" },
                  { id: "TODAY_5PM", label: "Today 5:00 PM" },
                  { id: "TOMORROW_11AM", label: "Tomorrow 11:00 AM" },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className="rounded-full border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 text-[11px] font-semibold text-indigo-800 cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
            <input
              type="datetime-local"
              required
              value={scheduledLocal}
              onChange={(e) => setScheduledLocal(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {/* Duration */}
          <div className="space-y-1.5">
            <label className="block font-bold text-slate-700">Duration</label>
            <div className="grid grid-cols-4 gap-2">
              {[15, 30, 45, 60].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setDurationMins(mins)}
                  className={`rounded-lg border py-1.5 text-xs font-bold cursor-pointer ${
                    durationMins === mins
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {mins}m
                </button>
              ))}
            </div>
          </div>

          {/* Location (for Walk-In) */}
          {channel === "WALK_IN" && (
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Campus Desk / Location
              </label>
              <input
                type="text"
                maxLength={120}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Campus Admissions Desk"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}

          {/* Agenda Notes */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Agenda Notes{" "}
              <span className="font-normal text-slate-500">
                (Inline phone/email/Aadhaar automatically scrubbed server-side)
              </span>
            </label>
            <textarea
              rows={2}
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Walk through B.Tech fee slabs, hostel options, and scholarship eligibility..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {/* Actions */}
          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                submitting ||
                !activeLead ||
                consentBlocked ||
                minorLocked ||
                title.trim().length < 3
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-bold text-white shadow-xs disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CalendarPlus className="w-3.5 h-3.5" />
              )}
              Schedule &amp; Send Invites
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
