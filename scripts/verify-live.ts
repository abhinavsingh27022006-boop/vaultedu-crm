/**
 * Live Deployment Smoke Test for VaultEdu CRM.
 *
 * Usage:
 *   npm run verify:live -- https://your-app.vercel.app
 *   VERIFY_BASE_URL=https://your-app.vercel.app npm run verify:live
 */

const FORBIDDEN_KEYS = [
  "phoneEncrypted",
  "emailEncrypted",
  "phoneLookupHash",
] as const;

const RAW_INDIAN_MOBILE_REGEX = /(?<!\d)[6-9]\d{9}(?!\d)/;

interface CheckResult {
  name: string;
  passed: boolean;
  detail: string;
}

class CookieJar {
  private cookies = new Map<string, string>();

  updateFromResponse(res: Response): string[] {
    const headers = res.headers as unknown as {
      getSetCookie?: () => string[];
    };
    const setCookies =
      typeof headers.getSetCookie === "function"
        ? headers.getSetCookie()
        : res.headers.get("set-cookie")
          ? [res.headers.get("set-cookie") as string]
          : [];

    for (const raw of setCookies) {
      const firstPart = raw.split(";")[0]?.trim();
      if (!firstPart) continue;
      const eqIdx = firstPart.indexOf("=");
      if (eqIdx === -1) continue;
      const name = firstPart.slice(0, eqIdx).trim();
      const value = firstPart.slice(eqIdx + 1).trim();
      if (value === "" || /max-age=0/i.test(raw)) {
        this.cookies.delete(name);
      } else {
        this.cookies.set(name, value);
      }
    }
    return setCookies;
  }

  toHeader(): string {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
  }

  has(name: string): boolean {
    return this.cookies.has(name);
  }
}

function findForbiddenKeys(obj: unknown, found = new Set<string>()): Set<string> {
  if (!obj || typeof obj !== "object") return found;
  if (Array.isArray(obj)) {
    for (const item of obj) {
      findForbiddenKeys(item, found);
    }
    return found;
  }
  for (const [key, val] of Object.entries(obj as Record<string, unknown>)) {
    if ((FORBIDDEN_KEYS as readonly string[]).includes(key)) {
      found.add(key);
    }
    findForbiddenKeys(val, found);
  }
  return found;
}

function resolveBaseUrl(): string | null {
  const raw = (process.argv[2] ?? process.env.VERIFY_BASE_URL ?? "").trim();
  if (!raw) return null;
  return raw.replace(/\/+$/, "");
}

