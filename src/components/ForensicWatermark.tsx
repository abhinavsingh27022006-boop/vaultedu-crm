"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type MouseEvent,
} from "react";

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

type ExfiltrationViolationType =
  | "COPY_ATTEMPT"
  | "CUT_ATTEMPT"
  | "PRINT_ATTEMPT"
  | "CONTEXT_MENU";

interface AntiExfiltrationOptions {
  leadId?: string;
  onAuditLogged?: (seq: number) => void;
}

/**
 * Intercepts Ctrl+P / Cmd+P globally and provides copy/cut/context-menu
 * deterrence handlers for read-only Student Dossier and Timeline containers.
 * Debounces telemetry calls to POST /api/security/report-violation (max 1 / 2s).
 */
export function useAntiExfiltrationGuard(
  onBlockedAction: (msg: string) => void,
  options?: AntiExfiltrationOptions
) {
  const lastReportAtRef = useRef<number>(0);
  const leadIdRef = useRef<string | undefined>(options?.leadId);
  const onAuditLoggedRef = useRef<((seq: number) => void) | undefined>(
    options?.onAuditLogged
  );

  useEffect(() => {
    leadIdRef.current = options?.leadId;
    onAuditLoggedRef.current = options?.onAuditLogged;
  }, [options?.leadId, options?.onAuditLogged]);

  const reportViolation = useCallback(
    (violationType: ExfiltrationViolationType, fallbackMsg: string) => {
      const now = Date.now();
      if (now - lastReportAtRef.current < 2000) {
        onBlockedAction(
          "Blocked under Zero-Trust Policy (recently logged to SHA-256 Audit Ledger)."
        );
        return;
      }
      lastReportAtRef.current = now;

      void (async () => {
        try {
          const res = await fetch("/api/security/report-violation", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              violationType,
              ...(leadIdRef.current ? { leadId: leadIdRef.current } : {}),
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as {
              sequenceNumber?: number;
              anomalyTriggered?: boolean;
            };
            if (typeof data.sequenceNumber === "number") {
              onAuditLoggedRef.current?.(data.sequenceNumber);
              onBlockedAction(
                `Blocked & logged to SHA-256 Audit Ledger (Seq #${data.sequenceNumber})`
              );
              return;
            }
          }
        } catch {
          // Fall through to fallback toast if telemetry request fails
        }
        onBlockedAction(fallbackMsg);
      })();
    },
    [onBlockedAction]
  );

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "p") {
        e.preventDefault();
        reportViolation(
          "PRINT_ATTEMPT",
          "Printing is blocked under VaultEdu Zero-Trust Policy."
        );
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [reportViolation]);

  function isEditableTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName.toUpperCase();
    return tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable;
  }

  return {
    onCopy: (e: ClipboardEvent) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
      reportViolation(
        "COPY_ATTEMPT",
        "Copying protected student dossier content is blocked under Zero-Trust Policy."
      );
    },
    onCut: (e: ClipboardEvent) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
      reportViolation(
        "CUT_ATTEMPT",
        "Cutting protected student dossier content is blocked under Zero-Trust Policy."
      );
    },
    onContextMenu: (e: MouseEvent) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
      reportViolation(
        "CONTEXT_MENU",
        "Context menu is disabled on protected student dossier & timeline views."
      );
    },
  };
}
