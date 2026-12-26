"use client";

import { useEffect, useState, type ReactNode } from "react";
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
} from "lucide-react";
import { ForensicWatermark } from "@/components/ForensicWatermark";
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
  onSimulateHomeIp: () => Promise<void> | void;
  onPerimeterRevoked?: (payload: BlockedState) => void;
  children: ReactNode;
}

export function AppShell({
  user,
  perimeter,
  onSimulateHomeIp,
  onPerimeterRevoked,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { showToast } = useToast();
  const [revokedState, setRevokedState] = useState<BlockedState | null>(null);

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
            (data.code === "BLOCKED_DEVICE" || data.code === "BLOCKED_IP")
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
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      <ForensicWatermark
        userName={user.name}
        deviceName={perimeter.deviceName ?? "Approved Workstation"}
        detectedIp={perimeter.detectedIp}
      />

      <header className="sticky top-0 z-30 bg-slate-950 text-slate-100 border-b border-slate-800">
        <div className="max-w-[1600px] mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          {/* Left: Logo + Role */}
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="flex items-center gap-2 font-bold text-white tracking-tight"
            >
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
              <span>VaultEdu CRM</span>
            </Link>

            <span className="rounded-full bg-indigo-500/20 border border-indigo-400/40 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-200">
              {user.role}
            </span>
            <span className="hidden sm:inline text-xs text-slate-300 font-medium">
              {user.name}
            </span>
          </div>

          {/* Center: Nav Tabs + External Demo Links */}
          <nav className="flex items-center gap-1.5 flex-wrap">
            {navItems.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    active
                      ? "bg-indigo-600 text-white"
                      : "text-slate-300 hover:text-white hover:bg-slate-800"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}

            <span className="h-4 w-px bg-slate-700 mx-1 hidden sm:inline-block" />

            <Link
              href="/widget"
              target="_blank"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-cyan-300 hover:bg-slate-800 transition-colors"
            >
              Live Web Chat
              <ExternalLink className="w-3 h-3" />
            </Link>

            <Link
              href="/kiosk"
              target="_blank"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-amber-300 hover:bg-slate-800 transition-colors"
            >
              Walk-In Kiosk
              <ExternalLink className="w-3 h-3" />
            </Link>

            <Link
              href="/economics"
              target="_blank"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-emerald-300 hover:bg-slate-800 transition-colors"
            >
              ₹/Seat Economics
              <ExternalLink className="w-3 h-3" />
            </Link>
          </nav>

          {/* Right: Security Telemetry Pills & Actions */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="hidden xl:flex items-center gap-1.5 text-[11px]">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-0.5 text-emerald-300 font-mono">
                <Network className="w-3 h-3" />
                Office IP: {perimeter.detectedIp}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-0.5 text-emerald-300">
                <Laptop className="w-3 h-3" />
                Device: Approved
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-0.5 text-emerald-300">
                <Lock className="w-3 h-3" />
                Zero-PII Masked
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-0.5 text-emerald-300">
                <FileKey2 className="w-3 h-3" />
                SHA-256 Audit
              </span>
              <span
                title="Active 8-second session kill-switch heartbeat"
                className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-0.5 text-emerald-300 font-mono"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                8s Guard
              </span>
            </div>

            <button
              type="button"
              onClick={() => void handleSimulateHome()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 px-2.5 py-1.5 text-xs font-semibold text-amber-200 transition-colors cursor-pointer"
            >
              <WifiOff className="w-3.5 h-3.5" />
              Simulate Home IP
            </button>

            <button
              type="button"
              onClick={() => void handleTestBlockedExport()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/25 px-2.5 py-1.5 text-xs font-semibold text-rose-200 transition-colors cursor-pointer"
            >
              <Ban className="w-3.5 h-3.5" />
              Test Blocked Export
            </button>

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 flex flex-col">{children}</div>
    </div>
  );
}
