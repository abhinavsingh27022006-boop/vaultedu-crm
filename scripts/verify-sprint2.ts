import "dotenv/config";
import { AuditAction } from "@prisma/client";
import { prisma } from "../src/lib/prisma";
import { verifyAuditChain } from "../src/lib/audit";

const BASE_URL = process.env.VERIFY_BASE_URL || "http://localhost:3000";

interface CheckResult {
  name: string;
  passed: boolean;
  details: string;
}

class SimpleCookieJar {
  private cookies = new Map<string, { value: string; httpOnly: boolean }>();

  ingest(headers: Headers) {
    const setCookies = headers.getSetCookie();
    for (const raw of setCookies) {
      const segments = raw.split(";").map((s) => s.trim());
      const [nameValue, ...attrs] = segments;
      if (!nameValue) continue;
      const eqIdx = nameValue.indexOf("=");
      if (eqIdx === -1) continue;
      const name = nameValue.slice(0, eqIdx).trim();
      const value = nameValue.slice(eqIdx + 1).trim();
      const lowerAttrs = attrs.map((a) => a.toLowerCase());
      const isExpired =
        lowerAttrs.some((a) => a === "max-age=0") || value === "";
      if (isExpired) {
        this.cookies.delete(name);
      } else {
        this.cookies.set(name, {
          value,
          httpOnly: lowerAttrs.includes("httponly"),
        });
      }
    }
  }

  get(name: string) {
    return this.cookies.get(name);
  }

  delete(name: string) {
    this.cookies.delete(name);
  }

