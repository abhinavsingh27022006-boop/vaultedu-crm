import "dotenv/config";
import { ChannelType, ConsentStatus, DeviceStatus } from "@prisma/client";
import { prisma } from "../src/lib/prisma";

const BASE_URL = process.env.VERIFY_BASE_URL || "http://localhost:3000";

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

  // Setup: Login as Manager (ananya@vaultedu.in) + enroll workstation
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

  // Check 1: Team Overview & Smart SLA Reassignment
  try {
    const overviewRes = await httpRequest("/api/team/overview", jar);
    const counsellors =
      (overviewRes.json?.counsellors as Array<Record<string, unknown>>) ?? [];
    const funnel = overviewRes.json?.funnel as Record<string, number> | undefined;
    const slaBreaches =
      (overviewRes.json?.slaBreaches as Array<{ id: string }>) ?? [];

    if (overviewRes.status !== 200 || slaBreaches.length === 0) {
      throw new Error(
        `status=${overviewRes.status}, slaBreaches=${slaBreaches.length}`
      );
    }

    const breachedLeadId = slaBreaches[0].id;
    const reassignRes = await httpRequest("/api/team/reassign", jar, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        leadIds: [breachedLeadId],
        autoAllocate: true,
      }),
    });

    const reassignedCount = Number(reassignRes.json?.reassignedCount ?? 0);
    const passed =
      overviewRes.status === 200 &&
      counsellors.length > 0 &&
      Boolean(funnel && typeof funnel.NEW_LEAD === "number") &&
      slaBreaches.length > 0 &&
      reassignRes.status === 200 &&
      reassignedCount === 1;

    results.push({
      name: "1. Team Overview & Smart SLA Reassignment",
      passed,
      details: `overview=${overviewRes.status}, counsellors=${counsellors.length}, slaBreaches=${slaBreaches.length}, reassign=${reassignRes.status}, reassignedCount=${reassignedCount}`,
    });
  } catch (err) {
    results.push({
      name: "1. Team Overview & Smart SLA Reassignment",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 2: Device Approval & Instant Revocation
  try {
    const govRes = await httpRequest("/api/governance/overview", jar);
    const devices =
      (govRes.json?.devices as Array<{ id: string; status: string; deviceName: string }>) ??
      [];
    const pendingDevice = devices.find((d) => d.status === DeviceStatus.PENDING);

    if (!pendingDevice) {
      throw new Error("No PENDING device found in governance overview.");
    }

    const approveRes = await httpRequest(
      `/api/governance/devices/${pendingDevice.id}`,
      jar,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "APPROVED" }),
      }
    );

    const revokeRes = await httpRequest(
      `/api/governance/devices/${pendingDevice.id}`,
      jar,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "REVOKED" }),
      }
    );

    const passed =
      govRes.status === 200 &&
      approveRes.status === 200 &&
      (approveRes.json?.device as { status?: string } | undefined)?.status ===
        "APPROVED" &&
      revokeRes.status === 200 &&
      (revokeRes.json?.device as { status?: string } | undefined)?.status ===
        "REVOKED";

    results.push({
      name: "2. Device Approval & Instant Revocation",
      passed,
      details: `device="${pendingDevice.deviceName}", approve=${approveRes.status}, revoke=${revokeRes.status}`,
    });
  } catch (err) {
    results.push({
      name: "2. Device Approval & Instant Revocation",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 3: Gemini AI Assist + Zero-PII Proof + Postgres Cache
  try {
    const adultLead = await prisma.lead.findFirst({
      where: {
        isMinor: false,
        consentStatus: ConsentStatus.GRANTED,
        interactions: { some: {} },
      },
      include: { interactions: { take: 1 } },
    });
    if (!adultLead) {
      throw new Error("No adult lead with interactions found.");
    }

    const firstRes = await httpRequest("/api/ai/assist", jar, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ leadId: adultLead.id, forceRefresh: true }),
    });

    const brief = firstRes.json?.brief as
      | {
          targetProgram?: string;
          keyBlocker?: string;
          recommendedNextStep?: string;
        }
      | undefined;
    const proof = firstRes.json?.piiStrippedProof as
      | { rawNameRemoved?: boolean; payloadPreview?: string }
      | undefined;
    const noRawPhoneDigits = !/(?<!\d)[6-9]\d{9}(?!\d)/.test(firstRes.rawText);

    const secondRes = await httpRequest("/api/ai/assist", jar, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ leadId: adultLead.id }),
    });

    const passed =
      firstRes.status === 200 &&
      Boolean(brief?.targetProgram) &&
      Boolean(brief?.keyBlocker) &&
      Boolean(brief?.recommendedNextStep) &&
      Boolean(firstRes.json?.draftEn) &&
      Boolean(firstRes.json?.draftHinglish) &&
      proof?.rawNameRemoved === true &&
      noRawPhoneDigits &&
      secondRes.status === 200 &&
      secondRes.json?.source === "postgres-cache";

    results.push({
      name: "3. Gemini AI Assist + Zero-PII Proof + Postgres Cache",
      passed,
      details: `first=${firstRes.status} (source=${String(firstRes.json?.source)}), second=${secondRes.status} (source=${String(secondRes.json?.source)}), rawNameRemoved=${String(proof?.rawNameRemoved)}, noRawPhone=${noRawPhoneDigits}`,
    });
  } catch (err) {
    results.push({
      name: "3. Gemini AI Assist + Zero-PII Proof + Postgres Cache",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 4: DPDP Rule 10 Minor AI Safeguard
  try {
    const minorLead = await prisma.lead.findFirst({
      where: {
        isMinor: true,
        consentStatus: ConsentStatus.GRANTED,
      },
    });
    if (!minorLead) {
      throw new Error("No minor lead found.");
    }

    const res = await httpRequest("/api/ai/assist", jar, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ leadId: minorLead.id, forceRefresh: true }),
    });

    const prioritySignal = String(res.json?.prioritySignal ?? "");
    const passed =
      res.status === 200 &&
      res.json?.minorSafeguardActive === true &&
      prioritySignal.includes("DPDP Rule 10") &&
      prioritySignal.toLowerCase().includes("behavioral profiling disabled");

    results.push({
      name: "4. DPDP Rule 10 Minor AI Safeguard",
      passed,
      details: `status=${res.status}, minorSafeguardActive=${String(res.json?.minorSafeguardActive)}, prioritySignal="${prioritySignal}"`,
    });
  } catch (err) {
    results.push({
      name: "4. DPDP Rule 10 Minor AI Safeguard",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 5: DPDP Rule 8 Right to Erasure + Anonymized Funnel Preservation
  try {
    const uniqueSuffix = `${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 89)}`;
    const throwawayPhone = `96${uniqueSuffix}`;

    const captureRes = await httpRequest("/api/leads/capture", jar, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Erase Me Throwaway",
        age: 22,
        phone: throwawayPhone,
        email: `erase.${uniqueSuffix}@example.com`,
        programInterest: "MBA Marketing",
        sourceChannel: ChannelType.WEB_CHAT,
        consentGranted: true,
        notes: `Reach me on ${throwawayPhone} before erasure.`,
      }),
    });

    const leadId = (captureRes.json?.lead as { id?: string } | undefined)?.id;
    if (captureRes.status !== 201 || !leadId) {
      throw new Error(`Throwaway lead capture failed: status=${captureRes.status}`);
    }

    const eraseRes = await httpRequest(
      `/api/governance/dpdp/erase/${leadId}`,
      jar,
      { method: "POST" }
    );

    const dbLead = await prisma.lead.findUnique({ where: { id: leadId } });
    const dbInteractions = await prisma.interaction.findMany({
      where: { leadId },
      select: { bodyRedacted: true },
    });

    const erasedLeadDto = eraseRes.json?.lead as
      | { consentStatus?: string; phoneMasked?: string; fullName?: string }
      | undefined;

    const allBodiesPurged = dbInteractions.every(
      (i) => i.bodyRedacted === "[Content purged per DPDP Act Right to Erasure]"
    );

    const passed =
      eraseRes.status === 200 &&
      erasedLeadDto?.consentStatus === "ERASED" &&
      erasedLeadDto?.phoneMasked === "[ERASED]" &&
      dbLead?.phoneEncrypted === "ERASED_DPDP_RULE_8" &&
      Boolean(dbLead?.fullName.startsWith("Erased Principal #")) &&
      dbLead?.programInterest === "MBA Marketing" &&
      allBodiesPurged;

    results.push({
      name: "5. DPDP Rule 8 Right to Erasure + Funnel Preservation",
      passed,
      details: `capture=${captureRes.status}, erase=${eraseRes.status}, dbPhoneEnc="${dbLead?.phoneEncrypted}", dbName="${dbLead?.fullName}", stage="${dbLead?.stage}", purged=${allBodiesPurged}`,
    });
  } catch (err) {
    results.push({
      name: "5. DPDP Rule 8 Right to Erasure + Funnel Preservation",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 6: 72-Hour DPBI Breach Report & Cryptographic Audit Chain
  try {
    const reportRes = await httpRequest("/api/governance/dpdp/breach-report", jar, {
      method: "POST",
    });
    const verifyRes = await httpRequest("/api/governance/audit/verify", jar, {
      method: "POST",
    });

    const passed =
      reportRes.status === 200 &&
      Boolean(reportRes.json?.reportId) &&
      reportRes.json?.chainIntegrityValid === true &&
      verifyRes.status === 200 &&
      verifyRes.json?.valid === true;

    results.push({
      name: "6. 72-Hour DPBI Breach Report & SHA-256 Audit Chain",
      passed,
      details: `report=${reportRes.status} (id=${String(reportRes.json?.reportId)}, valid=${String(reportRes.json?.chainIntegrityValid)}), verify=${verifyRes.status} (valid=${String(verifyRes.json?.valid)}, records=${String(verifyRes.json?.totalRecords)})`,
    });
  } catch (err) {
    results.push({
      name: "6. 72-Hour DPBI Breach Report & SHA-256 Audit Chain",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  return results;
}

async function main() {
  const results = await runVerification();
  let allPassed = true;

  console.log("\n=== VaultEdu CRM Sprint 4 HTTP Verification ===");
  for (const r of results) {
    const status = r.passed ? "PASS" : "FAIL";
    if (!r.passed) allPassed = false;
    console.log(`[${status}] ${r.name} — ${r.details}`);
  }
  console.log("===============================================\n");

  await prisma.$disconnect();
  if (!allPassed) {
    process.exit(1);
  }
}

main().catch(async (err) => {
  console.error("Sprint 4 verification failed:", err);
  await prisma.$disconnect();
  process.exit(1);
});
