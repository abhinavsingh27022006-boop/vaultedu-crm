"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Info, Video, X } from "lucide-react";

const JITSI_EMBED_FRAGMENT =
  "#config.prejoinPageEnabled=false&config.startWithAudioMuted=true&interfaceConfig.SHOW_JITSI_WATERMARK=false";

interface VideoRoomModalProps {
  open: boolean;
  studentName: string;
  joinUrl: string;
  roomId: string;
  onClose: () => void;
}

export function VideoRoomModal({
  open,
  studentName,
  joinUrl,
  roomId,
  onClose,
}: VideoRoomModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [joinUrl, open]);

  if (!open) return null;

  // Append embed flags strictly to iframe src — stored joinUrl & external link remain clean https://meet.jit.si/...
  const embedSrc = joinUrl.includes("meet.jit.si")
    ? `${joinUrl.split("#")[0]}${JITSI_EMBED_FRAGMENT}`
    : joinUrl;

  async function handleCopyRoomLink() {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      try {
        const temp = document.createElement("textarea");
        temp.value = joinUrl;
        temp.style.position = "fixed";
        temp.style.opacity = "0";
        document.body.appendChild(temp);
        temp.select();
        document.execCommand("copy");
        document.body.removeChild(temp);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch {
        // Ignore clipboard errors in locked contexts
      }
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-4xl max-h-[calc(100vh-2rem)] rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl overflow-hidden flex flex-col">
        <div className="px-5 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-lg bg-rose-500/20 text-rose-300 shrink-0">
              <Video className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white truncate">
                Ephemeral Video Counselling — {studentName}
              </h3>
              <p className="text-[11px] font-mono text-slate-400 truncate">
                Room: {roomId} · VaultEdu-WebRTC-Jitsi
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyRoomLink()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-300">Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy Room Link
                </>
              )}
            </button>

            <a
              href={joinUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-600/25 hover:bg-indigo-600/40 px-3 py-1.5 text-xs font-semibold text-indigo-100 transition-colors"
            >
              Open Full Screen ↗
            </a>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              End Session
            </button>
          </div>
        </div>

        <div className="px-5 py-2 bg-slate-950/90 border-b border-slate-800 flex items-center gap-2 text-[11px] text-slate-300 shrink-0">
          <Info className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>
            Ephemeral room — zero personal Zoom/WhatsApp links shared. If
            browser blocks iframe camera or prompts moderator sign-in, click{" "}
            <strong className="text-white">Open Full Screen</strong>.
          </span>
        </div>

        <div className="bg-black aspect-video w-full min-h-0 flex-1">
          <iframe
            src={embedSrc}
            title={`Video Counselling ${roomId}`}
            allow="camera; microphone; fullscreen; display-capture"
            className="w-full h-full border-0"
          />
        </div>
      </div>
    </div>
  );
}
