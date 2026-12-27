"use client";

import { useMemo, useState } from "react";
import { Plus, Search, Lock, MessageSquare, Zap } from "lucide-react";
import { STAGE_BADGE_MAP, type SafeLeadRow } from "@/components/cockpit/types";

type QueueFilter =
  | "ALL"
  | "ONLINE"
  | "SLA_BREACH"
  | "MINORS"
  | "NEW"
  | "COUNSELLING";

interface LeadQueuePaneProps {
  leads: SafeLeadRow[];
  totalLeads: number;
  selectedLeadId: string | null;
  onSelectLead: (leadId: string) => void;
  onOpenCapture: () => void;
}

function isSlaBreached(lead: SafeLeadRow): boolean {
  return (
    lead.stage === "NEW_LEAD" &&
    !lead.firstContactedAt &&
    new Date(lead.slaDueAt).getTime() < Date.now()
  );
}

export function LeadQueuePane({
  leads,
  totalLeads,
  selectedLeadId,
  onSelectLead,
  onOpenCapture,
}: LeadQueuePaneProps) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<QueueFilter>("ALL");

  const onlineCount = useMemo(
    () => leads.filter((l) => Boolean(l.isOnlineNow)).length,
    [leads]
  );

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((lead) => {
      if (q) {
        const matchesText =
          lead.fullName.toLowerCase().includes(q) ||
          lead.programInterest.toLowerCase().includes(q) ||
          (lead.lastActivity ?? "").toLowerCase().includes(q);
        if (!matchesText) return false;
      }

      if (filter === "ONLINE") return Boolean(lead.isOnlineNow);
      if (filter === "SLA_BREACH") return isSlaBreached(lead);
      if (filter === "MINORS") return lead.isMinor;
      if (filter === "NEW") return lead.stage === "NEW_LEAD";
      if (filter === "COUNSELLING") return lead.stage === "COUNSELLING";
      return true;
    });
  }, [leads, search, filter]);

  const filterChips: { id: QueueFilter; label: string }[] = [
    { id: "ONLINE", label: `Live Online (${onlineCount})` },
    { id: "ALL", label: "All" },
    { id: "SLA_BREACH", label: "SLA Breach" },
    { id: "MINORS", label: "Minors <18" },
    { id: "NEW", label: "New" },
    { id: "COUNSELLING", label: "Counselling" },
  ];

  return (
    <aside className="w-full lg:w-[290px] xl:w-[320px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col lg:h-full min-h-0">
      {/* Queue Header */}
      <div className="p-3.5 border-b border-slate-200 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Lead Queue ({filteredLeads.length}/{totalLeads})
            </h2>
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 mt-0.5">
              <Lock className="w-3 h-3 text-emerald-600" />
              Capped 25/page • No Export
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenCapture}
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Capture Lead
          </button>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or program..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
          />
        </div>

        {/* Filter Chips */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {filterChips.map((chip) => {
            const isOnlineChip = chip.id === "ONLINE";
            const isActive = filter === chip.id;
            const glow = isOnlineChip && onlineCount > 0;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilter(chip.id)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                  isOnlineChip
                    ? isActive
                      ? "bg-emerald-600 text-white shadow-xs ring-2 ring-emerald-300"
                      : glow
                        ? "bg-emerald-100 text-emerald-900 border border-emerald-400 shadow-xs ring-1 ring-emerald-300/70 hover:bg-emerald-200"
                        : "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                    : isActive
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {isOnlineChip && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isActive
                        ? "bg-white animate-pulse"
                        : glow
                          ? "bg-emerald-600 animate-pulse"
                          : "bg-emerald-400"
                    }`}
                  />
                )}
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Lead Cards */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-100 max-h-80 lg:max-h-none pb-14">
        {filteredLeads.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            No leads match your current filter.
          </div>
        ) : (
          filteredLeads.map((lead) => {
            const active = lead.id === selectedLeadId;
            const online = Boolean(lead.isOnlineNow);
            const breached = isSlaBreached(lead);
            const stageClass =
              STAGE_BADGE_MAP[lead.stage] ??
              "bg-slate-100 text-slate-700 border-slate-200";

            return (
              <button
                key={lead.id}
                type="button"
                onClick={() => onSelectLead(lead.id)}
                className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                  online
                    ? active
                      ? "border-l-4 border-l-emerald-500 bg-emerald-50/90 ring-1 ring-inset ring-indigo-300"
                      : "border-l-4 border-l-emerald-500 bg-emerald-50/40 hover:bg-emerald-50/75"
                    : active
                      ? "bg-indigo-50/80 border-l-4 border-l-indigo-600"
                      : "hover:bg-slate-50 border-l-4 border-l-transparent"
                }`}
              >
                {online && (
                  <div className="mb-1.5 flex items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white shadow-2xs">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-200 animate-pulse" />
                      ● LIVE ONLINE • WARM
                    </span>
                  </div>
                )}

                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 leading-tight">
                    {lead.fullName}
                  </span>
                  <span
                    className={`shrink-0 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border ${stageClass}`}
                  >
                    {lead.stage}
                  </span>
                </div>

                <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                  <span className="truncate font-medium text-slate-700">
                    {lead.programInterest}
                  </span>
                  <span className="font-mono text-[11px] shrink-0 ml-2">
                    {lead.phoneMasked}
                  </span>
                </div>

                {online && lead.lastActivity && (
                  <div className="mt-1.5 flex items-center gap-1 rounded-md bg-emerald-100/80 border border-emerald-200 px-2 py-0.5 text-[10px] font-medium text-emerald-900">
                    <Zap className="w-3 h-3 text-emerald-600 shrink-0" />
                    <span className="truncate">{lead.lastActivity}</span>
                  </div>
                )}

                <div className="mt-2 flex items-center justify-between gap-1.5 flex-wrap">
                  <div className="flex items-center gap-1 flex-wrap">
                    {breached && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-200 text-[10px] font-bold animate-pulse">
                        SLA BREACHED
                      </span>
                    )}
                    {lead.isMinor && (
                      <span
                        className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                          lead.guardianConsentVerified
                            ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                            : "bg-amber-100 text-amber-800 border-amber-200"
                        }`}
                      >
                        {lead.guardianConsentVerified
                          ? "Minor <18 • Verified"
                          : "Minor <18 • Lock"}
                      </span>
                    )}
                    {lead.consentStatus === "ERASED" && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-semibold">
                        DPDP Erased
                      </span>
                    )}
                  </div>

                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                    <MessageSquare className="w-3 h-3" />
                    {lead.interactionCount ?? 0}
                  </span>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
