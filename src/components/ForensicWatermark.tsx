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

const CLIPBOARD_BLOCK_MESSAGE =
  "[BLOCKED BY VAULTEDU ZERO-TRUST POLICY — INCIDENT LOGGED TO SHA-256 AUDIT LEDGER]";

// Shared module-level debounce & active lead context so mounting the guard in
// AppShell + child pages never emits duplicate audit entries or drops leadId.
let lastGlobalViolationAt = 0;
let sharedActiveLeadId: string | undefined;

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
    const el = target as
      | HTMLInputElement
      | HTMLTextAreaElement
      | HTMLSelectElement;
    if ("disabled" in el && el.disabled) return false;
    if ("readOnly" in el && el.readOnly) return false;
    return true;
  }
  const contentEditableAttr = target.getAttribute("contenteditable");
  if (contentEditableAttr === "true" || target.isContentEditable) {
    const ceHost = target.closest('[contenteditable="true"]');
    return ceHost !== null || target.isContentEditable;
  }
  return false;
}

/**
 * Global document-level anti-exfiltration guard.
 * Blocks Ctrl/Cmd+P everywhere and blocks Ctrl/Cmd+A, C, X, copy, cut, and
 * contextmenu on all non-editable elements (protecting /dashboard, /team, /governance).
 * Debounces telemetry calls to POST /api/security/report-violation (max 1 / 2s).
 */
export function useAntiExfiltrationGuard(
  onBlockedAction: (msg: string) => void,
  options?: AntiExfiltrationOptions
) {
  const leadIdRef = useRef<string | undefined>(options?.leadId);
  const onAuditLoggedRef = useRef<((seq: number) => void) | undefined>(
    options?.onAuditLogged
  );

  useEffect(() => {
    leadIdRef.current = options?.leadId;
    onAuditLoggedRef.current = options?.onAuditLogged;
    if (options?.leadId !== undefined) {
      sharedActiveLeadId = options.leadId;
      return () => {
        if (sharedActiveLeadId === options.leadId) {
          sharedActiveLeadId = undefined;
        }
      };
    }
    return undefined;
  }, [options?.leadId, options?.onAuditLogged]);

  const reportViolation = useCallback(
    (violationType: ExfiltrationViolationType, fallbackMsg: string) => {
      const now = Date.now();
      if (now - lastGlobalViolationAt < 2000) {
        return;
      }
      lastGlobalViolationAt = now;

      const resolvedLeadId = leadIdRef.current ?? sharedActiveLeadId;

      void (async () => {
        try {
          const res = await fetch("/api/security/report-violation", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              violationType,
              ...(resolvedLeadId ? { leadId: resolvedLeadId } : {}),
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
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();

      // Ctrl/Cmd + P is ALWAYS blocked globally
      if (key === "p") {
        e.preventDefault();
        reportViolation(
          "PRINT_ATTEMPT",
          "Printing is blocked under VaultEdu Zero-Trust Policy."
        );
        return;
      }

      if (isEditableElement(e.target)) return;

      if (key === "a") {
        e.preventDefault();
        window.getSelection()?.removeAllRanges();
        reportViolation(
          "COPY_ATTEMPT",
          "Select-All is disabled on protected VaultEdu views."
        );
      } else if (key === "c") {
        e.preventDefault();
        window.getSelection()?.removeAllRanges();
        reportViolation(
          "COPY_ATTEMPT",
          "Copying protected student dossier content is blocked under Zero-Trust Policy."
        );
      } else if (key === "x") {
        e.preventDefault();
        window.getSelection()?.removeAllRanges();
        reportViolation(
          "CUT_ATTEMPT",
          "Cutting protected student dossier content is blocked under Zero-Trust Policy."
        );
      }
    }

    function handleCopy(e: globalThis.ClipboardEvent) {
      if (isEditableElement(e.target)) return;
      e.preventDefault();
      try {
        e.clipboardData?.setData("text/plain", CLIPBOARD_BLOCK_MESSAGE);
      } catch {
        // Ignore browsers blocking clipboard mutation
      }
      window.getSelection()?.removeAllRanges();
      reportViolation(
        "COPY_ATTEMPT",
        "Copying protected student dossier content is blocked under Zero-Trust Policy."
      );
    }

    function handleCut(e: globalThis.ClipboardEvent) {
      if (isEditableElement(e.target)) return;
      e.preventDefault();
      try {
        e.clipboardData?.setData("text/plain", CLIPBOARD_BLOCK_MESSAGE);
      } catch {
        // Ignore browsers blocking clipboard mutation
      }
      window.getSelection()?.removeAllRanges();
      reportViolation(
        "CUT_ATTEMPT",
        "Cutting protected student dossier content is blocked under Zero-Trust Policy."
      );
    }

    function handleContextMenu(e: globalThis.MouseEvent) {
      if (isEditableElement(e.target)) return;
      e.preventDefault();
      reportViolation(
        "CONTEXT_MENU",
        "Context menu is disabled on protected student dossier & timeline views."
      );
    }

    document.addEventListener("keydown", handleKeyDown, true);
    document.addEventListener("copy", handleCopy, true);
    document.addEventListener("cut", handleCut, true);
    document.addEventListener("contextmenu", handleContextMenu, true);

    return () => {
      document.removeEventListener("keydown", handleKeyDown, true);
      document.removeEventListener("copy", handleCopy, true);
      document.removeEventListener("cut", handleCut, true);
      document.removeEventListener("contextmenu", handleContextMenu, true);
    };
  }, [reportViolation]);

  return {
    onCopy: (e: ClipboardEvent) => {
      if (isEditableElement(e.target)) return;
      e.preventDefault();
      try {
        e.clipboardData?.setData("text/plain", CLIPBOARD_BLOCK_MESSAGE);
      } catch {
        // Ignore
      }
      window.getSelection()?.removeAllRanges();
      reportViolation(
        "COPY_ATTEMPT",
        "Copying protected student dossier content is blocked under Zero-Trust Policy."
      );
    },
    onCut: (e: ClipboardEvent) => {
      if (isEditableElement(e.target)) return;
      e.preventDefault();
      try {
        e.clipboardData?.setData("text/plain", CLIPBOARD_BLOCK_MESSAGE);
      } catch {
        // Ignore
      }
      window.getSelection()?.removeAllRanges();
      reportViolation(
        "CUT_ATTEMPT",
        "Cutting protected student dossier content is blocked under Zero-Trust Policy."
      );
    },
    onContextMenu: (e: MouseEvent) => {
      if (isEditableElement(e.target)) return;
      e.preventDefault();
      reportViolation(
        "CONTEXT_MENU",
        "Context menu is disabled on protected student dossier & timeline views."
      );
    },
  };
}