  toHeader(): string {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v.value}`)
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
  return { status: res.status, rawText, json, headers: res.headers };
}

async function runVerification(): Promise<CheckResult[]> {
  const results: CheckResult[] = [];
  const jar = new SimpleCookieJar();

  let priyaUserId = "";
  let firstLeadId = "";

  // Check 1: Unauthenticated Block
  try {
    const res = await httpRequest("/api/leads", null);
    const passed = res.status === 401;
    results.push({
      name: "1. Unauthenticated Block",
      passed,
      details: `GET /api/leads without cookies returned HTTP ${res.status}`,
    });
  } catch (err) {
    results.push({
      name: "1. Unauthenticated Block",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 2: Login & Session Cookie
  try {
    const res = await httpRequest("/api/auth/login", jar, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "priya@vaultedu.in",
        password: "VaultEdu@2026",
      }),
    });
    const sessionCookie = jar.get("vaultedu_session");
    priyaUserId = String(
      (res.json?.user as { id?: string } | undefined)?.id ?? ""
    );
    const passed =
      res.status === 200 &&
      Boolean(sessionCookie?.value) &&
      Boolean(sessionCookie?.httpOnly) &&
      Boolean(priyaUserId);

    results.push({
      name: "2. Login & Session Cookie",
      passed,
      details: `HTTP ${res.status}, vaultedu_session present=${Boolean(sessionCookie)}, httpOnly=${Boolean(sessionCookie?.httpOnly)}`,
    });
  } catch (err) {
    results.push({
      name: "2. Login & Session Cookie",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 3: Unregistered Device Lockout
  try {
    jar.delete("vaultedu_device");
    const res = await httpRequest("/api/leads", jar);
    const passed =
      res.status === 403 && res.json?.code === "BLOCKED_DEVICE";
    results.push({
      name: "3. Unregistered Device Lockout",
      passed,
      details: `HTTP ${res.status}, code=${String(res.json?.code)}`,
    });
  } catch (err) {
    results.push({
      name: "3. Unregistered Device Lockout",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 4: Workstation Enrollment + Zero-PII DTO Proof
  try {
    const enrollRes = await httpRequest("/api/security/sandbox-enroll", jar, {
      method: "POST",
    });
    const deviceCookie = jar.get("vaultedu_device");

    const leadsRes = await httpRequest("/api/leads", jar);
    const leads =
      (leadsRes.json?.leads as Array<{
        id: string;
        assignedToId: string | null;
      }>) ?? [];
    firstLeadId = leads[0]?.id ?? "";

    const allOwnedByPriya =
      leads.length > 0 &&
      leads.every((l) => l.assignedToId === priyaUserId);
    const hasForbiddenStrings =
      leadsRes.rawText.includes("phoneEncrypted") ||
      leadsRes.rawText.includes("emailEncrypted") ||
      leadsRes.rawText.includes("phoneLookupHash");
    const hasUnmaskedMobile = /(?<!\d)[6-9]\d{9}(?!\d)/.test(
      leadsRes.rawText
    );

    const passed =
      enrollRes.status === 200 &&
      Boolean(deviceCookie?.value) &&
      leadsRes.status === 200 &&
      leads.length > 0 &&
      leads.length <= 25 &&
      allOwnedByPriya &&
      !hasForbiddenStrings &&
      !hasUnmaskedMobile;

    results.push({
      name: "4. Workstation Enrollment + Zero-PII DTO Proof",
      passed,
      details: `enroll=${enrollRes.status}, leads=${leads.length} (<=25), allPriya=${allOwnedByPriya}, forbiddenKeys=${hasForbiddenStrings}, raw10Digits=${hasUnmaskedMobile}`,
    });
  } catch (err) {
    results.push({
      name: "4. Workstation Enrollment + Zero-PII DTO Proof",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 5: Office Network IP Lockout
  try {
    const res = await httpRequest("/api/leads", jar, {
      headers: { "x-simulate-home-ip": "true" },
    });
    const passed = res.status === 403 && res.json?.code === "BLOCKED_IP";
    results.push({
      name: "5. Office Network IP Lockout",
      passed,
      details: `HTTP ${res.status}, code=${String(res.json?.code)}, detectedIp=${String(res.json?.detectedIp)}`,
    });
  } catch (err) {
    results.push({
      name: "5. Office Network IP Lockout",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 6: Bulk Export & Pagination Cap Block
  try {
    const exportRes = await httpRequest("/api/leads/export", jar);
    const capRes = await httpRequest("/api/leads?limit=50", jar);

    const passed =
      exportRes.status === 403 &&
      exportRes.json?.code === "BLOCKED_EXPORT" &&
      capRes.status === 403 &&
      capRes.json?.code === "BLOCKED_EXPORT";

    results.push({
      name: "6. Bulk Export & Pagination Cap Block",
      passed,
      details: `/export=${exportRes.status} (${String(exportRes.json?.code)}), ?limit=50=${capRes.status} (${String(capRes.json?.code)})`,
    });
  } catch (err) {
    results.push({
      name: "6. Bulk Export & Pagination Cap Block",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 7: Profile View Audit & Cryptographic Chain Integrity
  try {
    if (!firstLeadId) {
      throw new Error("No lead ID available from Check 4.");
    }
    const chainBefore = await verifyAuditChain();
    const detailRes = await httpRequest(`/api/leads/${firstLeadId}`, jar);
    const chainAfter = await verifyAuditChain();

    const viewAudit = await prisma.auditLog.findFirst({
      where: {
        action: AuditAction.VIEW_PROFILE,
        leadId: firstLeadId,
        actorId: priyaUserId,
      },
      orderBy: { sequenceNumber: "desc" },
    });

    const passed =
      detailRes.status === 200 &&
      detailRes.json?.auditLogged === true &&
      Boolean(viewAudit) &&
      chainAfter.valid === true &&
      chainAfter.totalRecords > chainBefore.totalRecords;

    results.push({
      name: "7. Profile View Audit & Cryptographic Chain Integrity",
      passed,
      details: `HTTP ${detailRes.status}, viewAudit=${Boolean(viewAudit)}, chainValid=${chainAfter.valid}, records=${chainBefore.totalRecords}->${chainAfter.totalRecords}`,
    });
  } catch (err) {
    results.push({
      name: "7. Profile View Audit & Cryptographic Chain Integrity",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  return results;
}

async function main() {
  const results = await runVerification();
  let allPassed = true;

  console.log("\n=== VaultEdu CRM Sprint 2 HTTP Verification ===");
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
  console.error("Sprint 2 verification failed:", err);
  await prisma.$disconnect();
  process.exit(1);
});
