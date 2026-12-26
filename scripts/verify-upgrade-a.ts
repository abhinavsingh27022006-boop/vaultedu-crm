import "dotenv/config";
import { AuditAction } from "@prisma/client";
import { prisma } from "../src/lib/prisma";
import { verifyAuditChain } from "../src/lib/audit";

const BASE_URL = process.env.VERIFY_BASE_URL || "http://localhost:3000";
const INDIAN_MOBILE_REGEX = /(?<!\d)[6-9]\d{9}(?!\d)/;

interface CheckResult {
  name: string;
  passed: boolean;
  details: string;
}

class SimpleCookieJar {
  private cookies = new Map<string, string>();

  ingest(headers: Headers) {
    for (const raw of headers.getSetCookie()) {
      const [nameValue, ...attrs] = raw.split(";").map((s) => s.trim());
      if (!nameValue) continue;
      const eqIdx = nameValue.indexOf("=");
      if (eqIdx === -1) continue;
      const name = nameValue.slice(0, eqIdx).trim();
      const value = nameValue.slice(eqIdx + 1).trim();
      const isExpired =
        attrs.some((a) => a.toLowerCase() === "max-age=0") || value === "";
      if (isExpired) {
        this.cookies.delete(name);
      } else {
        this.cookies.set(name, value);
      }
    }
  }

  toHeader(): string {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
  }
}

async function httpRequest(
  path: string,
  jar: SimpleCookieJar | null,
  init?: RequestInit
) {
  const headers = new Headers(init?.headers);
  if (jar) {
    const cookieHeader = jar.toHeader();
    if (cookieHeader) {
      headers.set("cookie", cookieHeader);
    }
  }
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers,
    redirect: "manual",
  });
  if (jar) {
    jar.ingest(res.headers);
  }
  const rawText = await res.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    json = null;
  }
  return { status: res.status, rawText, json };
}

