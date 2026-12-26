"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PerimeterBlockedScreen } from "@/components/PerimeterBlockedScreen";
import { useAntiExfiltrationGuard } from "@/components/ForensicWatermark";
import { useToast } from "@/components/ToastProvider";
import { LeadQueuePane } from "@/components/cockpit/LeadQueuePane";
import { TimelineComposerPane } from "@/components/cockpit/TimelineComposerPane";
import { DossierInspectorPane } from "@/components/cockpit/DossierInspectorPane";
import { VideoRoomModal } from "@/components/cockpit/VideoRoomModal";
import { InboundSimulatorModal } from "@/components/cockpit/InboundSimulatorModal";
import { QuickCaptureModal } from "@/components/cockpit/QuickCaptureModal";
import type {
  BlockedState,
  InsertedDraftPayload,
  InteractionItem,
  PerimeterInfo,
  SafeLeadRow,
  SafeUser,
} from "@/components/cockpit/types";

export default function DashboardPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<SafeUser | null>(null);
  const [perimeter, setPerimeter] = useState<PerimeterInfo | null>(null);
  const [blocked, setBlocked] = useState<BlockedState | null>(null);

  const [leads, setLeads] = useState<SafeLeadRow[]>([]);
  const [totalLeads, setTotalLeads] = useState(0);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [selectedLead, setSelectedLead] = useState<SafeLeadRow | null>(null);
  const [interactions, setInteractions] = useState<InteractionItem[]>([]);
  const [loadingDossier, setLoadingDossier] = useState(false);
  const [auditLogged, setAuditLogged] = useState(false);

  const [inboundSimOpen, setInboundSimOpen] = useState(false);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [insertedDraft, setInsertedDraft] =
    useState<InsertedDraftPayload | null>(null);
  const [videoModal, setVideoModal] = useState<{
    open: boolean;
    joinUrl: string;
    roomId: string;
  }>({ open: false, joinUrl: "", roomId: "" });

  const latestTimestampRef = useRef<string | null>(null);

  const handleBlockedAction = useCallback(
    (msg: string) => {
      showToast({
        tone: "warning",
        title: "Zero-Trust Anti-Exfiltration Guard",
        description: msg,
      });
    },
    [showToast]
  );

  const antiExfiltrationHandlers = useAntiExfiltrationGuard(handleBlockedAction);

  const loadDossier = useCallback(
    async (leadId: string) => {
      setSelectedLeadId(leadId);
      setLoadingDossier(true);
      setAuditLogged(false);

      try {
        const res = await fetch(`/api/leads/${leadId}`, { cache: "no-store" });
        const data = await res.json();
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        if (
          res.status === 403 &&
          (data.code === "BLOCKED_IP" || data.code === "BLOCKED_DEVICE")
        ) {
          setBlocked({
            code: data.code,
            detectedIp: data.detectedIp ?? "unknown",
            deviceStatus: data.deviceStatus,
            isSimulatedHomeIp: data.isSimulatedHomeIp,
            message: data.message,
          });
          return;
        }
        if (res.ok) {
          const fullLead: SafeLeadRow = {
            ...data.lead,
            assignedTo: data.assignedTo ?? null,
          };
          const list: InteractionItem[] = data.interactions ?? [];
          setSelectedLead(fullLead);
          setInteractions(list);
          setAuditLogged(Boolean(data.auditLogged));
          latestTimestampRef.current =
            list.length > 0 ? list[list.length - 1].createdAt : null;
        } else {
          showToast({
            tone: "error",
            title: "Unable to open dossier",
            description: data.message ?? "Access denied.",
          });
        }
      } finally {
        setLoadingDossier(false);
      }
    },
    [router, showToast]
  );

  const loadWorkspace = useCallback(
    async (preferLeadId?: string) => {
      setLoading(true);
      setBlocked(null);

      try {
        const meRes = await fetch("/api/auth/me", { cache: "no-store" });
        if (meRes.status === 401) {
          router.push("/login");
          return;
        }
        const meData = await meRes.json();
        setUser(meData.user);
        setPerimeter(meData.perimeter);

        const leadsRes = await fetch("/api/leads?limit=25", {
          cache: "no-store",
        });
        if (leadsRes.status === 401) {
          router.push("/login");
          return;
        }
        const leadsData = await leadsRes.json();

        if (
          leadsRes.status === 403 &&
          (leadsData.code === "BLOCKED_IP" ||
            leadsData.code === "BLOCKED_DEVICE")
        ) {
          setBlocked({
            code: leadsData.code,
            detectedIp:
              leadsData.detectedIp ?? meData.perimeter?.detectedIp ?? "unknown",
            deviceStatus:
              leadsData.deviceStatus ?? meData.perimeter?.deviceStatus,
            isSimulatedHomeIp:
              leadsData.isSimulatedHomeIp ??
              meData.perimeter?.isSimulatedHomeIp,
            message: leadsData.message,
          });
          setLoading(false);
          return;
        }

        if (leadsRes.ok) {
          const rows: SafeLeadRow[] = leadsData.leads ?? [];
          setLeads(rows);
          setTotalLeads(leadsData.total ?? rows.length);

          const targetId =
            preferLeadId ??
            (selectedLeadId && rows.some((r) => r.id === selectedLeadId)
              ? selectedLeadId
              : rows[0]?.id ?? null);

          if (targetId) {
            void loadDossier(targetId);
          } else {
            setSelectedLead(null);
            setInteractions([]);
          }
        }
      } catch {
        showToast({
          tone: "error",
          title: "Gateway Error",
          description: "Failed to reach VaultEdu security gateway.",
        });
      } finally {
        setLoading(false);
      }
    },
    [loadDossier, router, selectedLeadId, showToast]
  );

  useEffect(() => {
    void loadWorkspace();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live 3-second polling via /api/leads/[id]/interactions (ZERO VIEW_PROFILE audit spam)
  useEffect(() => {
    if (!selectedLeadId || blocked) return;

    const timer = setInterval(async () => {
      try {
        const afterParam = latestTimestampRef.current
          ? `?after=${encodeURIComponent(latestTimestampRef.current)}`
          : "";
        const res = await fetch(
          `/api/leads/${selectedLeadId}/interactions${afterParam}`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const data = await res.json();
        const incoming: InteractionItem[] = data.interactions ?? [];
        if (incoming.length > 0) {
          setInteractions((prev) => {
            const existingIds = new Set(prev.map((p) => p.id));
            const uniqueNew = incoming.filter((i) => !existingIds.has(i.id));
            if (uniqueNew.length === 0) return prev;
            const merged = [...prev, ...uniqueNew];
            latestTimestampRef.current =
              merged[merged.length - 1]?.createdAt ?? latestTimestampRef.current;
            return merged;
          });
        }
        if (data.leadStage) {
          setSelectedLead((prev) =>
            prev
              ? {
                  ...prev,
                  stage: data.leadStage,
                  consentStatus: data.consentStatus ?? prev.consentStatus,
                  guardianConsentVerified:
                    typeof data.guardianConsentVerified === "boolean"
                      ? data.guardianConsentVerified
                      : prev.guardianConsentVerified,
                }
              : prev
          );
        }
      } catch {
        // Ignore transient poll hiccups
      }
    }, 3000);

    return () => clearInterval(timer);
  }, [selectedLeadId, blocked]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] text-slate-600 gap-2.5">
        <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
        <span className="text-sm font-medium">
          Verifying zero-trust office perimeter...
        </span>
      </div>
    );
  }

  if (blocked) {
    return (
      <PerimeterBlockedScreen
        code={blocked.code}
        detectedIp={blocked.detectedIp}
        deviceStatus={blocked.deviceStatus}
        isSimulatedHomeIp={blocked.isSimulatedHomeIp}
        message={blocked.message}
        onResolved={() => void loadWorkspace()}
        onLogout={() => void handleLogout()}
      />
    );
  }

  if (!user || !perimeter) {
    return null;
  }

  return (
    <AppShell
      user={user}
      perimeter={perimeter}
      onSimulateHomeIp={() => loadWorkspace()}
    >
      <div className="flex-1 flex flex-col lg:flex-row max-w-[1600px] w-full mx-auto">
        <LeadQueuePane
          leads={leads}
          totalLeads={totalLeads}
          selectedLeadId={selectedLeadId}
          onSelectLead={(id) => void loadDossier(id)}
          onOpenCapture={() => setCaptureOpen(true)}
        />

        <TimelineComposerPane
          lead={selectedLead}
          interactions={interactions}
          loadingDossier={loadingDossier}
          insertedDraft={insertedDraft}
          antiExfiltrationHandlers={antiExfiltrationHandlers}
          onOpenInboundSim={() => setInboundSimOpen(true)}
          onOpenVideoRoom={(joinUrl, roomId) =>
            setVideoModal({ open: true, joinUrl, roomId })
          }
          onOutboundSent={(newInteraction, updatedLead, provider) => {
            setInteractions((prev) => {
              if (prev.some((p) => p.id === newInteraction.id)) return prev;
              latestTimestampRef.current = newInteraction.createdAt;
              return [...prev, newInteraction];
            });
            setSelectedLead((prev) =>
              prev ? { ...prev, ...updatedLead } : updatedLead
            );
            setLeads((prev) =>
              prev.map((row) =>
                row.id === updatedLead.id
                  ? {
                      ...row,
                      ...updatedLead,
                      interactionCount: (row.interactionCount ?? 0) + 1,
                    }
                  : row
              )
            );
            showToast({
              tone: "success",
              title: `Dispatched via ${provider}`,
              description: `Channel ${newInteraction.channel} logged & audited.`,
            });
          }}
          onError={(title, message) =>
            showToast({ tone: "error", title, description: message })
          }
        />

        <DossierInspectorPane
          lead={selectedLead}
          auditLogged={auditLogged}
          antiExfiltrationHandlers={antiExfiltrationHandlers}
          onInsertDraft={(text) => {
            setInsertedDraft({ nonce: Date.now(), text });
            showToast({
              tone: "info",
              title: "Draft Inserted into Composer",
              description: "Review and hit Send when ready.",
            });
          }}
          onLeadUpdated={(updated, summaryMsg) => {
            setSelectedLead((prev) =>
              prev ? { ...prev, ...updated } : updated
            );
            setLeads((prev) =>
              prev.map((row) =>
                row.id === updated.id ? { ...row, ...updated } : row
              )
            );
            showToast({
              tone: "success",
              title: "Dossier Updated",
              description: summaryMsg,
            });
          }}
          onError={(title, message) =>
            showToast({ tone: "error", title, description: message })
          }
        />
      </div>

      {selectedLead && (
        <InboundSimulatorModal
          open={inboundSimOpen}
          leadId={selectedLead.id}
          studentName={selectedLead.fullName}
          onClose={() => setInboundSimOpen(false)}
          onSimulated={(piiCount) => {
            showToast({
              tone: piiCount > 0 ? "warning" : "success",
              title: "Inbound Message Ingested",
              description:
                piiCount > 0
                  ? `${piiCount} inline PII item(s) scrubbed server-side.`
                  : "Appended to unified timeline.",
            });
          }}
        />
      )}

      <QuickCaptureModal
        open={captureOpen}
        onClose={() => setCaptureOpen(false)}
        onCaptured={({ leadId, isExistingLead, assignedCounsellorName }) => {
          showToast({
            tone: "success",
            title: isExistingLead
              ? "Deduplicated Existing Lead"
              : "New Encrypted Lead Created",
            description: `Assigned to ${assignedCounsellorName}.`,
          });
          void loadWorkspace(leadId);
        }}
      />

      <VideoRoomModal
        open={videoModal.open}
        studentName={selectedLead?.fullName ?? "Student"}
        joinUrl={videoModal.joinUrl}
        roomId={videoModal.roomId}
        onClose={() => setVideoModal({ open: false, joinUrl: "", roomId: "" })}
      />
    </AppShell>
  );
}
