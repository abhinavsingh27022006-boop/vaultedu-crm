"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckSquare,
  Compass,
  ExternalLink,
  RotateCcw,
  Square,
  X,
} from "lucide-react";

const STORAGE_KEY = "vaultedu_demo_tour_v3";

interface TourStep {
  id: string;
  title: string;
  talkingPoint: string;
  actions: Array<{
    label: string;
    href: string;
    newTab?: boolean;
  }>;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: "step-perimeter",
    title: "Zero-Trust Perimeter & Copy Lock",
    talkingPoint:
      'Click "Simulate Home IP" or press Ctrl+C anywhere to see instant blocking & SHA-256 logging.',
    actions: [{ label: "Cockpit", href: "/dashboard" }],
  },
  {
    id: "step-zero-pii",
    title: "Zero-PII Proof (No Raw Phone in Browser)",
    talkingPoint:
      'Open any student and click "Zero-Trust Proof" to prove raw phone/email never leave the server.',
    actions: [{ label: "Cockpit", href: "/dashboard" }],
  },
  {
    id: "step-portal-warm",
    title: "Live Student Portal + Warm-Lead Pinning",
    talkingPoint:
      "Open Student Portal in Tab 2, click Quick-Fill & Download Brochure — watch them jump to #1 as LIVE ONLINE.",
    actions: [{ label: "Open Portal", href: "/widget", newTab: true }],
  },
  {
    id: "step-email-video",
    title: "Real Email + .ics Schedule & Video Handoff",
    talkingPoint:
      'Click "Schedule Meeting" or push a Live Video room — sends real SMTP email + desktop pop-up.',
    actions: [{ label: "Cockpit", href: "/dashboard" }],
  },
  {
    id: "step-ai-minor",
    title: "Privacy-Safe AI & Under-18 Minor Lock",
    talkingPoint:
      'Filter "Minors <18" to see DPDP Rule 10 lock; run Gemini "Catch Me Up" on an adult lead.',
    actions: [{ label: "Cockpit", href: "/dashboard" }],
  },
  {
    id: "step-team-sla",
    title: "Team Lead SLA Radar & Encrypted CSV Import",
    talkingPoint:
      "Auto-reassign overdue leads and import sample CSV while Bulk Export stays 403-blocked.",
    actions: [{ label: "Team Lead", href: "/team" }],
  },
  {
    id: "step-gov-econ",
    title: "Manager Governance, Staff Provisioning & ₹58/Seat Economics",
    talkingPoint:
      "Onboard/suspend staff (8s kill-switch), verify SHA-256 ledger, and test ₹/seat sliders.",
    actions: [
      { label: "Governance", href: "/governance" },
      { label: "Economics", href: "/economics", newTab: true },
    ],
  },
];

