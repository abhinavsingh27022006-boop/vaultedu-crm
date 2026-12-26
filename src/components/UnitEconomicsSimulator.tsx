"use client";

import { useMemo, useState } from "react";
import {
  IndianRupee,
  Server,
  ShieldCheck,
  Sparkles,
  TrendingDown,
} from "lucide-react";

interface UnitEconomicsSimulatorProps {
  defaultSeats?: number;
}

const LEGACY_BENCHMARK_PER_SEAT_MONTH = 2800;
const PLIVO_VOICE_PER_MIN = 0.38;
const WA_UTILITY_RATE = 0.115;
const WA_MARKETING_RATE = 0.8631;
const WA_FREE_SERVICE_PER_MONTH = 1000;
const DLT_SMS_RATE = 0.17;
const AI_MICRO_ASSIST_RATE = 0.08;
const SES_EMAIL_PER_SEAT = 1.8;
const DID_RENTAL_PER_50_SEATS = 200;

function formatINR(value: number, decimals = 2): string {
  return value.toLocaleString("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function formatLakhsOrCrores(annualInr: number): string {
  if (annualInr >= 10_000_000) {
    return `₹${(annualInr / 10_000_000).toFixed(2)} Cr`;
  }
  return `₹${(annualInr / 100_000).toFixed(2)} Lakhs`;
}

export function UnitEconomicsSimulator({
  defaultSeats = 200,
}: UnitEconomicsSimulatorProps) {
  const [seats, setSeats] = useState(defaultSeats);
  const [voiceMin, setVoiceMin] = useState(250);
  const [waMsgs, setWaMsgs] = useState(180);
  const [smsMsgs, setSmsMsgs] = useState(50);
  const [aiAssists, setAiAssists] = useState(150);

  const calc = useMemo(() => {
    const fixedInfraMonthly =
      seats <= 60 ? 6195 : seats <= 250 ? 11600 : 21400;
    const infraTierLabel =
      seats <= 60
        ? "4 vCPU / 8 GB Mumbai VPS + 2 GB VPN/TURN + backups + DLT + SSL"
        : seats <= 250
          ? "4 vCPU / 16 GB Mumbai VPS + 4 GB VPN/TURN + backups + DLT + SSL"
          : "8 vCPU / 32 GB Mumbai VPS + dedicated TURN/VPN + backups + DLT + SSL";

    const didRentalMonthly =
      Math.ceil(seats / 50) * DID_RENTAL_PER_50_SEATS;

    const platformPerSeat = fixedInfraMonthly / seats;
    const didPerSeat = didRentalMonthly / seats;
    const voicePerSeat = voiceMin * PLIVO_VOICE_PER_MIN;

    const totalWaUtilityService = seats * waMsgs * 0.83;
    const billableWaUtilityService = Math.max(
      0,
      totalWaUtilityService - WA_FREE_SERVICE_PER_MONTH
    );
    const totalWaMarketing = seats * waMsgs * 0.17;
    const totalWaMonthly =
      billableWaUtilityService * WA_UTILITY_RATE +
      totalWaMarketing * WA_MARKETING_RATE;
    const waPerSeat = totalWaMonthly / seats;

    const smsPerSeat = smsMsgs * DLT_SMS_RATE;
    const aiPerSeat = aiAssists * AI_MICRO_ASSIST_RATE;
    const emailPerSeat = SES_EMAIL_PER_SEAT;

    const allInPerSeat =
      platformPerSeat +
      didPerSeat +
      voicePerSeat +
      waPerSeat +
      smsPerSeat +
      aiPerSeat +
      emailPerSeat;

    const totalMonthlyOrg = allInPerSeat * seats;
    const legacyMonthlyOrg = LEGACY_BENCHMARK_PER_SEAT_MONTH * seats;
    const annualSavingsInr = Math.max(
      0,
      (legacyMonthlyOrg - totalMonthlyOrg) * 12
    );
    const savingsPct =
      legacyMonthlyOrg > 0
        ? Math.max(0, ((legacyMonthlyOrg - totalMonthlyOrg) / legacyMonthlyOrg) * 100)
        : 0;

    return {
      fixedInfraMonthly,
      infraTierLabel,
      didRentalMonthly,
      platformPerSeat,
      didPerSeat,
      voicePerSeat,
      waPerSeat,
      smsPerSeat,
      aiPerSeat,
      emailPerSeat,
      allInPerSeat,
      totalMonthlyOrg,
      legacyMonthlyOrg,
      annualSavingsInr,
      savingsPct,
    };
  }, [seats, voiceMin, waMsgs, smsMsgs, aiAssists]);

  function applyPreset(presetSeats: number) {
    setSeats(presetSeats);
    setVoiceMin(250);
    setWaMsgs(180);
    setSmsMsgs(50);
    setAiAssists(150);
  }

  return (
    <div className="space-y-6">
      {/* Presets Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <IndianRupee className="w-4 h-4 text-emerald-600" />
            Interactive Sovereign Unit Economics Simulator
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pre-GST Dec 2026 India rate cards • Zero per-seat SaaS license •
            Zero CPaaS/BSP markup
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { label: "50-Seat Private University", value: 50 },
            { label: "200-Seat EdTech Floor (Primary)", value: 200 },
            { label: "500-Seat Multi-Campus Group", value: 500 },
          ].map((preset) => (
            <button
              key={preset.value}
              type="button"
              onClick={() => applyPreset(preset.value)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                seats === preset.value
                  ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Top 3 Live KPI Cards */}
      <div className="grid md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-1">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Platform Cost / Seat / Mo
            </p>
            <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
              ₹0 Per-Seat SaaS License
            </span>
          </div>
          <p className="text-3xl font-bold text-slate-900 font-mono">
            ₹{Math.round(calc.platformPerSeat)}
          </p>
          <p className="text-[11px] text-slate-500">
            ₹{calc.fixedInfraMonthly.toLocaleString("en-IN")}/mo fixed infra ÷{" "}
            {seats} seats
          </p>
        </div>

        <div className="rounded-2xl border-2 border-emerald-500 bg-emerald-50/70 p-5 shadow-xs space-y-1">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
              All-In Loaded / Seat / Mo
            </p>
            <span className="rounded-full bg-white border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
              Direct APIs
            </span>
          </div>
          <p className="text-3xl font-bold text-emerald-950 font-mono">
            ₹{Math.round(calc.allInPerSeat)}
          </p>
          <p className="text-[11px] text-emerald-800">
            Total org bill: ₹
            {Math.round(calc.totalMonthlyOrg).toLocaleString("en-IN")}/mo
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-950 text-white p-5 shadow-xs space-y-1">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1">
              <TrendingDown className="w-3.5 h-3.5" />
              Annual Savings vs Legacy
            </p>
            <span className="rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 text-[10px] font-mono font-bold text-emerald-300">
              {calc.savingsPct.toFixed(1)}% Less
            </span>
          </div>
          <p className="text-3xl font-bold text-white font-mono">
            {formatLakhsOrCrores(calc.annualSavingsInr)}
          </p>
          <p className="text-[11px] text-slate-400">
            vs ₹{LEGACY_BENCHMARK_PER_SEAT_MONTH.toLocaleString("en-IN")}
            /seat/mo legacy Indian EdTech stack
          </p>
        </div>
      </div>

      {/* Sliders + Breakdown Grid */}
      <div className="grid lg:grid-cols-12 gap-5">
        {/* Interactive Sliders */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
            Stress-Test Usage Parameters
          </h3>

          <div className="space-y-4 text-xs">
            <div className="space-y-1">
              <div className="flex justify-between font-semibold">
                <label className="text-slate-700">Counsellor Seats</label>
                <span className="font-mono text-indigo-700">{seats} seats</span>
              </div>
              <input
                type="range"
                min={25}
                max={500}
                step={5}
                value={seats}
                onChange={(e) => setSeats(Number(e.target.value))}
                className="w-full accent-indigo-600 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                <span>25</span>
                <span>200</span>
                <span>500</span>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between font-semibold">
                <label className="text-slate-700">
                  Outbound Voice Minutes / Seat / Mo
                </label>
                <span className="font-mono text-indigo-700">{voiceMin} min</span>
              </div>
              <input
                type="range"
                min={50}
                max={600}
                step={10}
                value={voiceMin}
                onChange={(e) => setVoiceMin(Number(e.target.value))}
                className="w-full accent-indigo-600 cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between font-semibold">
                <label className="text-slate-700">
                  WhatsApp Messages / Seat / Mo
                </label>
                <span className="font-mono text-indigo-700">{waMsgs} msgs</span>
              </div>
              <input
                type="range"
                min={50}
                max={500}
                step={10}
                value={waMsgs}
                onChange={(e) => setWaMsgs(Number(e.target.value))}
                className="w-full accent-indigo-600 cursor-pointer"
              />
              <p className="text-[10px] text-slate-500">
                83% Utility/Service @ ₹0.115 (1st 1,000/mo free) • 17% Marketing
                @ ₹0.8631
              </p>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between font-semibold">
                <label className="text-slate-700">
                  DLT SMS / Seat / Mo
                </label>
                <span className="font-mono text-indigo-700">{smsMsgs} SMS</span>
              </div>
              <input
                type="range"
                min={0}
                max={200}
                step={5}
                value={smsMsgs}
                onChange={(e) => setSmsMsgs(Number(e.target.value))}
                className="w-full accent-indigo-600 cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between font-semibold">
                <label className="text-slate-700">
                  Monthly AI Micro-Assists / Seat
                </label>
                <span className="font-mono text-indigo-700">
                  {aiAssists} calls
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={400}
                step={10}
                value={aiAssists}
                onChange={(e) => setAiAssists(Number(e.target.value))}
                className="w-full accent-indigo-600 cursor-pointer"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] space-y-1">
            <p className="font-bold text-slate-800 flex items-center gap-1.5">
              <Server className="w-3.5 h-3.5 text-emerald-600" />
              Active Sovereign Infra Tier
            </p>
            <p className="text-slate-600">{calc.infraTierLabel}</p>
            <p className="font-mono font-semibold text-emerald-700">
              Fixed: ₹{calc.fixedInfraMonthly.toLocaleString("en-IN")}/mo + ₹
              {calc.didRentalMonthly.toLocaleString("en-IN")}/mo DID rental
            </p>
          </div>
        </section>

        {/* Transparent Line-Item Breakdown Table */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Transparent Line-Item Cost Breakdown
            </h3>
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
              <ShieldCheck className="w-3 h-3" />
              Verified Dec 2026 India Rates
            </span>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5">Component</th>
                  <th className="px-4 py-2.5">Source Rate Annotation</th>
                  <th className="px-4 py-2.5 text-right">Per Seat / Mo</th>
                  <th className="px-4 py-2.5 text-right">Org Total / Mo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="px-4 py-2.5 font-semibold text-slate-900">
                    Fixed Sovereign Infra
                  </td>
                  <td className="px-4 py-2.5 text-[11px] text-slate-500">
                    AWS Lightsail Mumbai + WireGuard + Backups + DLT + SSL
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900">
                    ₹{formatINR(calc.platformPerSeat)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-slate-600">
                    ₹{Math.round(calc.fixedInfraMonthly).toLocaleString("en-IN")}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-semibold text-slate-900">
                    Plivo India DID Numbers
                  </td>
                  <td className="px-4 py-2.5 text-[11px] text-slate-500">
                    ₹200/mo domestic DID rental per 50 seats
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900">
                    ₹{formatINR(calc.didPerSeat)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-slate-600">
                    ₹{Math.round(calc.didRentalMonthly).toLocaleString("en-IN")}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-semibold text-slate-900">
                    Outbound SIP Voice
                  </td>
                  <td className="px-4 py-2.5 text-[11px] text-slate-500">
                    Plivo India SIP ₹0.38/min ({voiceMin} min/seat)
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900">
                    ₹{formatINR(calc.voicePerSeat)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-slate-600">
                    ₹
                    {Math.round(calc.voicePerSeat * seats).toLocaleString(
                      "en-IN"
                    )}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-semibold text-slate-900">
                    Direct Meta WhatsApp
                  </td>
                  <td className="px-4 py-2.5 text-[11px] text-slate-500">
                    Meta India INR Oct-2026 Card ₹0.115 / ₹0.8631 • ₹0 BSP Markup
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900">
                    ₹{formatINR(calc.waPerSeat)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-slate-600">
                    ₹
                    {Math.round(calc.waPerSeat * seats).toLocaleString("en-IN")}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-semibold text-slate-900">
                    TRAI DLT SMS
                  </td>
                  <td className="px-4 py-2.5 text-[11px] text-slate-500">
                    Direct DLT ₹0.17/SMS ({smsMsgs} SMS/seat)
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900">
                    ₹{formatINR(calc.smsPerSeat)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-slate-600">
                    ₹
                    {Math.round(calc.smsPerSeat * seats).toLocaleString(
                      "en-IN"
                    )}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-semibold text-slate-900">
                    AWS SES Email (Mumbai)
                  </td>
                  <td className="px-4 py-2.5 text-[11px] text-slate-500">
                    ₹0.009/email transactional baseline
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900">
                    ₹{formatINR(calc.emailPerSeat)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-slate-600">
                    ₹
                    {Math.round(calc.emailPerSeat * seats).toLocaleString(
                      "en-IN"
                    )}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-semibold text-slate-900">
                    Gemini 3.5 Flash-Lite AI
                  </td>
                  <td className="px-4 py-2.5 text-[11px] text-slate-500">
                    Postgres-cached briefs (~₹0.08/assist × {aiAssists})
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900">
                    ₹{formatINR(calc.aiPerSeat)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-slate-600">
                    ₹
                    {Math.round(calc.aiPerSeat * seats).toLocaleString("en-IN")}
                  </td>
                </tr>
                <tr className="bg-emerald-50/50">
                  <td className="px-4 py-2.5 font-semibold text-emerald-900">
                    Web Chat, Video &amp; Walk-In
                  </td>
                  <td className="px-4 py-2.5 text-[11px] text-emerald-800">
                    Self-hosted WebRTC ₹0/min • Native widget &amp; campus kiosk
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-700">
                    ₹0.00
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-700">
                    ₹0
                  </td>
                </tr>
              </tbody>
              <tfoot className="bg-slate-950 text-white font-bold">
                <tr>
                  <td colSpan={2} className="px-4 py-3 text-xs">
                    All-In Loaded Sovereign Total (Pre-GST)
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-emerald-300 text-sm">
                    ₹{formatINR(calc.allInPerSeat)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-emerald-300 text-sm">
                    ₹{Math.round(calc.totalMonthlyOrg).toLocaleString("en-IN")}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
