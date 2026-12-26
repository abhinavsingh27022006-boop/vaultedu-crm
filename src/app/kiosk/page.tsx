"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Footprints,
  Loader2,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Ticket,
} from "lucide-react";

interface CheckinConfirmation {
  isExistingLead: boolean;
  leadId: string;
  fullName: string;
  phoneMasked: string;
  assignedCounsellorName: string;
  ticketNumber: string;
  isMinor: boolean;
  guardianLockActive: boolean;
}

const PROGRAMS = [
  "B.Tech CSE",
  "MBA Marketing",
  "MBA Finance",
  "BBA Honors",
  "NEET-UG 2027",
  "PGP Data Science",
];

export default function PublicKioskPage() {
  const [fullName, setFullName] = useState("");
  const [age, setAge] = useState("19");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [programInterest, setProgramInterest] = useState(PROGRAMS[0]);
  const [kioskDesk, setKioskDesk] = useState("Reception-Desk-A");
  const [guardianName, setGuardianName] = useState("");
  const [guardianConsentVerified, setGuardianConsentVerified] = useState(false);
  const [notes, setNotes] = useState("");
  const [consentGranted, setConsentGranted] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<CheckinConfirmation | null>(
    null
  );

  const numericAge = Number(age) || 18;
  const isMinor = numericAge < 18;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/public/kiosk/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          age: numericAge,
          phone,
          email: email.trim() || undefined,
          programInterest,
          kioskDesk,
          consentGranted,
          guardianName: isMinor ? guardianName.trim() || undefined : undefined,
          guardianConsentVerified: isMinor ? guardianConsentVerified : false,
          notes: notes.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message ?? "Kiosk check-in failed.");
        setSubmitting(false);
        return;
      }

      setConfirmation(data);
    } catch {
      setError("Network error while checking in.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleReset() {
    setConfirmation(null);
    setFullName("");
    setPhone("");
    setEmail("");
    setGuardianName("");
    setGuardianConsentVerified(false);
    setNotes("");
    setError(null);
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-xl rounded-3xl border border-slate-800 bg-white text-slate-900 shadow-2xl overflow-hidden">
        <div className="bg-gradient-to-r from-slate-950 via-indigo-950 to-slate-900 text-white px-6 py-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-400/30">
              <Footprints className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold">
                Campus Walk-In Check-In Kiosk
              </h1>
              <p className="text-xs text-slate-300">
                Zero-PII encrypted registration &amp; instant specialist routing
              </p>
            </div>
          </div>
          <ShieldCheck className="w-5 h-5 text-emerald-400" />
        </div>

        {confirmation ? (
          <div className="p-7 space-y-5 text-center">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-700 mx-auto">
              <Ticket className="w-7 h-7" />
            </div>

            <div>
              <span
                className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${
                  confirmation.isExistingLead
                    ? "bg-indigo-100 text-indigo-800 border-indigo-200"
                    : "bg-emerald-100 text-emerald-800 border-emerald-200"
                }`}
              >
                {confirmation.isExistingLead
                  ? "Returning Student — Unified Timeline Updated"
                  : "New Encrypted Profile Created"}
              </span>
              <h2 className="mt-3 text-2xl font-bold text-slate-900">
                Token #{confirmation.ticketNumber}
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                Welcome, <span className="font-semibold">{confirmation.fullName}</span> (
                <span className="font-mono">{confirmation.phoneMasked}</span>)
              </p>
            </div>

            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 text-sm space-y-1.5">
              <p className="text-xs uppercase font-semibold tracking-wider text-slate-400">
                Assigned Specialist Counsellor
              </p>
              <p className="text-lg font-bold text-indigo-700">
                {confirmation.assignedCounsellorName}
              </p>
            </div>

            {confirmation.isMinor && (
              <div
                className={`rounded-xl border p-3.5 text-xs flex items-center justify-center gap-2 ${
                  confirmation.guardianLockActive
                    ? "border-amber-200 bg-amber-50 text-amber-900"
                    : "border-emerald-200 bg-emerald-50 text-emerald-900"
                }`}
              >
                {confirmation.guardianLockActive ? (
                  <>
                    <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600" />
                    <span>
                      Minor (&lt;18) DPDP Rule 10 Lock Active — Guardian must
                      verify consent at desk before remote follow-ups.
                    </span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                    <span>
                      Minor (&lt;18) Guardian Consent Verified at Reception.
                    </span>
                  </>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={handleReset}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 py-3 text-sm font-semibold text-white cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Check In Next Student
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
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
                  placeholder="e.g. Rohan Deshmukh"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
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
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Mobile Number
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="98XXXXXXXX"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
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
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Program of Interest
                </label>
                <select
                  value={programInterest}
                  onChange={(e) => setProgramInterest(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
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
                  Reception Desk
                </label>
                <select
                  value={kioskDesk}
                  onChange={(e) => setKioskDesk(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
                >
                  <option value="Reception-Desk-A">Reception Desk A</option>
                  <option value="Reception-Desk-B">Reception Desk B</option>
                  <option value="Main-Lobby-Tablet">Main Lobby Tablet</option>
                </select>
              </div>
            </div>

            {isMinor && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-2">
                <p className="font-semibold text-amber-900">
                  Under-18 Visitor — DPDP Rule 10 Guardian Verification
                </p>
                <input
                  type="text"
                  value={guardianName}
                  onChange={(e) => setGuardianName(e.target.value)}
                  placeholder="Accompanying Parent / Guardian Name"
                  className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs"
                />
                <label className="flex items-center gap-2 text-amber-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={guardianConsentVerified}
                    onChange={(e) =>
                      setGuardianConsentVerified(e.target.checked)
                    }
                  />
                  <span>Guardian is present and verified at reception</span>
                </label>
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Visit Purpose / Notes (Optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Campus tour, fee structure, hostel enquiry..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>

            <label className="flex items-center gap-2 text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                required
                checked={consentGranted}
                onChange={(e) => setConsentGranted(e.target.checked)}
              />
              <span>
                I grant DPDP-2027-v1.0 consent for admissions counselling &amp;
                walk-in check-in.
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 py-3 text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Complete Walk-In Check-In
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
