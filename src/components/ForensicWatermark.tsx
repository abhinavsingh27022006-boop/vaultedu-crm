"use client";

import { useEffect, useState, type ClipboardEvent, type MouseEvent } from "react";

interface ForensicWatermarkProps {
  userName: string;
  deviceName: string;
  detectedIp: string;
}

function formatHHMM(date: Date): string {
  return date.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function ForensicWatermark({
  userName,
  deviceName,
  detectedIp,
}: ForensicWatermarkProps) {
  const [liveHHMM, setLiveHHMM] = useState(() => formatHHMM(new Date()));

  useEffect(() => {
    const timer = setInterval(() => {
      setLiveHHMM(formatHHMM(new Date()));
    }, 60_000);
    return () => clearInterval(timer);
  }, []);

  const stamp = `${userName} • ${deviceName} • ${detectedIp} • ${liveHHMM}`;
  const tiles = Array.from({ length: 18 });

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40 overflow-hidden select-none opacity-[0.045]"
    >
      <div className="grid grid-cols-3 gap-16 -rotate-24 scale-125 py-10">
        {tiles.map((_, idx) => (
          <div
            key={idx}
            className="font-mono text-xs font-semibold tracking-wider text-slate-900 whitespace-nowrap text-center"
          >
            {stamp}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Intercepts Ctrl+P / Cmd+P globally and provides copy/cut/context-menu
 * deterrence handlers for read-only Student Dossier and Timeline containers.
 */
export function useAntiExfiltrationGuard(
  onBlockedAction: (msg: string) => void
) {
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "p") {
        e.preventDefault();
        onBlockedAction("Printing is blocked under VaultEdu Zero-Trust Policy.");
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onBlockedAction]);

  function isEditableTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName.toUpperCase();
    return tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable;
  }

  return {
    onCopy: (e: ClipboardEvent) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
      onBlockedAction(
        "Copying protected student dossier content is blocked under Zero-Trust Policy."
      );
    },
    onCut: (e: ClipboardEvent) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
      onBlockedAction(
        "Cutting protected student dossier content is blocked under Zero-Trust Policy."
      );
    },
    onContextMenu: (e: MouseEvent) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
      onBlockedAction(
        "Context menu is disabled on protected student dossier & timeline views."
      );
    },
  };
}
