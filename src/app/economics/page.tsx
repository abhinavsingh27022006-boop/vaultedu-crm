import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { UnitEconomicsSimulator } from "@/components/UnitEconomicsSimulator";

export default function PublicEconomicsPage() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col">
      <header className="sticky top-0 z-30 bg-slate-950 text-white border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/login"
            className="flex items-center gap-2 font-bold tracking-tight text-white"
          >
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <span>VaultEdu CRM</span>
            <span className="rounded-full bg-emerald-500/20 border border-emerald-400/30 px-2 py-0.5 text-[10px] font-mono text-emerald-300">
              ₹/Seat Economics
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Sign In
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="max-w-3xl space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Sovereign Cost Sheet &amp; ROI Simulator
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Stress-test VaultEdu CRM unit economics across 25 to 500 admissions
            counsellors using direct Indian telecom, Meta WhatsApp Oct-2026 INR
            pricing, and zero-markup sovereign hosting in Mumbai.
          </p>
        </div>

        <UnitEconomicsSimulator defaultSeats={200} />
      </main>
    </div>
  );
}
