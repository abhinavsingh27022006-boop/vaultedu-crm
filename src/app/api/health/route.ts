import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isLiveSmtpConfigured } from "@/lib/mailer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const hasDatabaseUrl = Boolean(process.env.DATABASE_URL);
  const hasEncryptionKey = Boolean(
    process.env.ENCRYPTION_KEY && process.env.ENCRYPTION_KEY.length === 64
  );
  const hasJwtSecret = Boolean(process.env.JWT_SECRET);
  const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY);
  const hasLiveSmtp = isLiveSmtpConfigured();
  const demoMode = process.env.DEMO_MODE !== "false";

  let db: "connected" | "disconnected" = "disconnected";
  let dbError: string | undefined;

  if (hasDatabaseUrl) {
    try {
      await prisma.$queryRaw`SELECT 1`;
      db = "connected";
    } catch {
      db = "disconnected";
      dbError = "Database connectivity check failed.";
    }
  } else {
    dbError = "DATABASE_URL is not configured.";
  }

  const requiredKeysOk = hasDatabaseUrl && hasEncryptionKey && hasJwtSecret;
  const healthy = db === "connected" && requiredKeysOk;

  const payload: Record<string, unknown> = {
    status: healthy ? "ok" : "degraded",
    db,
    checks: {
      hasDatabaseUrl,
      hasEncryptionKey,
      hasJwtSecret,
      hasGeminiKey,
      hasLiveSmtp,
      demoMode,
    },
    hasDatabaseUrl,
    hasEncryptionKey,
    hasJwtSecret,
    hasGeminiKey,
    hasLiveSmtp,
    demoMode,
    timestamp: new Date().toISOString(),
  };

  if (!healthy) {
    const issues: string[] = [];
    if (db !== "connected") {
      issues.push(dbError ?? "Database unreachable.");
    }
    if (!hasEncryptionKey) {
      issues.push("ENCRYPTION_KEY missing or not 64 hex characters.");
    }
    if (!hasJwtSecret) {
      issues.push("JWT_SECRET is not configured.");
    }
    payload.error = issues.join(" ");
  }

  return NextResponse.json(payload, { status: healthy ? 200 : 503 });
}