async function runVerification(): Promise<CheckResult[]> {
  const results: CheckResult[] = [];
  const jar = new SimpleCookieJar();

  // Setup: Login as Manager (ananya@vaultedu.in) + enroll approved workstation
  const loginRes = await httpRequest("/api/auth/login", jar, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "ananya@vaultedu.in",
      password: "VaultEdu@2026",
    }),
  });
  const enrollRes = await httpRequest("/api/security/sandbox-enroll", jar, {
    method: "POST",
  });
  if (loginRes.status !== 200 || enrollRes.status !== 200) {
    throw new Error(
      `Manager login/enroll failed: login=${loginRes.status}, enroll=${enrollRes.status}`
    );
  }

  // Pick a real lead ID for Checks 1 & 3
  const leadsListRes = await httpRequest("/api/leads?limit=5", jar);
  const firstLeadId = (
    (leadsListRes.json?.leads as Array<{ id: string }> | undefined)?.[0]
  )?.id;

  // Check 1: Exfiltration Telemetry & Escalation (>=3 in 10 mins -> anomaly)
  try {
    const v1 = await httpRequest("/api/security/report-violation", jar, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        violationType: "COPY_ATTEMPT",
        ...(firstLeadId ? { leadId: firstLeadId } : {}),
      }),
    });
    const v2 = await httpRequest("/api/security/report-violation", jar, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        violationType: "PRINT_ATTEMPT",
        ...(firstLeadId ? { leadId: firstLeadId } : {}),
      }),
    });
    const v3 = await httpRequest("/api/security/report-violation", jar, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        violationType: "CONTEXT_MENU",
        ...(firstLeadId ? { leadId: firstLeadId } : {}),
      }),
    });

    const seqs = [
      Number(v1.json?.sequenceNumber ?? 0),
      Number(v2.json?.sequenceNumber ?? 0),
      Number(v3.json?.sequenceNumber ?? 0),
    ];

    const dbEntries = await prisma.auditLog.findMany({
      where: { sequenceNumber: { in: seqs } },
      select: { sequenceNumber: true, action: true, anomalyFlag: true },
    });

    const allBlockedCopyPrint =
      dbEntries.length === 3 &&
      dbEntries.every((e) => e.action === AuditAction.BLOCKED_COPY_PRINT);
    const anomalyTriggered = v3.json?.anomalyTriggered === true;

    const passed =
      v1.status === 200 &&
      v2.status === 200 &&
      v3.status === 200 &&
      allBlockedCopyPrint &&
      anomalyTriggered;

    results.push({
      name: "1. Exfiltration Telemetry & Escalation",
      passed,
      details: `statuses=[${v1.status},${v2.status},${v3.status}], seqs=[${seqs.join(",")}], dbActionOk=${allBlockedCopyPrint}, 3rdAnomalyTriggered=${anomalyTriggered}`,
    });
  } catch (err) {
    results.push({
      name: "1. Exfiltration Telemetry & Escalation",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 2: Active 8s Kill-Switch Heartbeat (0 audit spam on 200, 403 BLOCKED_IP on simulated home IP)
  try {
    const countBefore = await prisma.auditLog.count();
    const okRes = await httpRequest("/api/security/heartbeat", jar);
    const countAfter = await prisma.auditLog.count();

    const blockedRes = await httpRequest("/api/security/heartbeat", jar, {
      headers: { "x-simulate-home-ip": "true" },
    });

    const passed =
      okRes.status === 200 &&
      okRes.json?.status === "active" &&
      countBefore === countAfter &&
      blockedRes.status === 403 &&
      blockedRes.json?.code === "BLOCKED_IP";

    results.push({
      name: "2. Active 8s Kill-Switch Heartbeat",
      passed,
      details: `okStatus=${okRes.status}, auditDelta=${countAfter - countBefore}, homeIpStatus=${blockedRes.status} (${String(blockedRes.json?.code)})`,
    });
  } catch (err) {
    results.push({
      name: "2. Active 8s Kill-Switch Heartbeat",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 3: Zero-Trust Proof Payload (GET /api/leads/[id])
  try {
    if (!firstLeadId) {
      throw new Error("No lead available to inspect.");
    }
    const detailRes = await httpRequest(`/api/leads/${firstLeadId}`, jar);
    const lastAudit = detailRes.json?.lastAuditEntry as
      | { sequenceNumber?: number; recordHash?: string; action?: string }
      | undefined;
    const seqOk =
      typeof lastAudit?.sequenceNumber === "number" &&
      lastAudit.sequenceNumber > 0;
    const hashOk =
      typeof lastAudit?.recordHash === "string" &&
      /^[0-9a-f]{64}$/.test(lastAudit.recordHash);
    const noEncKeys =
      !detailRes.rawText.includes('"phoneEncrypted"') &&
      !detailRes.rawText.includes('"emailEncrypted"');
    const noRawMobile = !INDIAN_MOBILE_REGEX.test(detailRes.rawText);

    const passed =
      detailRes.status === 200 && seqOk && hashOk && noEncKeys && noRawMobile;

    results.push({
      name: "3. Zero-Trust Proof Payload",
      passed,
      details: `status=${detailRes.status}, seq=#${String(lastAudit?.sequenceNumber)}, hash64=${hashOk}, noEncFields=${noEncKeys}, noRawMobile=${noRawMobile}`,
    });
  } catch (err) {
    results.push({
      name: "3. Zero-Trust Proof Payload",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 4: Chat -> Live Video Handoff (/widget -> VIDEO -> /widget VIDEO_HANDOFF card)
  try {
    const suffix = `${Date.now().toString().slice(-5)}${Math.floor(10 + Math.random() * 89)}`;
    const widgetPhone = `95${suffix}5`;

    const startRes = await httpRequest("/api/public/widget/start", null, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Video Handoff Test",
        age: 22,
        phone: widgetPhone,
        email: `video.${suffix}@example.in`,
        programInterest: "MBA Marketing",
        initialMessage: "Can we jump on a quick video call about scholarships?",
        consentGranted: true,
      }),
    });

    const widgetToken = String(startRes.json?.widgetToken ?? "");
    const widgetLeadId = String(startRes.json?.leadId ?? "");
    if (startRes.status !== 201 || !widgetToken || !widgetLeadId) {
      throw new Error(`Widget start failed: status=${startRes.status}`);
    }

    const videoRes = await httpRequest("/api/gateway/send", jar, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        leadId: widgetLeadId,
        channel: "VIDEO",
        body: "Starting live video counselling session now.",
        metadata: { pushInviteToWebChat: true },
      }),
    });

    const receipt = videoRes.json?.gatewayReceipt as
      | { webChatInviteSent?: boolean }
      | undefined;

    const msgsRes = await httpRequest("/api/public/widget/messages", null, {
      headers: { "x-widget-token": widgetToken },
    });

    const messages =
      (msgsRes.json?.messages as Array<{
        metadata?: { type?: string; joinUrl?: string } | null;
      }>) ?? [];

    const handoffMsg = messages.find(
      (m) =>
        m.metadata?.type === "VIDEO_HANDOFF" &&
        typeof m.metadata?.joinUrl === "string" &&
        m.metadata.joinUrl.includes("meet.jit.si")
    );

    const passed =
      videoRes.status === 201 &&
      receipt?.webChatInviteSent === true &&
      msgsRes.status === 200 &&
      Boolean(handoffMsg);

    results.push({
      name: "4. Chat -> Live Video Handoff",
      passed,
      details: `widgetStart=${startRes.status}, videoSend=${videoRes.status}, inviteSent=${String(receipt?.webChatInviteSent)}, handoffUrl=${String(handoffMsg?.metadata?.joinUrl ?? "MISSING")}`,
    });
  } catch (err) {
    results.push({
      name: "4. Chat -> Live Video Handoff",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 5: Encrypted CSV Import + DPDP Rule 3 / Rule 10 / Dedup Guards
  try {
    const suffix = `${Date.now().toString().slice(-5)}${Math.floor(10 + Math.random() * 89)}`;
    const p1 = `91${suffix}1`;
    const p2 = `92${suffix}2`;
    const p3 = `93${suffix}3`;
    const p4 = `94${suffix}4`;

    const csvText = [
      "fullName,age,phone,email,programInterest,campusOrTrack,consentGranted",
      `CSV Adult One,22,${p1},adult1.${suffix}@example.in,MBA Finance,Gurgaon Campus,true`,
      `CSV Adult Two,23,${p2},adult2.${suffix}@example.in,B.Tech CSE,Noida Campus,true`,
      `CSV Minor One,17,${p3},minor.${suffix}@example.in,NEET-UG 2027,Pune Campus,true`,
      `CSV Dup Row One,22,${p1},adult1.${suffix}@example.in,MBA Finance,Gurgaon Campus,yes`,
      `CSV No Consent,21,${p4},noconsent.${suffix}@example.in,BBA Honors,Bengaluru Hub,false`,
    ].join("\n");

    const importRes = await httpRequest("/api/leads/import-csv", jar, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        csvText,
        sourcePortal: "Shiksha.com",
      }),
    });

    const summary = importRes.json?.summary as
      | {
          created?: number;
          minorsLocked?: number;
          deduplicated?: number;
          skippedNoConsent?: number;
        }
      | undefined;

    const noRawMobile = !INDIAN_MOBILE_REGEX.test(importRes.rawText);

    const passed =
      importRes.status === 200 &&
      summary?.created === 3 &&
      summary?.minorsLocked === 1 &&
      summary?.deduplicated === 1 &&
      summary?.skippedNoConsent === 1 &&
      noRawMobile;

    results.push({
      name: "5. Encrypted CSV Import + DPDP/Dedup Guards",
      passed,
      details: `status=${importRes.status}, created=${String(summary?.created)}, minorsLocked=${String(summary?.minorsLocked)}, deduplicated=${String(summary?.deduplicated)}, skippedNoConsent=${String(summary?.skippedNoConsent)}, noRawMobile=${noRawMobile}`,
    });
  } catch (err) {
    results.push({
      name: "5. Encrypted CSV Import + DPDP/Dedup Guards",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 6: Cryptographic Audit Chain Integrity
  try {
    const chain = await verifyAuditChain();
    results.push({
      name: "6. Cryptographic Audit Chain Integrity",
      passed: chain.valid === true,
      details: `valid=${chain.valid}, totalRecords=${chain.totalRecords}${
        chain.brokenAtSequence ? `, brokenAt=${chain.brokenAtSequence}` : ""
      }`,
    });
  } catch (err) {
    results.push({
      name: "6. Cryptographic Audit Chain Integrity",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  return results;
}

async function main() {
  const results = await runVerification();
  let allPassed = true;

  console.log("\n=== VaultEdu CRM Upgrade Sprint A Verification ===");
  for (const r of results) {
    const status = r.passed ? "PASS" : "FAIL";
    if (!r.passed) allPassed = false;
    console.log(`[${status}] ${r.name} — ${r.details}`);
  }
  console.log("==================================================\n");

  await prisma.$disconnect();
  if (!allPassed) {
    process.exit(1);
  }
}

main().catch(async (err) => {
  console.error("Upgrade Sprint A verification failed:", err);
  await prisma.$disconnect();
  process.exit(1);
});
