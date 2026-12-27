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
  const jar = new SimpleCookieJar();

  const suffix = `${Date.now().toString().slice(-5)}${Math.floor(10 + Math.random() * 89)}`;
  const testPhone = `96${suffix}6`;
  const testEmail = `v3a.student.${suffix}@example.com`;
  const testPassword = "Student@2026";

  let widgetToken = "";
  let leadId = "";
  let meetingId = "";

  // Check 1: Manager Setup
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
      name: "1. Manager Setup (Login + Workstation Enroll)",
      passed,
      details: `login=${loginRes.status}, enroll=${enrollRes.status}`,
    });
    if (!passed) return results;
  } catch (err) {
    results.push({
      name: "1. Manager Setup (Login + Workstation Enroll)",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
    return results;
  }

  // Check 2: Student Real Account Registration + Warm Online Priority
  try {
    const startRes = await httpRequest("/api/public/widget/start", null, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "V3A Online Student",
        age: 22,
        phone: testPhone,
        email: testEmail,
        password: testPassword,
        programInterest: "B.Tech CSE",
        activityEvent: "Downloaded B.Tech CSE Fee Brochure",
        consentGranted: true,
      }),
    });

    widgetToken = String(startRes.json?.widgetToken ?? "");
    leadId = String(startRes.json?.leadId ?? "");

    const noRawPhone = !startRes.rawText.includes(testPhone);
    const noRawEmail = !startRes.rawText.includes(testEmail);
    const noSensitiveKeys =
      !startRes.rawText.includes('"studentPasswordHash"') &&
      !startRes.rawText.includes('"emailLookupHash"') &&
      !startRes.rawText.includes('"phoneEncrypted"') &&
      !startRes.rawText.includes('"emailEncrypted"');

    const leadsRes = await httpRequest("/api/leads?limit=20", jar);
    const leads =
      (leadsRes.json?.leads as Array<{
        id: string;
        isOnlineNow?: boolean;
        hasStudentAccount?: boolean;
      }>) ?? [];
    const firstLead = leads[0];
    const atIndexZero =
      firstLead?.id === leadId && firstLead?.isOnlineNow === true;

    const passed =
      startRes.status === 201 &&
      Boolean(widgetToken) &&
      startRes.json?.hasStudentAccount === true &&
      startRes.json?.allowLiveEmail === true &&
      startRes.json?.isOnlineNow === true &&
      noRawPhone &&
      noRawEmail &&
      noSensitiveKeys &&
      leadsRes.status === 200 &&
      atIndexZero;

    results.push({
      name: "2. Student Account Registration + Warm Online Priority",
      passed,
      details: `start=${startRes.status}, hasAccount=${String(startRes.json?.hasStudentAccount)}, allowLiveEmail=${String(startRes.json?.allowLiveEmail)}, isOnlineNow=${String(startRes.json?.isOnlineNow)}, noRawPII=${noRawPhone && noRawEmail && noSensitiveKeys}, leads[0]Match=${atIndexZero}, emailMode=${String(startRes.json?.emailDeliveryMode)}`,
    });
  } catch (err) {
    results.push({
      name: "2. Student Account Registration + Warm Online Priority",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 3: Authenticated Student Return Login
  try {
    const okLogin = await httpRequest("/api/public/widget/login", null, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        identifier: testEmail,
        password: testPassword,
      }),
    });

    const badLogin = await httpRequest("/api/public/widget/login", null, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        identifier: testEmail,
        password: "WrongPassword!99",
      }),
    });

    const freshToken = String(okLogin.json?.widgetToken ?? "");
    if (freshToken) {
      widgetToken = freshToken;
    }

    const noRawEmail = !okLogin.rawText.includes(testEmail);
    const noRawPhone = !okLogin.rawText.includes(testPhone);

    const passed =
      okLogin.status === 200 &&
      Boolean(freshToken) &&
      badLogin.status === 401 &&
      noRawEmail &&
      noRawPhone;

    results.push({
      name: "3. Authenticated Student Return Login",
      passed,
      details: `okLogin=${okLogin.status}, freshToken=${Boolean(freshToken)}, wrongPwd=${badLogin.status}, noRawPII=${noRawEmail && noRawPhone}`,
    });
  } catch (err) {
    results.push({
      name: "3. Authenticated Student Return Login",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 4: Portal Activity & Zero-Audit-Spam Ping
  try {
    const activityRes = await httpRequest("/api/public/widget/activity", null, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-widget-token": widgetToken,
      },
      body: JSON.stringify({
        activityEvent: "Checked Merit Scholarship",
      }),
    });

    const auditBefore = await prisma.auditLog.count();

    const p1 = await httpRequest("/api/public/widget/ping", null, {
      method: "POST",
      headers: { "x-widget-token": widgetToken },
    });
    const p2 = await httpRequest("/api/public/widget/ping", null, {
      method: "POST",
      headers: { "x-widget-token": widgetToken },
    });
    const l1 = await httpRequest("/api/leads?limit=10", jar);
    const l2 = await httpRequest("/api/leads?limit=10", jar);

    const auditAfter = await prisma.auditLog.count();
    const auditDelta = auditAfter - auditBefore;

    const passed =
      activityRes.status === 200 &&
      activityRes.json?.lastActivity === "Checked Merit Scholarship" &&
      p1.status === 200 &&
      p2.status === 200 &&
      l1.status === 200 &&
      l2.status === 200 &&
      auditDelta === 0;

    results.push({
      name: "4. Portal Activity & Zero-Audit-Spam Ping",
      passed,
      details: `activity=${activityRes.status}, pings=[${p1.status},${p2.status}], leads=[${l1.status},${l2.status}], auditDelta=${auditDelta}`,
    });
  } catch (err) {
    results.push({
      name: "4. Portal Activity & Zero-Audit-Spam Ping",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 5: Meeting Scheduler + Multi-Channel Reminders + Agenda
  try {
    const twoHoursLater = new Date(
      Date.now() + 2 * 60 * 60 * 1000
    ).toISOString();

    const createRes = await httpRequest("/api/meetings", jar, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        leadId,
        title: "B.Tech CSE Scholarship Counselling",
        channel: "VIDEO",
        scheduledAt: twoHoursLater,
        durationMins: 30,
        notes: "Discuss merit tier and hostel availability.",
      }),
    });

    const meeting = createRes.json?.meeting as
      | { id?: string; joinUrl?: string }
      | undefined;
    const notifications = createRes.json?.notifications as
      | {
          webChatSent?: boolean;
          emailDeliveryMode?: string;
          whatsappReceiptLogged?: boolean;
        }
      | undefined;
    meetingId = String(meeting?.id ?? "");

    const noRawEmail = !createRes.rawText.includes(testEmail);
    const noRawPhone = !createRes.rawText.includes(testPhone);

    const auditBeforeList = await prisma.auditLog.count();
    const listRes = await httpRequest("/api/meetings", jar);
    const auditAfterList = await prisma.auditLog.count();

    const meetings =
      (listRes.json?.meetings as Array<{ id: string }>) ?? [];
    const foundInAgenda = meetings.some((m) => m.id === meetingId);

    const msgsRes = await httpRequest("/api/public/widget/messages", null, {
      headers: { "x-widget-token": widgetToken },
    });
    const messages =
      (msgsRes.json?.messages as Array<{
        metadata?: { type?: string } | null;
      }>) ?? [];
    const upcomingMeetings =
      (msgsRes.json?.upcomingMeetings as Array<{ id: string }>) ?? [];
    const hasMeetingCard = messages.some(
      (m) => m.metadata?.type === "MEETING_SCHEDULED"
    );

    const remindRes = await httpRequest(
      `/api/meetings/${meetingId}/remind`,
      jar,
      { method: "POST" }
    );

    const passed =
      createRes.status === 201 &&
      Boolean(meeting?.joinUrl?.includes("meet.jit.si")) &&
      notifications?.webChatSent === true &&
      notifications?.whatsappReceiptLogged === true &&
      noRawEmail &&
      noRawPhone &&
      listRes.status === 200 &&
      foundInAgenda &&
      auditAfterList === auditBeforeList &&
      msgsRes.status === 200 &&
      hasMeetingCard &&
      upcomingMeetings.length >= 1 &&
      remindRes.status === 200 &&
      remindRes.json?.reminded === true;

    results.push({
      name: "5. Meeting Scheduler + Multi-Channel Reminders + Agenda",
      passed,
      details: `create=${createRes.status}, jitsi=${Boolean(meeting?.joinUrl?.includes("meet.jit.si"))}, emailMode=${String(notifications?.emailDeliveryMode)}, foundInAgenda=${foundInAgenda}, meetingsAuditDelta=${auditAfterList - auditBeforeList}, card=${hasMeetingCard}, upcoming=${upcomingMeetings.length}, remind=${remindRes.status}, noRawPII=${noRawEmail && noRawPhone}`,
    });
  } catch (err) {
    results.push({
      name: "5. Meeting Scheduler + Multi-Channel Reminders + Agenda",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 6: Offline Cleanup & Audit Chain Integrity
  try {
    const offlineRes = await httpRequest("/api/public/widget/ping", null, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-widget-token": widgetToken,
      },
      body: JSON.stringify({ offline: true }),
    });

    const leadsRes = await httpRequest("/api/leads?limit=25", jar);
    const leads =
      (leadsRes.json?.leads as Array<{ id: string; isOnlineNow?: boolean }>) ??
      [];
    const ourLead = leads.find((l) => l.id === leadId);
    const dbLead = await prisma.lead.findUnique({
      where: { id: leadId },
      select: { lastOnlineAt: true },
    });
    const markedOffline = ourLead
      ? ourLead.isOnlineNow === false
      : dbLead?.lastOnlineAt === null;

    const chain = await verifyAuditChain();

    const passed =
      offlineRes.status === 200 &&
      offlineRes.json?.isOnlineNow === false &&
      markedOffline &&
      chain.valid === true;

    results.push({
      name: "6. Offline Cleanup & Audit Chain Integrity",
      passed,
      details: `offlinePing=${offlineRes.status}, markedOffline=${markedOffline}, chainValid=${chain.valid}, totalAuditRecords=${chain.totalRecords}`,
    });
  } catch (err) {
    results.push({
      name: "6. Offline Cleanup & Audit Chain Integrity",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  return results;
}

async function main() {
  const results = await runVerification();
  let allPassed = true;

  console.log("\n=== VaultEdu CRM v3.0-A HTTP Verification ===");
  for (const r of results) {
    const status = r.passed ? "PASS" : "FAIL";
    if (!r.passed) allPassed = false;
    console.log(`[${status}] ${r.name} — ${r.details}`);
  }
  console.log("=============================================\n");

  await prisma.$disconnect();
  if (!allPassed) {
    process.exit(1);
  }
}

main().catch(async (err) => {
  console.error("v3.0-A verification failed:", err);
  await prisma.$disconnect();
  process.exit(1);
});
