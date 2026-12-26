"use client";

import { useMemo, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Footprints,
  Globe,
  Mail,
  MessageCircle,
  MessageSquareText,
  Phone,
  ShieldAlert,
  Video,
} from "lucide-react";
import type {
  ChannelType,
  PipelineStage,
  SafeLeadRow,
} from "@/components/cockpit/types";

interface KanbanPipelineBoardProps {
  leads: SafeLeadRow[];
  antiExfiltrationHandlers: {
    onCopy: React.ClipboardEventHandler;
    onCut: React.ClipboardEventHandler;
    onContextMenu: React.MouseEventHandler;
  };
  onStageMoved: (
    leadId: string,
    previousStage: PipelineStage,
    nextStage: PipelineStage
  ) => Promise<void>;
  onOpenInCockpit: (leadId: string) => void;
}

const ACTIVE_STAGES: Array<{
  key: PipelineStage;
  label: string;
  headerBg: string;
  accentBorder: string;
  countPill: string;
}> = [
  {
    key: "NEW_LEAD",
    label: "New Lead",
    headerBg: "bg-sky-50 border-sky-200",
    accentBorder: "border-t-sky-500",
    countPill: "bg-sky-100 text-sky-800",
  },
  {
    key: "ATTEMPTED",
    label: "Attempted",
    headerBg: "bg-slate-50 border-slate-200",
    accentBorder: "border-t-slate-500",
    countPill: "bg-slate-200 text-slate-800",
  },
  {
    key: "CONNECTED",
    label: "Connected",
    headerBg: "bg-indigo-50 border-indigo-200",
    accentBorder: "border-t-indigo-500",
    countPill: "bg-indigo-100 text-indigo-800",
  },
  {
    key: "COUNSELLING",
    label: "Counselling",
    headerBg: "bg-violet-50 border-violet-200",
    accentBorder: "border-t-violet-500",
    countPill: "bg-violet-100 text-violet-800",
  },
  {
    key: "APPLICATION_STARTED",
    label: "Application",
    headerBg: "bg-amber-50 border-amber-200",
    accentBorder: "border-t-amber-500",
    countPill: "bg-amber-100 text-amber-900",
  },
  {
    key: "ENROLLED",
    label: "Enrolled",
    headerBg: "bg-emerald-50 border-emerald-200",
    accentBorder: "border-t-emerald-500",
    countPill: "bg-emerald-100 text-emerald-800",
  },
];

const CHANNEL_ICON: Record<
  ChannelType,
  React.ComponentType<{ className?: string }>
> = {
  CALL: Phone,
  WHATSAPP: MessageCircle,
  SMS: MessageSquareText,
  EMAIL: Mail,
  WEB_CHAT: Globe,
  VIDEO: Video,
  WALK_IN: Footprints,
};

function isSlaBreached(lead: SafeLeadRow): boolean {
  return (
    lead.stage === "NEW_LEAD" &&
    !lead.firstContactedAt &&
    new Date(lead.slaDueAt).getTime() < Date.now()
  );
}

