import "dotenv/config";
import { ChannelType, ConsentStatus } from "@prisma/client";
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
  const jar = new SimpleCookieJar();

  // Check 1: Setup (Login as Manager & Enroll Workstation)
  try {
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

    const passed =
      loginRes.status === 200 &&
      enrollRes.status === 200 &&
      enrollRes.json?.enrolled === true;

    results.push({
      name: "1. Setup (Manager Login + Workstation Enroll)",
      passed,
      details: `login=${loginRes.status}, enroll=${enrollRes.status}`,
    });
  } catch (err) {
    results.push({
      name: "1. Setup (Manager Login + Workstation Enroll)",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 2: DPDP Minor Gateway Lock & Guardian Unlock
  try {
    const minorLead = await prisma.lead.findFirst({
      where: {
        isMinor: true,
        guardianConsentVerified: false,
        consentStatus: ConsentStatus.GRANTED,
      },
    });
    if (!minorLead) {
      throw new Error("No unverified minor lead found in DB.");
    }

    const blockedRes = await httpRequest("/api/gateway/send", jar, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        leadId: minorLead.id,
        channel: ChannelType.WHATSAPP,
        body: "Hello, sharing admission brochure.",
      }),
    });

    const patchRes = await httpRequest(`/api/leads/${minorLead.id}`, jar, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        guardianConsentVerified: true,
        guardianName: "Rajesh Guardian",
      }),
    });

    const retryRes = await httpRequest("/api/gateway/send", jar, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        leadId: minorLead.id,
        channel: ChannelType.WHATSAPP,
        body: "Guardian consent verified — sharing admission brochure.",
      }),
    });

    const passed =
      blockedRes.status === 403 &&
      blockedRes.json?.code === "MINOR_GUARDIAN_CONSENT_REQUIRED" &&
      patchRes.status === 200 &&
      retryRes.status === 201;

    results.push({
      name: "2. DPDP Minor Gateway Lock & Guardian Unlock",
      passed,
      details: `blocked=${blockedRes.status} (${String(blockedRes.json?.code)}), patch=${patchRes.status}, retry=${retryRes.status}`,
    });
  } catch (err) {
    results.push({
      name: "2. DPDP Minor Gateway Lock & Guardian Unlock",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 3: All 7 Channels Through Single Gateway + Zero PII
  let adultLeadId = "";
  try {
    const adultLead = await prisma.lead.findFirst({
      where: {
        isMinor: false,
        consentStatus: ConsentStatus.GRANTED,
        emailEncrypted: { not: null },
      },
    });
    if (!adultLead) {
      throw new Error("No eligible adult lead found in DB.");
    }
    adultLeadId = adultLead.id;

    const channels = Object.values(ChannelType);
    let all201 = true;
    let allHaveReceipt = true;
    let anyRawPhone = false;
    let videoHasJitsi = false;

    for (const channel of channels) {
      const res = await httpRequest("/api/gateway/send", jar, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId: adultLead.id,
          channel,
          body: `Sprint 3A gateway test dispatch via ${channel}`,
        }),
      });

      if (res.status !== 201) {
        all201 = false;
      }
      const receipt = res.json?.gatewayReceipt as
        | { gatewayMessageId?: string }
        | undefined;
      if (!receipt?.gatewayMessageId) {
        allHaveReceipt = false;
      }
      if (/(?<!\d)[6-9]\d{9}(?!\d)/.test(res.rawText)) {
        anyRawPhone = true;
      }
      if (channel === ChannelType.VIDEO) {
        const meta = (
          res.json?.interaction as
            | { metadata?: { joinUrl?: string } }
            | undefined
        )?.metadata;
        if (meta?.joinUrl?.includes("meet.jit.si")) {
          videoHasJitsi = true;
        }
      }
    }

    const passed = all201 && allHaveReceipt && !anyRawPhone && videoHasJitsi;
    results.push({
      name: "3. All 7 Channels Through Single Gateway + Zero PII",
      passed,
      details: `channels=${channels.length}, all201=${all201}, receipts=${allHaveReceipt}, videoJitsi=${videoHasJitsi}, rawPhoneLeak=${anyRawPhone}`,
    });
  } catch (err) {
    results.push({
      name: "3. All 7 Channels Through Single Gateway + Zero PII",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 4: Live Inbound PII Scrubbing
  try {
    if (!adultLeadId) {
      throw new Error("No adultLeadId from Check 3.");
    }
    const res = await httpRequest("/api/gateway/simulate-inbound", jar, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        leadId: adultLeadId,
        channel: ChannelType.WHATSAPP,
        body: "Call my father at 9876543210 or mail test.parent@gmail.com",
      }),
    });

    const interaction = res.json?.interaction as
      | { bodyRedacted?: string; piiRedactedCount?: number }
      | undefined;
    const bodyRedacted = interaction?.bodyRedacted ?? "";
    const count = Number(res.json?.piiRedactedCount ?? 0);

    const passed =
      res.status === 201 &&
      count >= 2 &&
      bodyRedacted.includes("[REDACTED-PHONE]") &&
      bodyRedacted.includes("[REDACTED-EMAIL]") &&
      !bodyRedacted.includes("9876543210") &&
      !bodyRedacted.includes("test.parent@gmail.com");

    results.push({
      name: "4. Live Inbound PII Scrubbing",
      passed,
      details: `HTTP ${res.status}, piiRedactedCount=${count}, redacted="${bodyRedacted}"`,
    });
  } catch (err) {
    results.push({
      name: "4. Live Inbound PII Scrubbing",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 5: Public Walk-In Kiosk + Cross-Channel Deduplication
  try {
    const uniqueSuffix = `${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 89)}`;
    const uniquePhone = `98${uniqueSuffix}`;

    const first = await httpRequest("/api/public/kiosk/checkin", null, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Kiosk Test Aspirant",
        age: 22,
        phone: uniquePhone,
        email: "kiosk.aspirant@gmail.com",
        programInterest: "MBA Marketing",
        consentGranted: true,
        kioskDesk: "Lobby-Kiosk-01",
      }),
    });

    const second = await httpRequest("/api/public/kiosk/checkin", null, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Kiosk Test Aspirant",
        age: 22,
        phone: uniquePhone,
        programInterest: "MBA Marketing",
        consentGranted: true,
        kioskDesk: "Lobby-Kiosk-02",
        notes: "Second walk-in visit for scholarship desk.",
      }),
    });

    const noRawPhone =
      !first.rawText.includes(uniquePhone) &&
      !second.rawText.includes(uniquePhone);

    const passed =
      first.status === 201 &&
      first.json?.isExistingLead === false &&
      Boolean(first.json?.assignedCounsellorName) &&
      second.status === 200 &&
      second.json?.isExistingLead === true &&
      first.json?.leadId === second.json?.leadId &&
      noRawPhone;

    results.push({
      name: "5. Public Walk-In Kiosk + Cross-Channel Deduplication",
      passed,
      details: `first=${first.status} (existing=${String(first.json?.isExistingLead)}, counsellor=${String(first.json?.assignedCounsellorName)}), second=${second.status} (existing=${String(second.json?.isExistingLead)}), sameLead=${first.json?.leadId === second.json?.leadId}, noRawPhone=${noRawPhone}`,
    });
  } catch (err) {
    results.push({
      name: "5. Public Walk-In Kiosk + Cross-Channel Deduplication",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 6: Public Website Chat Widget Bidirectional Sync
  try {
    const widgetPhone = `97${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 89)}`;
    const startRes = await httpRequest("/api/public/widget/start", null, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Widget Student Demo",
        age: 23,
        phone: widgetPhone,
        programInterest: "MBA Finance",
        initialMessage: "Hi, reach me on 9988776655 for MBA fees",
        consentGranted: true,
      }),
    });

    const widgetToken = String(startRes.json?.widgetToken ?? "");
    const widgetLeadId = String(startRes.json?.leadId ?? "");
    const startMessages =
      (startRes.json?.messages as Array<{ bodyRedacted: string }>) ?? [];
    const initialRedacted = startMessages[0]?.bodyRedacted ?? "";

    // Send an internal CALL interaction (must NOT leak to widget!) + a WEB_CHAT counsellor reply (must appear in widget!)
    const callRes = await httpRequest("/api/gateway/send", jar, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        leadId: widgetLeadId,
        channel: ChannelType.CALL,
        body: "Internal call note: student interested in hostel.",
      }),
    });

    const replyBody = "Welcome to VaultEdu! MBA Finance scholarship guide sent.";
    const replyRes = await httpRequest("/api/gateway/send", jar, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        leadId: widgetLeadId,
        channel: ChannelType.WEB_CHAT,
        body: replyBody,
      }),
    });

    const pollRes = await httpRequest("/api/public/widget/messages", null, {
      headers: { "x-widget-token": widgetToken },
    });

    const polledMessages =
      (pollRes.json?.messages as Array<{
        channel: string;
        bodyRedacted: string;
      }>) ?? [];

    const hasCounsellorReply = polledMessages.some(
      (m) => m.bodyRedacted === replyBody
    );
    const onlyWebChat = polledMessages.every(
      (m) => m.channel === ChannelType.WEB_CHAT
    );
    const noInternalCallLeak = !pollRes.rawText.includes("Internal call note");

    const passed =
      startRes.status === 201 &&
      Boolean(widgetToken) &&
      initialRedacted.includes("[REDACTED-PHONE]") &&
      !initialRedacted.includes("9988776655") &&
      callRes.status === 201 &&
      replyRes.status === 201 &&
      pollRes.status === 200 &&
      hasCounsellorReply &&
      onlyWebChat &&
      noInternalCallLeak;

    results.push({
      name: "6. Public Website Chat Widget Bidirectional Sync",
      passed,
      details: `start=${startRes.status}, redactedInit="${initialRedacted}", replyVisible=${hasCounsellorReply}, onlyWebChat=${onlyWebChat}, noInternalLeak=${noInternalCallLeak}`,
    });
  } catch (err) {
    results.push({
      name: "6. Public Website Chat Widget Bidirectional Sync",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 7: Audit Chain Integrity & Non-Spam Polling
  try {
    if (!adultLeadId) {
      throw new Error("No adultLeadId from Check 3.");
    }
    const chainBefore = await verifyAuditChain();

    let all200 = true;
    for (let i = 0; i < 5; i += 1) {
      const poll = await httpRequest(
        `/api/leads/${adultLeadId}/interactions`,
        jar
      );
      if (poll.status !== 200) {
        all200 = false;
      }
    }

    const chainAfter = await verifyAuditChain();
    const passed =
      all200 &&
      chainAfter.valid === true &&
      chainAfter.totalRecords === chainBefore.totalRecords;

    results.push({
      name: "7. Audit Chain Integrity & Non-Spam Polling",
      passed,
      details: `polls200=${all200}, records=${chainBefore.totalRecords}->${chainAfter.totalRecords}, chainValid=${chainAfter.valid}`,
    });
  } catch (err) {
    results.push({
      name: "7. Audit Chain Integrity & Non-Spam Polling",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  return results;
}

async function main() {
  const results = await runVerification();
  let allPassed = true;

  console.log("\n=== VaultEdu CRM Sprint 3A HTTP Verification ===");
  for (const r of results) {
    const status = r.passed ? "PASS" : "FAIL";
    if (!r.passed) allPassed = false;
    console.log(`[${status}] ${r.name} — ${r.details}`);
  }
  console.log("================================================\n");

  await prisma.$disconnect();
  if (!allPassed) {
    process.exit(1);
  }
}

main().catch(async (err) => {
  console.error("Sprint 3A verification failed:", err);
  await prisma.$disconnect();
  process.exit(1);
});
