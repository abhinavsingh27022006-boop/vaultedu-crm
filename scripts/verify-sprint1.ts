import "dotenv/config";
import { ChannelType, ConsentStatus } from "@prisma/client";
import { prisma } from "../src/lib/prisma";
import { decryptPII, encryptPII } from "../src/lib/crypto";
import { serializeLeadSafe } from "../src/lib/serializers";
import { scrubInlinePII } from "../src/lib/pii-scrubber";
import { verifyAuditChain } from "../src/lib/audit";

interface CheckResult {
  name: string;
  passed: boolean;
  details: string;
}

async function runChecks(): Promise<CheckResult[]> {
  const results: CheckResult[] = [];

  // Check 1: Database connectivity & row counts
  try {
    const [userCount, leadCount, interactionCount, channelGroups] =
      await Promise.all([
        prisma.user.count(),
        prisma.lead.count(),
        prisma.interaction.count(),
        prisma.interaction.groupBy({
          by: ["channel"],
        }),
      ]);

    const allChannels = Object.values(ChannelType);
    const presentChannels = new Set(channelGroups.map((g) => g.channel));
    const missingChannels = allChannels.filter((c) => !presentChannels.has(c));

    const passed =
      userCount === 5 &&
      leadCount === 36 &&
      interactionCount >= 140 &&
      missingChannels.length === 0;

    results.push({
      name: "1. Database connectivity & row counts",
      passed,
      details: `users=${userCount} (expected 5), leads=${leadCount} (expected 36), interactions=${interactionCount} (>=140), missingChannels=${missingChannels.length}`,
    });
  } catch (err) {
    results.push({
      name: "1. Database connectivity & row counts",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 2: Encryption round-trip test
  try {
    const samplePhone = "9876543210";
    const encrypted = encryptPII(samplePhone);
    const decrypted = decryptPII(encrypted);

    const activeLead = await prisma.lead.findFirst({
      where: { consentStatus: { not: ConsentStatus.ERASED } },
    });

    const leadDecrypted = activeLead ? decryptPII(activeLead.phoneEncrypted) : "";
    const containsPlaintext = activeLead
      ? activeLead.phoneEncrypted.includes(leadDecrypted)
      : true;

    const passed =
      decrypted === samplePhone &&
      Boolean(activeLead) &&
      leadDecrypted.length === 10 &&
      !containsPlaintext;

    results.push({
      name: "2. Encryption round-trip test",
      passed,
      details: passed
        ? "AES-256-GCM round-trip succeeded; stored ciphertext does not expose plaintext digits."
        : "Encryption round-trip or stored ciphertext check failed.",
    });
  } catch (err) {
    results.push({
      name: "2. Encryption round-trip test",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 3: DTO security check
  try {
    const leads = await prisma.lead.findMany({
      where: { consentStatus: { not: ConsentStatus.ERASED } },
      take: 10,
    });

    let hasForbiddenKey = false;
    let hasRaw10DigitNumber = false;

    for (const lead of leads) {
      const dto = serializeLeadSafe(lead);
      const keys = Object.keys(dto);
      if (
        keys.some(
          (k) => k.includes("Encrypted") || k.includes("Hash")
        )
      ) {
        hasForbiddenKey = true;
      }
      const serialized = JSON.stringify(dto);
      if (/(?<!\d)\d{10}(?!\d)/.test(serialized)) {
        hasRaw10DigitNumber = true;
      }
    }

    const passed = leads.length > 0 && !hasForbiddenKey && !hasRaw10DigitNumber;
    results.push({
      name: "3. DTO security check",
      passed,
      details: passed
        ? `Verified ${leads.length} SafeLeadDTO objects contain zero Encrypted/Hash keys and zero raw 10-digit numbers.`
        : `hasForbiddenKey=${hasForbiddenKey}, hasRaw10DigitNumber=${hasRaw10DigitNumber}`,
    });
  } catch (err) {
    results.push({
      name: "3. DTO security check",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 4: PII scrubber test
  try {
    const raw =
      "Call +91 9876543210 or 9123456789, email test.user@vaultedu.in, Aadhaar 2345 6789 0123 and 345678901234.";
    const res = scrubInlinePII(raw);

    const hasPhoneToken = res.redactedText.includes("[REDACTED-PHONE]");
    const hasEmailToken = res.redactedText.includes("[REDACTED-EMAIL]");
    const hasAadhaarToken = res.redactedText.includes("[REDACTED-AADHAAR]");
    const leakedDigits =
      res.redactedText.includes("9876543210") ||
      res.redactedText.includes("9123456789") ||
      res.redactedText.includes("2345") ||
      res.redactedText.includes("345678901234") ||
      res.redactedText.includes("test.user@vaultedu.in");

    const passed =
      hasPhoneToken &&
      hasEmailToken &&
      hasAadhaarToken &&
      !leakedDigits &&
      res.redactionCount === 5;

    results.push({
      name: "4. PII scrubber test",
      passed,
      details: `redactionCount=${res.redactionCount}, types=[${res.redactedTypes.join(", ")}]`,
    });
  } catch (err) {
    results.push({
      name: "4. PII scrubber test",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 5: DPDP data verification
  try {
    const minors = await prisma.lead.findMany({
      where: { age: { lt: 18 } },
    });
    const allMinorsFlagged =
      minors.length > 0 && minors.every((m) => m.isMinor === true);

    const erasedCount = await prisma.lead.count({
      where: { consentStatus: ConsentStatus.ERASED },
    });

    const redactedInteractionsCount = await prisma.interaction.count({
      where: { piiRedactedCount: { gt: 0 } },
    });

    const passed =
      allMinorsFlagged &&
      erasedCount >= 1 &&
      redactedInteractionsCount >= 3;

    results.push({
      name: "5. DPDP data verification",
      passed,
      details: `minors=${minors.length} (allFlagged=${allMinorsFlagged}), erasedLeads=${erasedCount}, redactedInteractions=${redactedInteractionsCount}`,
    });
  } catch (err) {
    results.push({
      name: "5. DPDP data verification",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  // Check 6: Audit Ledger cryptographic check
  try {
    const chain = await verifyAuditChain();
    const vikramAnomalies = await prisma.auditLog.count({
      where: {
        actorEmail: "vikram@vaultedu.in",
        anomalyFlag: true,
      },
    });

    const passed = chain.valid && vikramAnomalies >= 1;
    results.push({
      name: "6. Audit Ledger cryptographic check",
      passed,
      details: `chainValid=${chain.valid}, totalRecords=${chain.totalRecords}, vikramAnomalies=${vikramAnomalies}`,
    });
  } catch (err) {
    results.push({
      name: "6. Audit Ledger cryptographic check",
      passed: false,
      details: err instanceof Error ? err.message : String(err),
    });
  }

  return results;
}

async function main() {
  const results = await runChecks();
  let allPassed = true;

  console.log("\n=== VaultEdu CRM Sprint 1 Verification ===");
  for (const r of results) {
    const status = r.passed ? "PASS" : "FAIL";
    if (!r.passed) allPassed = false;
    console.log(`[${status}] ${r.name} — ${r.details}`);
  }
  console.log("==========================================\n");

  await prisma.$disconnect();
  if (!allPassed) {
    process.exit(1);
  }
}

main().catch(async (err) => {
  console.error("Verification script error:", err);
  await prisma.$disconnect();
  process.exit(1);
});