async function run() {
  const baseUrl = resolveBaseUrl();
  if (!baseUrl) {
    console.error("Usage:");
    console.error("  npm run verify:live -- https://your-deployment.vercel.app");
    console.error("  or set VERIFY_BASE_URL=https://your-deployment.vercel.app");
    process.exit(1);
  }

  console.log(`Running VaultEdu CRM live smoke test against: ${baseUrl}\n`);

  const jar = new CookieJar();
  const results: CheckResult[] = [];
  let firstAdultLeadId: string | null = null;

  const record = (name: string, passed: boolean, detail: string) => {
    results.push({ name, passed, detail });
    const tag = passed ? "[PASS]" : "[FAIL]";
    console.log(`${tag} ${name} — ${detail}`);
  };

  // 1. GET /api/health
  try {
    const res = await fetch(`${baseUrl}/api/health`, {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    const body = (await res.json()) as Record<string, unknown>;
    const ok =
      res.status === 200 &&
      body.db === "connected" &&
      body.hasEncryptionKey === true &&
      body.hasJwtSecret === true &&
      body.hasGeminiKey === true;
    record(
      "1. GET /api/health",
      ok,
      `status=${res.status}, db=${String(body.db)}, hasEncryptionKey=${String(body.hasEncryptionKey)}, hasJwtSecret=${String(body.hasJwtSecret)}, hasGeminiKey=${String(body.hasGeminiKey)}`
    );
  } catch (err) {
    record(
      "1. GET /api/health",
      false,
      err instanceof Error ? err.message : "Network error"
    );
  }

  // 2. Public pages /login, /widget, /kiosk
  try {
    const pages = ["/login", "/widget", "/kiosk"];
    const statuses: string[] = [];
    let allOk = true;
    for (const path of pages) {
      const res = await fetch(`${baseUrl}${path}`, {
        method: "GET",
        redirect: "manual",
      });
      statuses.push(`${path}=${res.status}`);
      if (res.status !== 200) {
        allOk = false;
      }
    }
    record("2. Public pages (/login, /widget, /kiosk)", allOk, statuses.join(", "));
  } catch (err) {
    record(
      "2. Public pages (/login, /widget, /kiosk)",
      false,
      err instanceof Error ? err.message : "Network error"
    );
  }

  // 3. GET /api/leads unauthenticated -> 401
  try {
    const res = await fetch(`${baseUrl}/api/leads`, {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    record(
      "3. GET /api/leads (unauthenticated)",
      res.status === 401,
      `status=${res.status} (expected 401)`
    );
  } catch (err) {
    record(
      "3. GET /api/leads (unauthenticated)",
      false,
      err instanceof Error ? err.message : "Network error"
    );
  }

  // 4. POST /api/auth/login -> 200, sets HttpOnly vaultedu_session
  try {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "ananya@vaultedu.in",
        password: "VaultEdu@2026",
      }),
    });
    const setCookies = jar.updateFromResponse(res);
    const sessionHeader = setCookies.find((c) =>
      c.toLowerCase().startsWith("vaultedu_session=")
    );
    const isHttpOnly = Boolean(sessionHeader && /httponly/i.test(sessionHeader));
    const ok = res.status === 200 && jar.has("vaultedu_session") && isHttpOnly;
    record(
      "4. POST /api/auth/login",
      ok,
      `status=${res.status}, hasSessionCookie=${jar.has("vaultedu_session")}, httpOnly=${isHttpOnly}`
    );
  } catch (err) {
    record(
      "4. POST /api/auth/login",
      false,
      err instanceof Error ? err.message : "Network error"
    );
  }

  // 5. POST /api/security/sandbox-enroll -> 200, sets HttpOnly vaultedu_device
  try {
    const res = await fetch(`${baseUrl}/api/security/sandbox-enroll`, {
      method: "POST",
      headers: {
        Cookie: jar.toHeader(),
        Accept: "application/json",
      },
    });
    const setCookies = jar.updateFromResponse(res);
    const deviceHeader = setCookies.find((c) =>
      c.toLowerCase().startsWith("vaultedu_device=")
    );
    const isHttpOnly = Boolean(deviceHeader && /httponly/i.test(deviceHeader));
    const ok = res.status === 200 && jar.has("vaultedu_device") && isHttpOnly;
    record(
      "5. POST /api/security/sandbox-enroll",
      ok,
      `status=${res.status}, hasDeviceCookie=${jar.has("vaultedu_device")}, httpOnly=${isHttpOnly}`
    );
  } catch (err) {
    record(
      "5. POST /api/security/sandbox-enroll",
      false,
      err instanceof Error ? err.message : "Network error"
    );
  }

  // 6. GET /api/leads -> 200, zero forbidden keys, zero raw 10-digit Indian mobile numbers
  try {
    const res = await fetch(`${baseUrl}/api/leads`, {
      method: "GET",
      headers: {
        Cookie: jar.toHeader(),
        Accept: "application/json",
      },
    });
    const rawText = await res.text();
    const parsed = JSON.parse(rawText) as {
      leads?: Array<Record<string, unknown>>;
    };
    const leads = Array.isArray(parsed.leads) ? parsed.leads : [];
    const forbiddenFound = Array.from(findForbiddenKeys(parsed));
    const hasRawPhone = RAW_INDIAN_MOBILE_REGEX.test(rawText);

    const adultLead = leads.find(
      (l) =>
        l.isMinor !== true &&
        (l.consentStatus === undefined || l.consentStatus === "GRANTED") &&
        typeof l.id === "string"
    );
    firstAdultLeadId =
      typeof adultLead?.id === "string" ? adultLead.id : null;

    const ok =
      res.status === 200 &&
      leads.length > 0 &&
      forbiddenFound.length === 0 &&
      !hasRawPhone;
    record(
      "6. GET /api/leads (zero-trust PII check)",
      ok,
      `status=${res.status}, leadCount=${leads.length}, forbiddenKeys=[${forbiddenFound.join(",")}], rawIndianMobileFound=${hasRawPhone}`
    );
  } catch (err) {
    record(
      "6. GET /api/leads (zero-trust PII check)",
      false,
      err instanceof Error ? err.message : "Parse or network error"
    );
  }

  // 7. GET /api/leads/export -> 403 (BLOCKED_EXPORT)
  try {
    const res = await fetch(`${baseUrl}/api/leads/export`, {
      method: "GET",
      headers: {
        Cookie: jar.toHeader(),
        Accept: "application/json",
      },
    });
    const body = (await res.json()) as Record<string, unknown>;
    const ok = res.status === 403 && body.code === "BLOCKED_EXPORT";
    record(
      "7. GET /api/leads/export (blocked)",
      ok,
      `status=${res.status}, code=${String(body.code)}`
    );
  } catch (err) {
    record(
      "7. GET /api/leads/export (blocked)",
      false,
      err instanceof Error ? err.message : "Network error"
    );
  }

  // 8. POST /api/ai/assist on first adult lead
  if (!firstAdultLeadId) {
    record(
      "8. POST /api/ai/assist",
      false,
      "No eligible adult lead found in step 6."
    );
  } else {
    try {
      const res = await fetch(`${baseUrl}/api/ai/assist`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: jar.toHeader(),
          Accept: "application/json",
        },
        body: JSON.stringify({ leadId: firstAdultLeadId }),
      });
      const body = (await res.json()) as Record<string, unknown>;
      const brief = body.brief as Record<string, unknown> | undefined;
      const validBrief =
        Boolean(brief) &&
        typeof brief?.targetProgram === "string" &&
        typeof brief?.keyBlocker === "string" &&
        typeof brief?.recommendedNextStep === "string";
      const validDrafts =
        typeof body.draftEn === "string" &&
        body.draftEn.length > 0 &&
        typeof body.draftHinglish === "string" &&
        body.draftHinglish.length > 0;
      const validSources = [
        "gemini-live",
        "postgres-cache",
        "deterministic-fallback",
      ];
      const validSource =
        typeof body.source === "string" && validSources.includes(body.source);
      const ok = res.status === 200 && validBrief && validDrafts && validSource;
      record(
        "8. POST /api/ai/assist",
        ok,
        `status=${res.status}, leadId=${firstAdultLeadId}, source=${String(body.source)}, validBrief=${validBrief}, validDrafts=${validDrafts}`
      );
    } catch (err) {
      record(
        "8. POST /api/ai/assist",
        false,
        err instanceof Error ? err.message : "Network error"
      );
    }
  }

  // 9. GET /economics (Public Interactive Economics Route)
  try {
    const res = await fetch(`${baseUrl}/economics`, {
      method: "GET",
      redirect: "manual",
    });
    const html = await res.text();
    const hasExpectedText =
      html.includes("VaultEdu") ||
      html.includes("Economics") ||
      html.includes("Seat");
    const ok = res.status === 200 && hasExpectedText;
    record(
      "9. GET /economics (public route)",
      ok,
      `status=${res.status}, hasExpectedText=${hasExpectedText}`
    );
  } catch (err) {
    record(
      "9. GET /economics (public route)",
      false,
      err instanceof Error ? err.message : "Network error"
    );
  }

  // 10. GET /api/security/heartbeat (Active 8s Kill-Switch Over HTTPS)
  try {
    const okRes = await fetch(`${baseUrl}/api/security/heartbeat`, {
      method: "GET",
      headers: {
        Cookie: jar.toHeader(),
        Accept: "application/json",
      },
    });
    const okBody = (await okRes.json()) as Record<string, unknown>;

    const blockedRes = await fetch(`${baseUrl}/api/security/heartbeat`, {
      method: "GET",
      headers: {
        Cookie: jar.toHeader(),
        Accept: "application/json",
        "x-simulate-home-ip": "true",
      },
    });
    const blockedBody = (await blockedRes.json()) as Record<string, unknown>;

    const ok =
      okRes.status === 200 &&
      okBody.status === "active" &&
      blockedRes.status === 403 &&
      blockedBody.code === "BLOCKED_IP";
    record(
      "10. GET /api/security/heartbeat (8s kill-switch)",
      ok,
      `activeStatus=${okRes.status} (${String(okBody.status)}), homeIpStatus=${blockedRes.status} (${String(blockedBody.code)})`
    );
  } catch (err) {
    record(
      "10. GET /api/security/heartbeat (8s kill-switch)",
      false,
      err instanceof Error ? err.message : "Network error"
    );
  }

  const passedCount = results.filter((r) => r.passed).length;
  console.log(`\nSummary: ${passedCount}/${results.length} checks passed.`);
  process.exit(passedCount === results.length ? 0 : 1);
}

run().catch((err) => {
  console.error("Unexpected smoke test failure:", err);
  process.exit(1);
});