export function DemoTourWidget() {
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [completed, setCompleted] = useState<string[]>([]);

  // Hydrate checkmarks from sessionStorage after mount (hydration-safe)
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const validIds = new Set(TOUR_STEPS.map((s) => s.id));
        setCompleted(
          parsed.filter(
            (id): id is string => typeof id === "string" && validIds.has(id)
          )
        );
      }
    } catch {
      // Ignore storage access or parse errors
    }
  }, []);

  function persistCompleted(next: string[]) {
    setCompleted(next);
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }

  function toggleStep(id: string) {
    if (completed.includes(id)) {
      persistCompleted(completed.filter((item) => item !== id));
    } else {
      persistCompleted([...completed, id]);
    }
  }

  function handleReset() {
    persistCompleted([]);
  }

  const doneCount = completed.length;
  const totalCount = TOUR_STEPS.length;
  const pct = Math.round((doneCount / totalCount) * 100);

  if (hidden) {
    return (
      <button
        type="button"
        onClick={() => setHidden(false)}
        title="Show Demo Guide"
        aria-label="Show Demo Guide"
        className="fixed bottom-3 left-3 z-40 print:hidden inline-flex items-center justify-center w-8 h-8 rounded-full border border-slate-700 bg-slate-900/80 text-slate-300 opacity-35 hover:opacity-100 hover:bg-slate-900 shadow-lg transition-opacity cursor-pointer"
      >
        <Compass className="w-4 h-4" />
      </button>
    );
  }

  if (!open) {
    return (
      <div className="fixed bottom-3 left-3 z-40 print:hidden inline-flex items-center rounded-full border border-slate-700 bg-slate-950/95 text-white shadow-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 pl-3.5 pr-2.5 py-2 text-xs font-semibold hover:bg-slate-800/90 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Compass className="w-3.5 h-3.5 text-emerald-400" />
          <span>
            Demo Guide ({doneCount}/{totalCount})
          </span>
        </button>
        <button
          type="button"
          onClick={() => setHidden(true)}
          title="Hide Demo Guide (reload page to restore)"
          aria-label="Hide Demo Guide"
          className="pr-2.5 pl-1.5 py-2 text-slate-400 hover:text-white hover:bg-slate-800/90 border-l border-slate-800 transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Demo Tour & Talking Points"
      className="fixed bottom-3 left-3 z-40 print:hidden w-80 max-w-[calc(100vw-2rem)] max-h-[70vh] flex flex-col rounded-2xl border border-slate-700/80 bg-white shadow-2xl overflow-hidden"
    >
      {/* Header */}
      <div className="bg-slate-950 text-white px-4 py-3 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Compass className="w-4 h-4 text-emerald-400 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-xs font-bold leading-tight truncate">
              Demo Tour &amp; Talking Points
            </h2>
            <p className="text-[10px] text-slate-400">
              {doneCount} of {totalCount} checkpoints completed
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {doneCount > 0 && (
            <button
              type="button"
              onClick={handleReset}
              title="Reset checklist"
              className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen(false)}
            title="Collapse Demo Guide"
            aria-label="Collapse Demo Guide"
            className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-1 bg-slate-100 shrink-0">
        <div
          className="h-full bg-emerald-500 transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Scrollable Checklist */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
        {TOUR_STEPS.map((step, index) => {
          const isDone = completed.includes(step.id);
          return (
            <div
              key={step.id}
              className={`px-3.5 py-2.5 transition-colors ${
                isDone ? "bg-emerald-50/40" : "bg-white hover:bg-slate-50/70"
              }`}
            >
              <div className="flex items-start gap-2">
                <button
                  type="button"
                  onClick={() => toggleStep(step.id)}
                  aria-label={`Mark "${step.title}" as ${isDone ? "incomplete" : "complete"}`}
                  className="mt-0.5 shrink-0 text-indigo-600 hover:text-indigo-800 cursor-pointer"
                >
                  {isDone ? (
                    <CheckSquare className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400" />
                  )}
                </button>
                <div className="min-w-0 flex-1 space-y-1">
                  <button
                    type="button"
                    onClick={() => toggleStep(step.id)}
                    className={`text-left text-[11px] font-bold leading-snug block cursor-pointer ${
                      isDone
                        ? "text-emerald-900 line-through decoration-emerald-500/70"
                        : "text-slate-900"
                    }`}
                  >
                    {index + 1}. {step.title}
                  </button>
                  <p className="text-[11px] text-slate-600 leading-snug">
                    {step.talkingPoint}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {step.actions.map((action) =>
                      action.newTab ? (
                        <Link
                          key={`${step.id}-${action.href}`}
                          href={action.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-cyan-200 bg-cyan-50 hover:bg-cyan-100 px-2 py-0.5 text-[10px] font-semibold text-cyan-800 transition-colors"
                        >
                          {action.label}
                          <ExternalLink className="w-2.5 h-2.5" />
                        </Link>
                      ) : (
                        <Link
                          key={`${step.id}-${action.href}`}
                          href={action.href}
                          className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 transition-colors"
                        >
                          {action.label}
                          <ArrowRight className="w-2.5 h-2.5" />
                        </Link>
                      )
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer */}
      <div className="border-t border-slate-100 bg-slate-50 px-3.5 py-2 flex items-center justify-between text-[10px] text-slate-500 shrink-0">
        <span>Saved for this browser tab</span>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setHidden(true);
          }}
          className="font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          Hide pill
        </button>
      </div>
    </aside>
  );
}
