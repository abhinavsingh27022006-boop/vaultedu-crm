"use client";

import { useMemo, useState } from "react";
import {
  ArrowRight,
  BellRing,
  CalendarCheck2,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  Loader2,
  MapPin,
  Phone,
  Video,
  XCircle,
} from "lucide-react";
import type {
  MeetingChannel,
  ScheduledMeetingItem,
} from "@/components/cockpit/types";

type AgendaFilter = "TODAY" | "UPCOMING" | "ALL" | "DONE";

interface ScheduleAgendaViewProps {
  meetings: ScheduledMeetingItem[];
  loading: boolean;
  onOpenNewSchedule: () => void;
  onOpenVideoRoom: (joinUrl: string, roomId: string) => void;
  onOpenDossier: (leadId: string) => void;
  onMeetingChanged: () => Promise<void> | void;
  onToast: (
    tone: "success" | "error" | "warning" | "info",
    title: string,
    description: string
  ) => void;
}

function getIstDateKey(d: Date): string {
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

function formatIstRange(iso: string, durationMins: number): string {
  const start = new Date(iso);
  if (Number.isNaN(start.getTime())) return iso;
  const end = new Date(start.getTime() + durationMins * 60_000);
  const fmt = (d: Date) =>
    d.toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Kolkata",
    });
  return `${fmt(start)} – ${fmt(end)}`;
}

function formatIstDateLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    timeZone: "Asia/Kolkata",
  });
}

function getRelativeBadge(
  meeting: ScheduledMeetingItem,
  nowMs: number
): { label: string; cls: string } {
  if (meeting.status === "COMPLETED") {
    return {
      label: "Completed",
      cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    };
  }
  if (meeting.status === "CANCELLED") {
    return {
      label: "Cancelled",
      cls: "bg-slate-100 text-slate-600 border-slate-200",
    };
  }

  const diffMs = new Date(meeting.scheduledAt).getTime() - nowMs;
  const endDiffMs = diffMs + meeting.durationMins * 60_000;

  if (endDiffMs < 0) {
    const minsAgo = Math.round(Math.abs(diffMs) / 60_000);
    const txt =
      minsAgo >= 60
        ? `Overdue ${Math.round(minsAgo / 60)}h`
        : `Overdue ${minsAgo}m`;
    return {
      label: txt,
      cls: "bg-rose-100 text-rose-800 border-rose-200",
    };
  }
  if (diffMs <= 0 && endDiffMs >= 0) {
    return {
      label: "Happening Now",
      cls: "bg-emerald-600 text-white border-emerald-700 animate-pulse",
    };
  }
  const minsLeft = Math.round(diffMs / 60_000);
  if (minsLeft < 60) {
    return {
      label: `In ${minsLeft} mins`,
      cls: "bg-amber-100 text-amber-900 border-amber-200",
    };
  }
  const hoursLeft = Math.round(minsLeft / 60);
  if (hoursLeft < 24) {
    return {
      label: `In ${hoursLeft}h`,
      cls: "bg-indigo-50 text-indigo-800 border-indigo-200",
    };
  }
  const daysLeft = Math.round(hoursLeft / 24);
  return {
    label: `In ${daysLeft}d`,
    cls: "bg-slate-100 text-slate-700 border-slate-200",
  };
}

function getChannelMeta(ch: MeetingChannel) {
  if (ch === "VIDEO") {
    return {
      label: "VIDEO",
      cls: "bg-indigo-100 text-indigo-800 border-indigo-200",
      icon: Video,
    };
  }
  if (ch === "CALL") {
    return {
      label: "CALL",
      cls: "bg-emerald-100 text-emerald-800 border-emerald-200",
      icon: Phone,
    };
  }
  return {
    label: "WALK-IN",
    cls: "bg-amber-100 text-amber-800 border-amber-200",
    icon: MapPin,
  };
}