export function KanbanPipelineBoard({
  leads,
  antiExfiltrationHandlers,
  onStageMoved,
  onOpenInCockpit,
}: KanbanPipelineBoardProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<PipelineStage | null>(
    null
  );
  const [lostExpanded, setLostExpanded] = useState(false);

  const grouped = useMemo(() => {
    const map: Record<PipelineStage, SafeLeadRow[]> = {
      NEW_LEAD: [],
      ATTEMPTED: [],
      CONNECTED: [],
      COUNSELLING: [],
      APPLICATION_STARTED: [],
      ENROLLED: [],
      LOST: [],
    };
    for (const lead of leads) {
      map[lead.stage].push(lead);
    }
    return map;
  }, [leads]);

  const totalVisible = Math.max(leads.length, 1);
  const stageKeys = ACTIVE_STAGES.map((s) => s.key);

  function handleDrop(targetStage: PipelineStage) {
    setDragOverStage(null);
    if (!draggingId) return;
    const draggedLead = leads.find((l) => l.id === draggingId);
    setDraggingId(null);
    if (!draggedLead || draggedLead.stage === targetStage) return;
    void onStageMoved(draggedLead.id, draggedLead.stage, targetStage);
  }

  return (
    <div
      {...antiExfiltrationHandlers}
      className="flex-1 min-h-0 flex flex-col gap-4 p-4 overflow-y-auto bg-[#F8FAFC]"
    >
      {/* 6 Active Stage Columns */}
      <div className="flex-1 min-h-[420px] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 items-start">
        {ACTIVE_STAGES.map((stage, stageIdx) => {
          const cards = grouped[stage.key];
          const pct = Math.round((cards.length / totalVisible) * 100);
          const isDropTarget = dragOverStage === stage.key;

          return (
            <section
              key={stage.key}
              onDragOver={(e) => {
                e.preventDefault();
                if (dragOverStage !== stage.key) {
                  setDragOverStage(stage.key);
                }
              }}
              onDragLeave={() => {
                if (dragOverStage === stage.key) {
                  setDragOverStage(null);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                handleDrop(stage.key);
              }}
              className={`flex flex-col rounded-2xl border border-t-4 bg-white/90 shadow-xs transition-all min-h-[380px] max-h-[calc(100vh-225px)] ${
                stage.accentBorder
              } ${
                isDropTarget
                  ? "border-indigo-400 ring-2 ring-indigo-300/70 bg-indigo-50/40"
                  : "border-slate-200"
              }`}
            >
              {/* Column Header */}
              <div
                className={`px-3 py-2.5 border-b rounded-t-xl flex items-center justify-between gap-1.5 shrink-0 ${stage.headerBg}`}
              >
                <div className="min-w-0">
                  <h3 className="text-xs font-bold text-slate-900 truncate">
                    {stage.label}
                  </h3>
                  <p className="text-[10px] font-mono text-slate-500">
                    {pct}% of queue
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold font-mono ${stage.countPill}`}
                >
                  {cards.length}
                </span>
              </div>

              {/* Cards List */}
              <div className="flex-1 overflow-y-auto p-2 space-y-2">
                {cards.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 py-8 px-2 text-center text-[11px] text-slate-400">
                    Drop lead card here
                  </div>
                ) : (
                  cards.map((lead) => {
                    const breached = isSlaBreached(lead);
                    const erased = lead.consentStatus === "ERASED";
                    const minorLocked =
                      lead.isMinor && !lead.guardianConsentVerified;
                    const Icon = CHANNEL_ICON[lead.sourceChannel] ?? Globe;
                    const canStepBack = stageIdx > 0;
                    const canStepForward = stageIdx < stageKeys.length - 1;

                    return (
                      <article
                        key={lead.id}
                        draggable={!erased}
                        onDragStart={() => setDraggingId(lead.id)}
                        onDragEnd={() => {
                          setDraggingId(null);
                          setDragOverStage(null);
                        }}
                        className={`rounded-xl border p-2.5 space-y-2 transition-all shadow-xs select-none ${
                          draggingId === lead.id
                            ? "opacity-50 scale-[0.98] border-indigo-400"
                            : ""
                        } ${
                          erased
                            ? "bg-slate-50 border-slate-200 text-slate-500 italic"
                            : "bg-white border-slate-200 hover:border-indigo-300 cursor-grab active:cursor-grabbing"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <h4 className="text-xs font-bold text-slate-900 leading-snug break-words">
                            {lead.fullName}
                          </h4>
                          <span
                            title={`Source: ${lead.sourceChannel}`}
                            className="shrink-0 p-1 rounded-md bg-slate-100 text-slate-600"
                          >
                            <Icon className="w-3 h-3" />
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-1.5 flex-wrap">
                          <span className="inline-flex max-w-full truncate rounded-md bg-indigo-50 border border-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                            {lead.programInterest}
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">
                            {lead.phoneMasked}
                          </span>
                        </div>

                        {(breached || minorLocked || erased) && (
                          <div className="flex flex-wrap gap-1">
                            {breached && (
                              <span className="inline-flex items-center rounded bg-rose-100 border border-rose-200 px-1.5 py-0.5 text-[9px] font-bold text-rose-800 animate-pulse">
                                SLA BREACHED
                              </span>
                            )}
                            {minorLocked && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 border border-amber-200 px-1.5 py-0.5 text-[9px] font-bold text-amber-900">
                                <ShieldAlert className="w-2.5 h-2.5" />
                                Minor &lt;18 Lock
                              </span>
                            )}
                            {erased && (
                              <span className="inline-flex items-center rounded bg-slate-200 px-1.5 py-0.5 text-[9px] font-semibold text-slate-700 not-italic">
                                DPDP Erased
                              </span>
                            )}
                          </div>
                        )}

                        {/* Quick-Advance Buttons + Open in Cockpit */}
                        <div className="pt-1.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-1">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={!canStepBack || erased}
                              onClick={() =>
                                void onStageMoved(
                                  lead.id,
                                  lead.stage,
                                  stageKeys[stageIdx - 1]
                                )
                              }
                              title="Move to previous stage"
                              className="p-1 rounded border border-slate-200 bg-slate-50 hover:bg-slate-200 text-slate-700 disabled:opacity-30 cursor-pointer"
                            >
                              <ChevronLeft className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={!canStepForward || erased}
                              onClick={() =>
                                void onStageMoved(
                                  lead.id,
                                  lead.stage,
                                  stageKeys[stageIdx + 1]
                                )
                              }
                              title="Advance to next stage"
                              className="p-1 rounded border border-slate-200 bg-slate-50 hover:bg-indigo-100 hover:border-indigo-300 text-slate-700 disabled:opacity-30 cursor-pointer"
                            >
                              <ChevronRight className="w-3 h-3" />
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => onOpenInCockpit(lead.id)}
                            className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-indigo-700 hover:text-indigo-900 cursor-pointer"
                          >
                            Open in Cockpit
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* Collapsible LOST Drawer */}
      <section
        onDragOver={(e) => {
          e.preventDefault();
          if (dragOverStage !== "LOST") setDragOverStage("LOST");
        }}
        onDragLeave={() => {
          if (dragOverStage === "LOST") setDragOverStage(null);
        }}
        onDrop={(e) => {
          e.preventDefault();
          handleDrop("LOST");
        }}
        className={`rounded-2xl border bg-white shadow-xs overflow-hidden shrink-0 transition-all ${
          dragOverStage === "LOST"
            ? "border-rose-400 ring-2 ring-rose-200 bg-rose-50/40"
            : "border-slate-200"
        }`}
      >
        <button
          type="button"
          onClick={() => setLostExpanded((v) => !v)}
          className="w-full px-4 py-2.5 flex items-center justify-between gap-2 bg-rose-50/60 hover:bg-rose-50 text-xs font-bold text-rose-900 cursor-pointer"
        >
          <span className="flex items-center gap-2">
            Closed / Lost Drawer
            <span className="rounded-full bg-rose-100 border border-rose-200 px-2 py-0.5 text-[10px] font-mono text-rose-800">
              {grouped.LOST.length}
            </span>
            <span className="font-normal text-[11px] text-rose-700 hidden sm:inline">
              (Drop a card here to mark LOST)
            </span>
          </span>
          {lostExpanded ? (
            <ChevronUp className="w-4 h-4 text-rose-700" />
          ) : (
            <ChevronDown className="w-4 h-4 text-rose-700" />
          )}
        </button>

        {lostExpanded && (
          <div className="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 border-t border-rose-100">
            {grouped.LOST.length === 0 ? (
              <p className="text-xs text-slate-400 col-span-full py-2 text-center">
                No lost or dropped leads in this queue.
              </p>
            ) : (
              grouped.LOST.map((lead) => (
                <div
                  key={lead.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p
                      className={`font-semibold truncate ${
                        lead.consentStatus === "ERASED"
                          ? "text-slate-500 italic"
                          : "text-slate-800"
                      }`}
                    >
                      {lead.fullName}
                    </p>
                    <p className="text-[10px] font-mono text-slate-500">
                      {lead.programInterest} • {lead.phoneMasked}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenInCockpit(lead.id)}
                    className="shrink-0 rounded-lg border border-slate-300 bg-white hover:bg-indigo-50 px-2 py-1 text-[10px] font-semibold text-indigo-700 cursor-pointer"
                  >
                    Open →
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </section>
    </div>
  );
}
