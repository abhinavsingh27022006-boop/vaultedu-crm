"use client";

import { useEffect, useRef, useState } from "react";
import {
  GraduationCap,
  MessageSquare,
  Send,
  ShieldCheck,
  ShieldAlert,
  Loader2,
  RotateCcw,
  Video,
  ExternalLink,
} from "lucide-react";
import { VideoRoomModal } from "@/components/cockpit/VideoRoomModal";

interface WidgetMessage {
  id: string;
  channel: string;
  direction: "INBOUND" | "OUTBOUND" | "SYSTEM";
  bodyRedacted: string;
  piiRedactedCount: number;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
  actor?: { name: string; role: string } | null;
}

const PROGRAMS = [
  "B.Tech CSE",
  "MBA Marketing",
  "MBA Finance",
  "BBA Honors",
  "NEET-UG 2027",
  "PGP Data Science",
];

function renderWidgetBody(text: string) {
  const parts = text.split(
    /(\[REDACTED-PHONE\]|\[REDACTED-EMAIL\]|\[REDACTED-AADHAAR\])/g
  );
  return parts.map((part, idx) => {
    if (
      part === "[REDACTED-PHONE]" ||
      part === "[REDACTED-EMAIL]" ||
      part === "[REDACTED-AADHAAR]"
    ) {
      return (
        <span
          key={idx}
          className="inline-flex items-center gap-1 mx-0.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-300 font-mono text-[10px] font-semibold"
        >
          <ShieldAlert className="w-3 h-3" />
          {part}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export default function PublicWidgetPage() {
  const [fullName, setFullName] = useState("");
  const [age, setAge] = useState("21");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [programInterest, setProgramInterest] = useState(PROGRAMS[1]);
  const [initialMessage, setInitialMessage] = useState(
    "Hi, I want to know about MBA fees and scholarship slabs."
  );
  const [consentGranted, setConsentGranted] = useState(true);

  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [widgetToken, setWidgetToken] = useState<string | null>(null);
  const [sessionInfo, setSessionInfo] = useState<{
    fullName: string;
    phoneMasked: string;
    assignedCounsellorName: string;
    isExistingLead: boolean;
  } | null>(null);
  const [messages, setMessages] = useState<WidgetMessage[]>([]);
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const [videoModal, setVideoModal] = useState<{
    open: boolean;
    joinUrl: string;
    roomId: string;
  }>({ open: false, joinUrl: "", roomId: "" });

  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  // Live 2.5s polling for counsellor replies
  useEffect(() => {
    if (!widgetToken) return;

    const timer = setInterval(async () => {
      try {
        const res = await fetch("/api/public/widget/messages", {
          headers: { "x-widget-token": widgetToken },
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.messages)) {
          setMessages(data.messages);
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 2500);

    return () => clearInterval(timer);
  }, [widgetToken]);

  async function handleStartChat(e: React.FormEvent) {
    e.preventDefault();
    setStarting(true);
    setError(null);

    try {
      const res = await fetch("/api/public/widget/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          age: Number(age) || 20,
          phone,
          email: email.trim() || undefined,
          programInterest,
          initialMessage,
          consentGranted,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message ?? "Could not start admissions chat.");
        setStarting(false);
        return;
      }

      setWidgetToken(data.widgetToken);
      setSessionInfo({
        fullName: data.fullName,
        phoneMasked: data.phoneMasked,
        assignedCounsellorName: data.assignedCounsellorName,
        isExistingLead: Boolean(data.isExistingLead),
      });
      setMessages(data.messages ?? []);
    } catch {
      setError("Network error while starting admissions chat.");
    } finally {
      setStarting(false);
    }
  }

  async function handleSendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!widgetToken || !replyText.trim()) return;
    setSendingReply(true);
    try {
      const res = await fetch("/api/public/widget/message", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-widget-token": widgetToken,
        },
        body: JSON.stringify({ body: replyText.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.message) {
        setMessages((prev) => [...prev, data.message]);
        setReplyText("");
      }
    } finally {
      setSendingReply(false);
    }
  }

  function handleReset() {
    setWidgetToken(null);
    setSessionInfo(null);
    setMessages([]);
    setReplyText("");
    setError(null);
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-slate-100 flex flex-col items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-4xl grid lg:grid-cols-12 gap-6 items-center">
        {/* Simulated University Website Context */}
        <div className="lg:col-span-5 space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full bg-cyan-500/15 border border-cyan-400/30 px-3 py-1 text-xs font-semibold text-cyan-300">
            <GraduationCap className="w-4 h-4" />
            VaultEdu University Portal
          </div>
          <h1 className="text-3xl font-bold text-white tracking-tight">
            Admissions 2027 Live Chat
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            This public widget simulates a prospective student chatting on your
            college website. Messages sync live with the counsellor&apos;s
            Cockpit, while inline phone/email leaks are scrubbed automatically.
          </p>
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs text-slate-300 space-y-1.5">
            <div className="flex items-center gap-2 font-semibold text-emerald-300">
              <ShieldCheck className="w-4 h-4" />
              Zero-Trust Student Privacy
            </div>
            <p className="text-slate-400 leading-relaxed">
              Phone numbers are encrypted with AES-256-GCM on submission. Only
              <code> WEB_CHAT</code> messages are visible in this widget—internal
              counsellor calls and notes never leak.
            </p>
          </div>
        </div>

        {/* Live Chat Widget Card */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-700 bg-white text-slate-900 shadow-2xl overflow-hidden flex flex-col h-[580px]">
          <div className="bg-slate-950 text-white px-5 py-3.5 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-cyan-500/20 text-cyan-300">
                <MessageSquare className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold">
                  Admissions Counsellor Chat
                </h2>
                <p className="text-[11px] text-slate-400">
                  {sessionInfo
                    ? `Connected to ${sessionInfo.assignedCounsellorName} • ${sessionInfo.phoneMasked}`
                    : "DPDP-2027-v1.0 Protected Intake"}
                </p>
              </div>
            </div>

            {widgetToken && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-200 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            )}
          </div>

          {!widgetToken ? (
            <form
              onSubmit={handleStartChat}
              className="flex-1 overflow-y-auto p-5 space-y-3 text-xs"
            >
              {error && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Ananya Verma"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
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
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Program Interest
                </label>
                <select
                  value={programInterest}
                  onChange={(e) => setProgramInterest(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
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
                  Your Question
                </label>
                <textarea
                  rows={2}
                  required
                  value={initialMessage}
                  onChange={(e) => setInitialMessage(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
                  I consent to VaultEdu processing my admissions query under
                  DPDP Act 2027.
                </span>
              </label>

              <button
                type="submit"
                disabled={starting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 py-2.5 text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
              >
                {starting && <Loader2 className="w-4 h-4 animate-spin" />}
                Start Live Admissions Chat
              </button>
            </form>
          ) : (
            <>
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50">
                {sessionInfo?.isExistingLead && (
                  <div className="rounded-lg bg-indigo-50 border border-indigo-200 px-3 py-2 text-[11px] text-indigo-800 font-medium text-center">
                    Welcome back! Your chat has been linked to your existing
                    profile.
                  </div>
                )}

                {messages.map((msg) => {
                  const isStudent = msg.direction === "INBOUND";
                  const meta = (msg.metadata ?? {}) as Record<string, unknown>;
                  const isVideoHandoff =
                    meta.type === "VIDEO_HANDOFF" &&
                    typeof meta.joinUrl === "string" &&
                    meta.joinUrl.length > 0;
                  const joinUrl = isVideoHandoff ? String(meta.joinUrl) : "";
                  const videoRoomId =
                    typeof meta.videoRoomId === "string"
                      ? meta.videoRoomId
                      : "ephemeral-room";

                  if (isVideoHandoff) {
                    return (
                      <div key={msg.id} className="flex justify-start">
                        <div className="max-w-[88%] rounded-2xl border-2 border-rose-300 bg-gradient-to-br from-rose-50 via-white to-indigo-50 p-4 shadow-md space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 text-white px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                              <Video className="w-3 h-3" />
                              Live Video Invite
                            </span>
                            <span className="text-[10px] font-mono text-slate-500">
                              {videoRoomId}
                            </span>
                          </div>

                          <p className="text-xs text-slate-800 leading-relaxed font-medium">
                            {msg.bodyRedacted}
                          </p>

                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            <button
                              type="button"
                              onClick={() =>
                                setVideoModal({
                                  open: true,
                                  joinUrl,
                                  roomId: videoRoomId,
                                })
                              }
                              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
                            >
                              <Video className="w-3.5 h-3.5" />
                              Join Live Video Counselling Room ↗
                            </button>

                            <a
                              href={joinUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-2.5 py-2 text-[11px] font-semibold text-slate-700"
                            >
                              Open in New Tab
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>

                          <p className="text-[10px] text-slate-400">
                            {msg.actor?.name ?? "Admissions Counsellor"} •{" "}
                            {new Date(msg.createdAt).toLocaleTimeString(
                              "en-IN",
                              {
                                hour: "2-digit",
                                minute: "2-digit",
                              }
                            )}
                          </p>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={msg.id}
                      className={`flex ${
                        isStudent ? "justify-end" : "justify-start"
                      }`}
                    >
                      <div
                        className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs shadow-xs ${
                          isStudent
                            ? "bg-indigo-600 text-white"
                            : "bg-white border border-slate-200 text-slate-800"
                        }`}
                      >
                        <p className="leading-relaxed">
                          {renderWidgetBody(msg.bodyRedacted)}
                        </p>
                        <p
                          className={`text-[10px] mt-1 ${
                            isStudent ? "text-indigo-200" : "text-slate-400"
                          }`}
                        >
                          {isStudent
                            ? "You"
                            : msg.actor?.name ?? "Admissions Counsellor"}{" "}
                          •{" "}
                          {new Date(msg.createdAt).toLocaleTimeString("en-IN", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>

              <form
                onSubmit={handleSendReply}
                className="p-3 border-t border-slate-200 bg-white flex gap-2"
              >
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Type a message (inline phone/email will be scrubbed)..."
                  className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sendingReply || !replyText.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                >
                  {sendingReply ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  Send
                </button>
              </form>
            </>
          )}
        </div>
      </div>

      <VideoRoomModal
        open={videoModal.open}
        studentName={sessionInfo?.fullName ?? "Student"}
        joinUrl={videoModal.joinUrl}
        roomId={videoModal.roomId}
        onClose={() => setVideoModal({ open: false, joinUrl: "", roomId: "" })}
      />
    </div>
  );
}
