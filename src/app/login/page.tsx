"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ShieldCheck,
  Lock,
  Network,
  FileKey2,
  Scale,
  ArrowRight,
  AlertCircle,
  Loader2,
} from "lucide-react";

interface DemoPersona {
  name: string;
  role: string;
  email: string;
  scope: string;
  badgeClass: string;
}

const DEMO_PERSONAS: DemoPersona[] = [
  {
    name: "Ananya Deshmukh",
    role: "MANAGER",
    email: "ananya@vaultedu.in",
    scope: "Full institution governance, device approvals & audit ledger",
    badgeClass: "bg-indigo-100 text-indigo-800 border-indigo-200",
  },
  {
    name: "Rohan Kulkarni",
    role: "TEAM_LEAD",
    email: "rohan@vaultedu.in",
    scope: "SLA radar, counsellor workload & team pipeline oversight",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
  },
  {
    name: "Priya Sharma",
    role: "COUNSELLOR",
    email: "priya@vaultedu.in",
    scope: "Assigned MBA leads only, masked PII & 7-channel dossier",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submitLogin(loginEmail: string, loginPassword: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data?.message ?? "Authentication failed.");
        setLoading(false);
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Network error while connecting to VaultEdu auth server.");
      setLoading(false);
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    void submitLogin(email, password);
  }

  function handleDemoPersonaClick(personaEmail: string) {
    setEmail(personaEmail);
    setPassword("VaultEdu@2026");
    void submitLogin(personaEmail, "VaultEdu@2026");
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-slate-950">
      {/* Left Security Showcase Panel */}
      <div className="hidden lg:flex flex-col justify-between p-12 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-slate-100 border-r border-slate-800">
        <div>
          <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-indigo-500/15 border border-indigo-400/30 text-indigo-300 text-xs font-semibold tracking-wide uppercase">
            <ShieldCheck className="w-4 h-4" />
            Zero-Trust Admissions Infrastructure
          </div>
          <h1 className="mt-6 text-4xl font-bold tracking-tight text-white">
            VaultEdu CRM
          </h1>
          <p className="mt-3 text-base text-slate-300 max-w-lg leading-relaxed">
            Built for 200-counsellor EdTech floors and 50-counsellor private
            university admission cells. Zero raw PII reaches the browser—ever.
          </p>
        </div>

        <div className="grid gap-4 my-8">
          <div className="flex items-start gap-4 p-4 rounded-xl bg-slate-900/70 border border-slate-800">
            <div className="p-2.5 rounded-lg bg-indigo-500/15 text-indigo-300">
              <Network className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">
                Office-Network & Workstation Lock
              </h2>
              <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                Every API request enforces active office CIDR allowlists and
                cryptographically signed HttpOnly workstation tokens.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-4 p-4 rounded-xl bg-slate-900/70 border border-slate-800">
            <div className="p-2.5 rounded-lg bg-emerald-500/15 text-emerald-300">
              <FileKey2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">
                Server-Side AES-256-GCM PII Masking
              </h2>
              <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                Student numbers and emails are encrypted at rest and masked via
                allowlist DTOs (`+91-XXXXXX4821`). Bulk export is blocked with
                HTTP 403.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-4 p-4 rounded-xl bg-slate-900/70 border border-slate-800">
            <div className="p-2.5 rounded-lg bg-amber-500/15 text-amber-300">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">
                7-Channel Single Gateway (PII-Scrubbed)
              </h2>
              <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                Call, WhatsApp, SMS, Email, Web Chat, Video, and Walk-In logs
                are automatically scrubbed of Aadhaar, email, and phone leaks.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-4 p-4 rounded-xl bg-slate-900/70 border border-slate-800">
            <div className="p-2.5 rounded-lg bg-rose-500/15 text-rose-300">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">
                DPDP Act 2027 & Minor Consent Ready
              </h2>
              <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                Under-18 verifiable guardian gating, SHA-256 hash-chained audit
                ledger, and automatic insider-harvesting anomaly detection.
              </p>
            </div>
          </div>
        </div>

        <div className="text-xs text-slate-500 flex items-center justify-between border-t border-slate-800/80 pt-5">
          <span>DPDP Notice Version: DPDP-2027-v1.0</span>
          <Link
            href="/economics"
            className="inline-flex items-center gap-1.5 text-emerald-300 hover:text-emerald-200 font-semibold transition-colors"
          >
            ₹/Seat Economics
            <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      </div>

      {/* Right Authentication Panel */}
      <div className="flex items-center justify-center p-6 sm:p-10 bg-slate-50">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden flex items-center gap-2 text-indigo-700 font-bold text-lg">
            <ShieldCheck className="w-5 h-5" />
            VaultEdu CRM
          </div>

          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              Sign in to Admissions Perimeter
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Authenticate with your staff credentials or use a demo role below.
            </p>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form
            onSubmit={handleFormSubmit}
            className="space-y-4 rounded-2xl bg-white p-6 shadow-sm border border-slate-200"
          >
            <div>
              <label
                htmlFor="email"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Staff Email
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="priya@vaultedu.in"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Verifying Identity...
                </>
              ) : (
                <>
                  Enter Zero-Trust Workspace
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* 3 One-Click Demo Role Cards */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                One-Click Judge Demo Roles
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                Pass: VaultEdu@2026
              </span>
            </div>

            <div className="grid gap-2.5">
              {DEMO_PERSONAS.map((persona) => (
                <button
                  key={persona.email}
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemoPersonaClick(persona.email)}
                  className="group w-full text-left rounded-xl border border-slate-200 bg-white p-3.5 hover:border-indigo-300 hover:bg-indigo-50/30 transition-all shadow-xs disabled:opacity-60 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 group-hover:text-indigo-700">
                        {persona.name}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {persona.scope}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${persona.badgeClass}`}
                    >
                      {persona.role}
                    </span>
                  </div>
                </button>
              ))}
            </div>

            <div className="pt-2 text-center">
              <Link
                href="/economics"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 transition-colors"
              >
                Inspect Sovereign Unit Economics (₹/Seat Simulator)
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
