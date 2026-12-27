"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ShieldCheck,
  WifiOff,
  Ban,
  LogOut,
  ExternalLink,
  Network,
  Laptop,
  Lock,
  FileKey2,
  ChevronDown,
  FlaskConical,
} from "lucide-react";
import { DemoTourWidget } from "@/components/DemoTourWidget";
import {
  ForensicWatermark,
  useAntiExfiltrationGuard,
} from "@/components/ForensicWatermark";
import { PerimeterBlockedScreen } from "@/components/PerimeterBlockedScreen";
import { useToast } from "@/components/ToastProvider";
import type {
  BlockedState,
  PerimeterInfo,
  SafeUser,
} from "@/components/cockpit/types";

interface AppShellProps {
  user: SafeUser;
  perimeter: PerimeterInfo;
  lockViewport?: boolean;
  onSimulateHomeIp: () => Promise<void> | void;
  onPerimeterRevoked?: (payload: BlockedState) => void;
  children: ReactNode;
}

export function AppShell({
  user,
  perimeter,
  lockViewport = false,
  onSimulateHomeIp,
  onPerimeterRevoked,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { showToast } = useToast();
  const [revokedState, setRevokedState] = useState<BlockedState | null>(null);
  const [sandboxMenuOpen, setSandboxMenuOpen] = useState(false);
  const [deskLocked, setDeskLocked] = useState(false);
  const sandboxMenuRef = useRef<HTMLDivElement | null>(null);

  // Global Alt+L Desk Privacy Lock toggle (prevents shoulder-surfing)
  useEffect(() => {
    function handleDeskLockShortcut(e: KeyboardEvent) {
      if (
        e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        (e.key.toLowerCase() === "l" || e.code === "KeyL")
      ) {
        e.preventDefault();
        setSandboxMenuOpen(false);
        setDeskLocked((prev) => !prev);
      }
    }
    window.addEventListener("keydown", handleDeskLockShortcut);
    return () => window.removeEventListener("keydown", handleDeskLockShortcut);
  }, []);

  // Close Security Sandbox dropdown on outside click or Escape
  useEffect(() => {
    if (!sandboxMenuOpen) return;
    function handleOutsideClick(e: MouseEvent) {
      if (
        sandboxMenuRef.current &&
        !sandboxMenuRef.current.contains(e.target as Node)
      ) {
        setSandboxMenuOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setSandboxMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [sandboxMenuOpen]);

  const handleGlobalBlockedAction = useCallback(
    (msg: string) => {
      showToast({
        tone: "error",
        title: "Zero-Trust Copy-Lock Triggered",
        description: msg,
      });
    },
    [showToast]
  );

  // Global document-level Ctrl+A/C/X/P, copy, cut, and contextmenu guard
  useAntiExfiltrationGuard(handleGlobalBlockedAction);

  // 8-second Kill-Switch Heartbeat (pauses when tab is hidden; ZERO audit logs on 200 OK)
  useEffect(() => {
    let active = true;
    let inFlight = false;

    const pingHeartbeat = async () => {
      if (!active || inFlight) return;
      if (typeof document !== "undefined" && document.hidden) return;
      inFlight = true;
      try {
        const res = await fetch("/api/security/heartbeat", {
          cache: "no-store",
        });
        if (!active) return;
        if (res.status === 403) {
          const data = await res.json().catch(() => null);
          if (
            data &&
            (data.code === "BLOCKED_DEVICE" ||
              data.code === "BLOCKED_IP" ||
              data.code === "ACCOUNT_SUSPENDED")
          ) {
            const payload: BlockedState = {
              code: data.code,
              detectedIp: data.detectedIp ?? perimeter.detectedIp,
              deviceStatus: data.deviceStatus,
              isSimulatedHomeIp: data.isSimulatedHomeIp,
              message: data.message,
            };
            if (onPerimeterRevoked) {
              onPerimeterRevoked(payload);
            } else {
              setRevokedState(payload);
            }
          }
        }
      } catch {
        // Ignore transient network hiccups; next 8s tick will re-verify
      } finally {
        inFlight = false;
      }
    };

    const timer = setInterval(() => {
      void pingHeartbeat();
    }, 8000);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [onPerimeterRevoked, perimeter.detectedIp]);

  async function handleTestBlockedExport() {
    try {
      const res = await fetch("/api/leads/export", { cache: "no-store" });
      const data = await res.json();
      showToast({
        tone: "error",
        title: `HTTP ${res.status} ${data.code ?? "BLOCKED_EXPORT"}`,
        description:
          "Bulk export disabled & logged to SHA-256 Audit Ledger.",
      });
    } catch {
      showToast({
        tone: "error",
        title: "Export Check Failed",
        description: "Unable to reach /api/leads/export.",
      });
    }
  }

  async function handleSimulateHome() {
    await fetch("/api/security/simulate-perimeter", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ simulateHomeIp: true }),
    });
    await onSimulateHomeIp();
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  if (revokedState) {
    return (
      <PerimeterBlockedScreen
        code={revokedState.code}
        detectedIp={revokedState.detectedIp}
        deviceStatus={revokedState.deviceStatus}
        isSimulatedHomeIp={revokedState.isSimulatedHomeIp}
        message={revokedState.message}
        onResolved={() => {
          setRevokedState(null);
          void onSimulateHomeIp();
        }}
        onLogout={() => void handleLogout()}
      />
    );
  }

  const navItems = [
    { href: "/dashboard", label: "Cockpit", visible: true },
    {
      href: "/team",
      label: "Team Lead",
      visible: user.role === "TEAM_LEAD" || user.role === "MANAGER",
    },
    {
      href: "/governance",
      label: "Governance & DPDP",
      visible: user.role === "MANAGER",
    },
  ].filter((item) => item.visible);

  return (
    <div
      className={`${
        lockViewport ? "min-h-screen lg:h-screen lg:overflow-hidden" : "min-h-screen"
      } flex flex-col bg-[#F8FAFC] text-slate-900`}
    >
      <ForensicWatermark
        userName={user.name}
        deviceName={perimeter.deviceName ?? "Approved Workstation"}
        detectedIp={perimeter.detectedIp}
      />

      <header className="sticky top-0 z-30 bg-slate-950 text-slate-100 border-b border-slate-800">
        <div className="max-w-[1600px] mx-auto px-3.5 py-2 flex flex-wrap xl:flex-nowrap items-center justify-between gap-2">
          {/* Left: Logo + Role + Name */}
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/dashboard"
              className="flex items-center gap-1.5 font-bold text-sm text-white tracking-tight whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
              <span>VaultEdu CRM</span>
            </Link>

            <span className="rounded-full bg-indigo-500/20 border border-indigo-400/40 px-2 py-0.5 text-[10px] font-semibold text-indigo-200 whitespace-nowrap shrink-0">
              {user.role}
            </span>
            <span className="hidden 2xl:inline text-xs text-slate-300 font-medium whitespace-nowrap shrink-0">
              {user.name}
            </span>
            <span
              title={user.name}
              className="hidden sm:inline 2xl:hidden text-[11px] text-slate-300 font-medium whitespace-nowrap shrink-0 max-w-[88px] truncate"
            >
              {user.name.split(" ")[0]}
            </span>
          </div>

          {/* Center: Nav Tabs + External Demo Links */}
          <nav className="flex items-center gap-1 flex-wrap xl:flex-nowrap shrink-0">
            {navItems.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={item.label}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-indigo-600 text-white"
                      : "text-slate-300 hover:text-white hover:bg-slate-800"
                  }`}
                >
                  {item.href === "/governance" ? (
                    <>
                      Governance
                      <span className="hidden 2xl:inline"> &amp; DPDP</span>
                    </>
                  ) : (
                    item.label
                  )}
                </Link>
              );
            })}

            <span className="h-4 w-px bg-slate-700 mx-1 hidden sm:inline-block shrink-0" />

            <Link
              href="/widget"
              target="_blank"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium text-cyan-300 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              Student Portal
              <ExternalLink className="w-3 h-3 shrink-0" />
            </Link>

            <Link
              href="/kiosk"
              target="_blank"
              title="Walk-In Kiosk"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium text-amber-300 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <span>
                <span className="hidden 2xl:inline">Walk-In </span>Kiosk
              </span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </Link>

            <Link
              href="/economics"
              target="_blank"
              title="₹/Seat Economics"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium text-emerald-300 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <span>
                ₹/Seat<span className="hidden 2xl:inline"> Economics</span>
              </span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </Link>
          </nav>

          {/* Right: Security Telemetry Pills, Sandbox Dropdown & Logout */}
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="hidden 2xl:flex items-center gap-1.5 text-[11px] shrink-0">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2 py-0.5 text-emerald-300 font-mono whitespace-nowrap shrink-0">
                <Network className="w-3 h-3 shrink-0" />
                {perimeter.detectedIp}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2 py-0.5 text-emerald-300 whitespace-nowrap shrink-0">
                <Laptop className="w-3 h-3 shrink-0" />
                Approved
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2 py-0.5 text-emerald-300 whitespace-nowrap shrink-0">
                <Lock className="w-3 h-3 shrink-0" />
                Zero-PII
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2 py-0.5 text-emerald-300 whitespace-nowrap shrink-0">
                <FileKey2 className="w-3 h-3 shrink-0" />
                SHA-256
              </span>
            </div>

            <button
              type="button"
              onClick={() => setSandboxMenuOpen((prev) => !prev)}
              title="Active 8-second session kill-switch heartbeat — click for telemetry"
              className="hidden sm:inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2 py-0.5 text-[11px] text-emerald-300 font-mono whitespace-nowrap shrink-0 hover:bg-emerald-500/25 cursor-pointer"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              8s Guard
            </button>

            <button
              type="button"
              onClick={() => setDeskLocked(true)}
              title="Lock Desk (Alt+L) — Blur student records when stepping away"
              aria-label="Lock Desk (Alt+L)"
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-400/40 bg-indigo-500/15 hover:bg-indigo-500/25 px-2 py-1.5 text-[11px] font-semibold text-indigo-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Lock Desk</span>
            </button>

            <div className="relative shrink-0" ref={sandboxMenuRef}>
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={sandboxMenuOpen}
                onClick={() => setSandboxMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 px-2.5 py-1.5 text-xs font-semibold text-amber-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <FlaskConical className="w-3.5 h-3.5 shrink-0" />
                <span>Security Sandbox</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                    sandboxMenuOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {sandboxMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-700 bg-slate-900 shadow-2xl p-2 z-50 text-left space-y-1.5"
                >
                  <div className="rounded-lg border border-slate-800 bg-slate-950/80 px-2.5 py-2 space-y-1 text-[11px]">
                    <div className="flex items-center justify-between text-emerald-300 font-mono">
                      <span className="inline-flex items-center gap-1">
                        <Network className="w-3 h-3" />
                        Office IP
                      </span>
                      <span>{perimeter.detectedIp}</span>
                    </div>
                    <div className="flex items-center justify-between text-slate-300">
                      <span className="inline-flex items-center gap-1">
                        <Laptop className="w-3 h-3 text-emerald-400" />
                        Workstation
                      </span>
                      <span className="text-emerald-300 font-medium">
                        Approved
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-300">
                      <span className="inline-flex items-center gap-1">
                        <Lock className="w-3 h-3 text-emerald-400" />
                        PII Policy
                      </span>
                      <span className="text-emerald-300 font-medium">
                        Zero-PII Masked
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-300">
                      <span className="inline-flex items-center gap-1">
                        <FileKey2 className="w-3 h-3 text-emerald-400" />
                        Ledger
                      </span>
                      <span className="text-emerald-300 font-medium">
                        SHA-256 Chain
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setSandboxMenuOpen(false);
                      void handleSimulateHome();
                    }}
                    className="w-full flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 px-3 py-2 text-xs font-semibold text-amber-200 transition-colors cursor-pointer"
                  >
                    <WifiOff className="w-3.5 h-3.5 shrink-0" />
                    <span>Simulate Home IP (403)</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setSandboxMenuOpen(false);
                      void handleTestBlockedExport();
                    }}
                    className="w-full flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/25 px-3 py-2 text-xs font-semibold text-rose-200 transition-colors cursor-pointer"
                  >
                    <Ban className="w-3.5 h-3.5 shrink-0" />
                    <span>Test Blocked Export (403)</span>
                  </button>

                  <p className="px-2 pt-1 pb-0.5 text-[10px] text-slate-400 text-center">
                    Try Ctrl+C or Ctrl+P anywhere
                  </p>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              Logout
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 min-h-0 flex flex-col">{children}</div>
      <DemoTourWidget />

      {deskLocked && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="desk-lock-title"
          className="fixed inset-0 z-[100] backdrop-blur-xl bg-slate-950/85 flex items-center justify-center p-6"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-700/80 bg-slate-900/95 shadow-2xl p-8 text-center space-y-5">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-indigo-500/20 border border-indigo-400/40 flex items-center justify-center text-indigo-300 shadow-inner">
              <ShieldCheck className="w-7 h-7" />
            </div>

            <div className="space-y-1.5">
              <p className="text-[10px] font-mono uppercase tracking-widest text-emerald-400 font-semibold">
                VaultEdu Zero-Trust Shield
              </p>
              <h2
                id="desk-lock-title"
                className="text-xl font-bold tracking-tight text-white"
              >
                Workstation Privacy Lock Active
              </h2>
            </div>

            <div className="inline-flex items-center gap-2 rounded-full bg-slate-950/80 border border-slate-700 px-3.5 py-1.5 text-xs">
              <span className="font-semibold text-slate-100">{user.name}</span>
              <span className="text-slate-500">•</span>
              <span className="font-mono text-[11px] font-semibold text-indigo-300">
                {user.role}
              </span>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed">
              All student records hidden from shoulder-surfing while desk is
              unattended.
            </p>

            <button
              type="button"
              autoFocus
              onClick={() => setDeskLocked(false)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-3 text-sm font-semibold text-white transition-colors shadow-lg shadow-indigo-950/50 cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              Unlock Workstation (Alt+L)
            </button>

            <p className="text-[11px] text-slate-500">
              Your encrypted session remains active behind this screen.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
