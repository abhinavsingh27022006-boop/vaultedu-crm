import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import { verifyAuditChain } from "../src/lib/audit";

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
  const priyaJar = new SimpleCookieJar();
  const managerJar = new SimpleCookieJar();
  const nehaJar = new SimpleCookieJar();

  const suffix = `${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 89)}`;
  const nehaEmail = `neha.onboarding.${suffix}@vaultedu.in`;
  const nehaPassword = "VaultEdu@2026";
  let nehaId = "";
  let ananyaId = "";

  // Check 1: RBAC Guard (Counsellor cannot provision staff)
  try {
    const loginRes = await httpRequest("/api/auth/login", priyaJar, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "priya@vaultedu.in",
        password: "VaultEdu@2026",
      }),
    });
    const enrollRes = await httpRequest(
      "/api/security/sandbox-enroll",
      priyaJar,
      { method: "POST" }
    );
    const provisionRes = await httpRequest("/api/governance/users", priyaJar, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Unauthorized Provision",
        email: `unauth.${suffix}@vaultedu.in`,
        role: "COUNSELLOR",
        specialties: ["B.Tech CSE"],
        tempPassword: nehaPassword,
      }),
    });

    const passed =
      loginRes.status === 200 &&
      enrollRes.status === 200 &&
      provisionRes.status === 403 &&
      provisionRes.json?.code === "FORBIDDEN_ROLE";

    results.push({
      name: "1. RBAC Guard (Counsellor blocked from provisioning staff)",
      passed,
      details: `login=${loginRes.status}, enroll=${enrollRes.status}, provision=${provisionRes.status}, code=${String(provisionRes.json?.code)}`,
    });
  } catch (err) {
    results.push({
      name: "1. RBAC Guard (Counsellor blocked from provisioning staff)",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 2: Key 1 Provisioning (Manager creates Neha Onboarding)
  try {
    const loginRes = await httpRequest("/api/auth/login", managerJar, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "ananya@vaultedu.in",
        password: "VaultEdu@2026",
      }),
    });
    const managerUser = loginRes.json?.user as { id?: string } | undefined;
    ananyaId = String(managerUser?.id ?? "");

    const enrollRes = await httpRequest(
      "/api/security/sandbox-enroll",
      managerJar,
      { method: "POST" }
    );

    const createRes = await httpRequest("/api/governance/users", managerJar, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Neha Onboarding",
        email: nehaEmail,
        role: "COUNSELLOR",
        specialties: ["B.Tech CSE"],
        tempPassword: nehaPassword,
      }),
    });

    const dupRes = await httpRequest("/api/governance/users", managerJar, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Neha Duplicate",
        email: nehaEmail,
        role: "COUNSELLOR",
        specialties: ["B.Tech CSE"],
        tempPassword: nehaPassword,
      }),
    });

    const overviewRes = await httpRequest(
      "/api/governance/overview",
      managerJar
    );

    const createdUser = createRes.json?.user as
      | { id?: string; isActive?: boolean; passwordHash?: unknown }
      | undefined;
    nehaId = String(createdUser?.id ?? "");

    const noPasswordLeakCreate =
      !createRes.rawText.includes('"passwordHash"') &&
      createdUser?.passwordHash === undefined;
    const noPasswordLeakOverview =
      !overviewRes.rawText.includes('"passwordHash"');
    const roster =
      (overviewRes.json?.staffRoster as Array<{ id: string }> | undefined) ??
      [];
    const nehaInRoster = roster.some((row) => row.id === nehaId);

    const passed =
      loginRes.status === 200 &&
      enrollRes.status === 200 &&
      createRes.status === 201 &&
      Boolean(nehaId) &&
      createdUser?.isActive === true &&
      noPasswordLeakCreate &&
      dupRes.status === 409 &&
      overviewRes.status === 200 &&
      noPasswordLeakOverview &&
      nehaInRoster;

    results.push({
      name: "2. Key 1 Provisioning (Manager creates Neha Onboarding)",
      passed,
      details: `create=${createRes.status}, dup=${dupRes.status}, isActive=${String(createdUser?.isActive)}, noPasswordHash=${noPasswordLeakCreate && noPasswordLeakOverview}, inRoster=${nehaInRoster}`,
    });
    if (!nehaId) return results;
  } catch (err) {
    results.push({
      name: "2. Key 1 Provisioning (Manager creates Neha Onboarding)",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
    return results;
  }

  // Check 3: Key 2 Two-Key Enforcement (No workstation auto-approved)
  try {
    const nehaLogin = await httpRequest("/api/auth/login", nehaJar, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: nehaEmail,
        password: nehaPassword,
      }),
    });

    const leadsAttempt = await httpRequest("/api/leads", nehaJar);

    const passed =
      nehaLogin.status === 200 &&
      leadsAttempt.status === 403 &&
      leadsAttempt.json?.code === "BLOCKED_DEVICE";

    results.push({
      name: "3. Key 2 Two-Key Enforcement (Unapproved workstation blocked)",
      passed,
      details: `nehaLogin=${nehaLogin.status}, leads=${leadsAttempt.status}, code=${String(leadsAttempt.json?.code)}`,
    });
  } catch (err) {
    results.push({
      name: "3. Key 2 Two-Key Enforcement (Unapproved workstation blocked)",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 4: Instant Offboarding & Kill-Switch
  try {
    const suspendRes = await httpRequest(
      `/api/governance/users/${nehaId}`,
      managerJar,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isActive: false,
          revokeAllDevices: true,
          reassignOpenLeads: true,
        }),
      }
    );

    const suspendedUser = suspendRes.json?.user as
      | { isActive?: boolean; passwordHash?: unknown }
      | undefined;

    const retryLogin = await httpRequest(
      "/api/auth/login",
      new SimpleCookieJar(),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: nehaEmail,
          password: nehaPassword,
        }),
      }
    );

    const oldHeartbeat = await httpRequest("/api/security/heartbeat", nehaJar);

    const noPasswordLeak =
      !suspendRes.rawText.includes('"passwordHash"') &&
      suspendedUser?.passwordHash === undefined;

    const passed =
      suspendRes.status === 200 &&
      suspendedUser?.isActive === false &&
      noPasswordLeak &&
      retryLogin.status === 403 &&
      retryLogin.json?.code === "ACCOUNT_SUSPENDED" &&
      oldHeartbeat.status === 403 &&
      oldHeartbeat.json?.code === "ACCOUNT_SUSPENDED";

    results.push({
      name: "4. Instant Offboarding & 8s Kill-Switch",
      passed,
      details: `suspend=${suspendRes.status}, isActive=${String(suspendedUser?.isActive)}, retryLogin=${retryLogin.status}/${String(retryLogin.json?.code)}, heartbeat=${oldHeartbeat.status}/${String(oldHeartbeat.json?.code)}`,
    });
  } catch (err) {
    results.push({
      name: "4. Instant Offboarding & 8s Kill-Switch",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 5: Self-Lockout Guard & Audit Chain Integrity
  try {
    const selfSuspendRes = await httpRequest(
      `/api/governance/users/${ananyaId}`,
      managerJar,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: false }),
      }
    );

    const chain = await verifyAuditChain();

    const passed =
      selfSuspendRes.status === 400 &&
      selfSuspendRes.json?.code === "CANNOT_SUSPEND_SELF" &&
      chain.valid === true;

    results.push({
      name: "5. Self-Lockout Guard & SHA-256 Audit Chain",
      passed,
      details: `selfSuspend=${selfSuspendRes.status}/${String(selfSuspendRes.json?.code)}, chainValid=${chain.valid}, totalAuditRecords=${chain.totalRecords}`,
    });
  } catch (err) {
    results.push({
      name: "5. Self-Lockout Guard & SHA-256 Audit Chain",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  return results;
}

async function main() {
  const results = await runVerification();
  let allPassed = true;

  console.log("\n=== VaultEdu CRM v3.0-C Verification ===");
  for (const r of results) {
    const status = r.passed ? "PASS" : "FAIL";
    if (!r.passed) allPassed = false;
    console.log(`[${status}] ${r.name} — ${r.details}`);
  }
  console.log("========================================\n");

  await prisma.$disconnect();
  if (!allPassed) {
    process.exit(1);
  }
}

main().catch(async (err) => {
  console.error("v3.0-C verification failed:", err);
  await prisma.$disconnect();
  process.exit(1);
});
