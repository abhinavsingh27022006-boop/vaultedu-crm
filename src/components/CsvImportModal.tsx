"use client";

import { useRef, useState } from "react";
import {
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import type { SafeLeadRow } from "@/components/cockpit/types";

interface CsvImportSummary {
  totalRows: number;
  created: number;
  deduplicated: number;
  skippedNoConsent: number;
  skippedInvalid: number;
  minorsLocked: number;
  sourcePortal: string;
}

interface CsvImportModalProps {
  open: boolean;
  onClose: () => void;
  onImported: (summary: CsvImportSummary) => void;
}

const SOURCE_PORTALS = [
  "Shiksha.com",
  "Collegedunia",
  "Meta Lead Ads",
  "Google Search Ads",
  "Education Fair",
];

// 8 realistic Indian higher-ed rows:
// - 4 fresh adult leads (MBA/B.Tech/BBA/Data Science)
// - 2 under-18 minor leads (age 17, NEET/B.Tech) -> DPDP Rule 10 auto-locked
// - 1 duplicate matching seeded lead Aarav Mehta (9876543210) -> deduplicated
// - 1 row with consentGranted=false -> DPDP Rule 3 auto-rejected
const SAMPLE_8_LEAD_CSV = [
  "fullName,age,phone,email,programInterest,campusOrTrack,consentGranted",
  "Nikhil Bansal,22,9123456101,nikhil.bansal@example.in,MBA Finance,Gurgaon Campus,true",
  "Tanvi Kulkarni,21,9123456102,tanvi.k@example.in,B.Tech CSE,Noida Campus,true",
  "Siddharth Rao,20,9123456103,siddharth.rao@example.in,BBA Honors,Bengaluru Hub,true",
  "Meera Krishnan,24,9123456104,meera.k@example.in,PGP Data Science,Hybrid Online,true",
  "Aryan Deshpande,17,9123456105,aryan.d@example.in,NEET-UG 2027,Pune Campus,true",
  "Kavya Nair,17,9123456106,kavya.nair@example.in,B.Tech AI,Noida Campus,true",
  "Aarav Mehta Repeat,22,9876543210,aarav.mehta@gmail.com,MBA Marketing,Gurgaon Campus,yes",
  "No Consent Lead,23,9123456108,noconsent@example.in,MBA Finance,Mumbai Hub,false",
].join("\n");

export function CsvImportModal({
  open,
  onClose,
  onImported,
}: CsvImportModalProps) {
  const [sourcePortal, setSourcePortal] = useState(SOURCE_PORTALS[0]);
  const [csvText, setCsvText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<CsvImportSummary | null>(null);
  const [createdLeads, setCreatedLeads] = useState<SafeLeadRow[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setSummary(null);
    setCreatedLeads([]);
    const content = await file.text();
    setCsvText(content);
  }

  function handleLoadSample() {
    setError(null);
    setSummary(null);
    setCreatedLeads([]);
    setCsvText(SAMPLE_8_LEAD_CSV);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!csvText.trim()) {
      setError("Paste CSV rows or upload a .csv file first.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/leads/import-csv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csvText,
          sourcePortal,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message ?? `Import failed (HTTP ${res.status}).`);
        return;
      }

      setSummary(data.summary as CsvImportSummary);
      setCreatedLeads((data.createdLeads ?? []) as SafeLeadRow[]);
      onImported(data.summary as CsvImportSummary);
    } catch {
      setError("Network error while uploading encrypted CSV batch.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleResetAndClose() {
    setError(null);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-3xl max-h-[90vh] rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-950 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-300">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold flex items-center gap-2">
                Encrypted Bulk CSV Lead Import
                <span className="rounded-full bg-emerald-500/20 border border-emerald-400/30 px-2 py-0.5 text-[10px] font-mono text-emerald-300">
                  AES-256-GCM AT INGEST
                </span>
              </h2>
              <p className="text-[11px] text-slate-400">
                Inbound encrypted ingestion allowed (max 100 rows) • Bulk export
                permanently blocked (403)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetAndClose}
            className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex-1 overflow-y-auto p-5 space-y-4 text-xs"
        >
          {/* Controls */}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-[200px] flex-1">
              <label className="block font-semibold text-slate-700 mb-1">
                Source Portal
              </label>
              <select
                value={sourcePortal}
                onChange={(e) => setSourcePortal(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
              >
                {SOURCE_PORTALS.map((portal) => (
                  <option key={portal} value={portal}>
                    {portal}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => void handleFileChange(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload .csv
              </button>

              <button
                type="button"
                onClick={handleLoadSample}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 px-3 py-2 text-xs font-semibold text-indigo-800 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Load Sample 8-Lead Portal CSV
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <label className="font-semibold text-slate-700">
                CSV Payload (Columns:{" "}
                <code className="text-[10px] bg-slate-100 px-1 rounded">
                  fullName, age, phone, email, programInterest, campusOrTrack,
                  consentGranted
                </code>
                )
              </label>
              <span className="text-slate-400">Cap: 100 rows</span>
            </div>
            <textarea
              rows={7}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="Paste CSV text here or click 'Load Sample 8-Lead Portal CSV'..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 font-mono text-[11px] leading-relaxed focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
              {error}
            </div>
          )}

          {/* Post-Import Summary */}
          {summary && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <p className="font-bold text-emerald-950 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Encrypted Batch Imported from {summary.sourcePortal}
                </p>
                <span className="rounded-full bg-white border border-emerald-200 px-2.5 py-0.5 text-[10px] font-mono font-semibold text-emerald-800">
                  CSV_IMPORT logged (0 raw PII)
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl bg-white border border-emerald-200 p-2.5">
                  <p className="text-[10px] uppercase font-bold text-slate-400">
                    Created
                  </p>
                  <p className="text-lg font-bold text-emerald-700 font-mono">
                    {summary.created}
                  </p>
                </div>
                <div className="rounded-xl bg-white border border-indigo-200 p-2.5">
                  <p className="text-[10px] uppercase font-bold text-slate-400">
                    Deduplicated
                  </p>
                  <p className="text-lg font-bold text-indigo-700 font-mono">
                    {summary.deduplicated}
                  </p>
                </div>
                <div className="rounded-xl bg-white border border-amber-200 p-2.5">
                  <p className="text-[10px] uppercase font-bold text-slate-400">
                    Minors Auto-Locked
                  </p>
                  <p className="text-lg font-bold text-amber-700 font-mono">
                    {summary.minorsLocked}
                  </p>
                </div>
                <div className="rounded-xl bg-white border border-rose-200 p-2.5">
                  <p className="text-[10px] uppercase font-bold text-slate-400">
                    No-Consent Rejected
                  </p>
                  <p className="text-lg font-bold text-rose-700 font-mono">
                    {summary.skippedNoConsent}
                  </p>
                </div>
              </div>

              {summary.skippedInvalid > 0 && (
                <p className="text-[11px] text-amber-900">
                  {summary.skippedInvalid} invalid row(s) skipped (malformed
                  phone, age, or missing required name/program).
                </p>
              )}

              {createdLeads.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[10px] uppercase font-bold tracking-wider text-slate-500">
                    Masked Preview of Created Leads (Server-Encrypted)
                  </p>
                  <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                    {createdLeads.map((lead) => (
                      <div
                        key={lead.id}
                        className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900">
                            {lead.fullName}
                          </span>
                          <span className="text-slate-500">
                            {lead.programInterest}
                          </span>
                          {lead.isMinor && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                              <ShieldAlert className="w-3 h-3" />
                              &lt;18 Minor Locked
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-emerald-700 flex items-center gap-1">
                          <Lock className="w-3 h-3" />
                          {lead.phoneMasked}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Footer Buttons */}
          <div className="pt-2 flex items-center justify-between gap-3 border-t border-slate-100">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Raw phones &amp; emails are encrypted before DB storage &amp;
              never echoed back.
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetAndClose}
                className="rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={submitting || !csvText.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Lock className="w-3.5 h-3.5" />
                )}
                Encrypt &amp; Import Leads
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