export function ScheduleAgendaView({
  meetings,
  loading,
  onOpenNewSchedule,
  onOpenVideoRoom,
  onOpenDossier,
  onMeetingChanged,
  onToast,
}: ScheduleAgendaViewProps) {
  const [filter, setFilter] = useState<AgendaFilter>("UPCOMING");
  const [busyId, setBusyId] = useState<string | null>(null);

  const now = new Date();
  const nowMs = now.getTime();
  const todayIstKey = getIstDateKey(now);

  const metrics = useMemo(() => {
    let todaysSessions = 0;
    let upcomingTotal = 0;
    let videoSessions = 0;
    let completed = 0;

    for (const m of meetings) {
      if (m.status === "COMPLETED") completed += 1;
      if (m.channel === "VIDEO" && m.status !== "CANCELLED") videoSessions += 1;
      if (m.status === "SCHEDULED") {
        if (getIstDateKey(new Date(m.scheduledAt)) === todayIstKey) {
          todaysSessions += 1;
        }
        if (
          new Date(m.scheduledAt).getTime() + m.durationMins * 60_000 >=
          nowMs
        ) {
          upcomingTotal += 1;
        }
      }
    }

    return { todaysSessions, upcomingTotal, videoSessions, completed };
  }, [meetings, todayIstKey, nowMs]);

  const filteredMeetings = useMemo(() => {
    return meetings.filter((m) => {
      if (filter === "TODAY") {
        return (
          getIstDateKey(new Date(m.scheduledAt)) === todayIstKey &&
          m.status !== "CANCELLED"
        );
      }
      if (filter === "UPCOMING") {
        return m.status === "SCHEDULED";
      }
      if (filter === "DONE") {
        return m.status === "COMPLETED" || m.status === "CANCELLED";
      }
      return true;
    });
  }, [meetings, filter, todayIstKey]);

  async function handleRemind(meeting: ScheduledMeetingItem) {
    setBusyId(`remind-${meeting.id}`);
    try {
      const res = await fetch(`/api/meetings/${meeting.id}/remind`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(
          "error",
          `Reminder Failed (${data?.code ?? res.status})`,
          data?.message ?? "Unable to dispatch reminder."
        );
        return;
      }
      const modeLabel =
        data.emailDeliveryMode === "LIVE_SMTP_GMAIL"
          ? "Real SMTP Email + .ics Sent"
          : `Email + .ics (${data.emailDeliveryMode ?? "Simulated"})`;
      onToast(
        "success",
        `Reminder Pushed to ${meeting.lead.fullName}`,
        `${modeLabel} • Portal Pop-Up Card Sent • WhatsApp Receipt Logged`
      );
      await onMeetingChanged();
    } catch {
      onToast("error", "Network Error", "Could not send reminder.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleStatusChange(
    meeting: ScheduledMeetingItem,
    nextStatus: "COMPLETED" | "CANCELLED"
  ) {
    setBusyId(`${nextStatus}-${meeting.id}`);
    try {
      const res = await fetch(`/api/meetings/${meeting.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(
          "error",
          "Update Failed",
          data?.message ?? "Unable to update meeting status."
        );
        return;
      }
      onToast(
        "success",
        nextStatus === "COMPLETED" ? "Session Marked Completed" : "Session Cancelled",
        `${meeting.title} • ${meeting.lead.fullName}`
      );
      await onMeetingChanged();
    } catch {
      onToast("error", "Network Error", "Could not update meeting.");
    } finally {
      setBusyId(null);
    }
  }

  const tabs: { id: AgendaFilter; label: string; count: number }[] = [
    { id: "TODAY", label: "Today", count: metrics.todaysSessions },
    { id: "UPCOMING", label: "Upcoming", count: metrics.upcomingTotal },
    { id: "ALL", label: "All", count: meetings.length },
    {
      id: "DONE",
      label: "Completed / Cancelled",
      count: meetings.filter(
        (m) => m.status === "COMPLETED" || m.status === "CANCELLED"
      ).length,
    },
  ];

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-[#F8FAFC] p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Top Summary Strip + Primary CTA */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1">
            <div className="rounded-xl border border-indigo-200 bg-white p-3.5 shadow-2xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Today&apos;s Sessions
              </p>
              <p className="text-2xl font-bold text-indigo-700 mt-0.5 font-mono">
                {metrics.todaysSessions}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Upcoming Total
              </p>
              <p className="text-2xl font-bold text-slate-900 mt-0.5 font-mono">
                {metrics.upcomingTotal}
              </p>
            </div>
            <div className="rounded-xl border border-violet-200 bg-white p-3.5 shadow-2xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Video Sessions
              </p>
              <p className="text-2xl font-bold text-violet-700 mt-0.5 font-mono">
                {metrics.videoSessions}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-white p-3.5 shadow-2xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Completed
              </p>
              <p className="text-2xl font-bold text-emerald-700 mt-0.5 font-mono">
                {metrics.completed}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenNewSchedule}
            className="shrink-0 inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-3 text-xs font-bold text-white shadow-sm transition-colors cursor-pointer"
          >
            <CalendarPlus className="w-4 h-4" />+ Schedule New Session
          </button>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-2 flex-wrap border-b border-slate-200 pb-3">
          {tabs.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? "bg-slate-900 text-white"
                    : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                }`}
              >
                {tab.label}
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-mono ${
                    active
                      ? "bg-white/20 text-white"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Day Timeline Cards */}
        {loading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
            Loading counselling schedule...
          </div>
        ) : filteredMeetings.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center space-y-3">
            <CalendarClock className="w-10 h-10 text-slate-300 mx-auto" />
            <h3 className="text-sm font-bold text-slate-700">
              No sessions in this view
            </h3>
            <p className="text-xs text-slate-500">
              Schedule a 1-on-1 Video, Masked Phone, or Campus Walk-In session
              with auto .ics calendar invites.
            </p>
            <button
              type="button"
              onClick={onOpenNewSchedule}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              Schedule New Session
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredMeetings.map((mtg) => {
              const chMeta = getChannelMeta(mtg.channel);
              const ChIcon = chMeta.icon;
              const rel = getRelativeBadge(mtg, nowMs);
              const isScheduled = mtg.status === "SCHEDULED";

              return (
                <article
                  key={mtg.id}
                  className={`rounded-2xl border bg-white shadow-xs overflow-hidden transition-colors ${
                    mtg.lead.isOnlineNow && isScheduled
                      ? "border-emerald-400 ring-1 ring-emerald-200"
                      : "border-slate-200"
                  }`}
                >
                  <div className="flex flex-col md:flex-row">
                    {/* Time Block Column */}
                    <div className="md:w-52 shrink-0 bg-slate-50 border-b md:border-b-0 md:border-r border-slate-200 p-4 flex flex-row md:flex-col items-center md:items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          {formatIstDateLabel(mtg.scheduledAt)}
                        </p>
                        <p className="text-sm font-bold text-slate-900 mt-0.5 font-mono">
                          {formatIstRange(mtg.scheduledAt, mtg.durationMins)}
                        </p>
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          IST • {mtg.durationMins} mins
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${rel.cls}`}
                      >
                        {rel.label}
                      </span>
                    </div>

                    {/* Details + Actions */}
                    <div className="flex-1 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${chMeta.cls}`}
                          >
                            <ChIcon className="w-3 h-3" />
                            {chMeta.label}
                          </span>
                          <h3 className="text-sm font-bold text-slate-900">
                            {mtg.title}
                          </h3>
                          {mtg.lead.isOnlineNow && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[9px] font-bold uppercase text-white">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-200 animate-pulse" />
                              ● LIVE ONLINE
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-slate-700 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-bold text-slate-900">
                            {mtg.lead.fullName}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500">
                            {mtg.lead.phoneMasked}
                          </span>
                          {mtg.lead.emailMasked && (
                            <>
                              <span className="text-slate-300">•</span>
                              <span className="font-mono text-[11px] text-slate-500">
                                {mtg.lead.emailMasked}
                              </span>
                            </>
                          )}
                          <span className="text-slate-300">•</span>
                          <span className="text-indigo-700 font-semibold">
                            {mtg.lead.programInterest}
                          </span>
                        </p>

                        {mtg.location && (
                          <p className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3" />
                            {mtg.location}
                          </p>
                        )}

                        {mtg.notesRedacted && (
                          <p className="text-xs text-slate-600 bg-slate-50 border border-slate-100 rounded-lg px-2.5 py-1.5">
                            {mtg.notesRedacted}
                          </p>
                        )}

                        {mtg.reminderSentAt && (
                          <p className="text-[10px] font-mono text-emerald-700 inline-flex items-center gap-1">
                            <CalendarCheck2 className="w-3 h-3" />
                            Last reminded:{" "}
                            {new Date(mtg.reminderSentAt).toLocaleString(
                              "en-IN",
                              {
                                day: "2-digit",
                                month: "short",
                                hour: "2-digit",
                                minute: "2-digit",
                                hour12: true,
                                timeZone: "Asia/Kolkata",
                              }
                            )}{" "}
                            IST
                          </p>
                        )}
                      </div>

                      {/* 1-Click Action Buttons */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0 lg:justify-end lg:max-w-[300px]">
                        {mtg.channel === "VIDEO" && mtg.joinUrl && isScheduled && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenVideoRoom(
                                mtg.joinUrl!,
                                `meet-${mtg.id.slice(-6)}`
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                          >
                            <Video className="w-3.5 h-3.5" />
                            Join Video Room ↗
                          </button>
                        )}

                        {isScheduled && (
                          <button
                            type="button"
                            disabled={busyId === `remind-${mtg.id}`}
                            onClick={() => void handleRemind(mtg)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-900 disabled:opacity-50 cursor-pointer"
                          >
                            {busyId === `remind-${mtg.id}` ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <BellRing className="w-3.5 h-3.5" />
                            )}
                            Ping Reminder Now
                          </button>
                        )}

                        {isScheduled && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === `COMPLETED-${mtg.id}`}
                              onClick={() =>
                                void handleStatusChange(mtg, "COMPLETED")
                              }
                              className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 disabled:opacity-50 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Mark Completed
                            </button>

                            <button
                              type="button"
                              disabled={busyId === `CANCELLED-${mtg.id}`}
                              onClick={() =>
                                void handleStatusChange(mtg, "CANCELLED")
                              }
                              className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 px-2.5 py-1.5 text-xs font-semibold text-rose-800 disabled:opacity-50 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Cancel
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() => onOpenDossier(mtg.leadId)}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer"
                        >
                          Open Dossier
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
