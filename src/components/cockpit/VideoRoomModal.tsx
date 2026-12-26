"use client";

import { ExternalLink, Video, X } from "lucide-react";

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
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-4xl rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl overflow-hidden flex flex-col">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-rose-500/20 text-rose-300">
              <Video className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                Ephemeral Video Counselling — {studentName}
              </h3>
              <p className="text-[11px] font-mono text-slate-400">
                Room: {roomId} · VaultEdu-WebRTC-Jitsi
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={joinUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors"
            >
              Open in New Tab
              <ExternalLink className="w-3.5 h-3.5" />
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

        <div className="bg-black aspect-video w-full">
          <iframe
            src={joinUrl}
            title={`Video Counselling ${roomId}`}
            allow="camera; microphone; fullscreen; display-capture"
            className="w-full h-full border-0"
          />
        </div>
      </div>
    </div>
  );
}
