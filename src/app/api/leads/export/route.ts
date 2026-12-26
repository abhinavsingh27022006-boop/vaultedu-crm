import { NextResponse } from "next/server";
import { AuditAction } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sha256 } from "@/lib/crypto";
import { writeAuditLog } from "@/lib/audit";
import { DEVICE_COOKIE, parseCookies } from "@/lib/auth";
import { authenticateSession, resolveEffectiveIp } from "@/lib/perimeter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handleBlockedExport(req: Request) {
  const user = await authenticateSession(req);
  if (!user) {
    return NextResponse.json(
      { code: "UNAUTHENTICATED", message: "Authentication required." },
      { status: 401 }
    );
  }

  const cookies = parseCookies(req);
  const { effectiveIp } = resolveEffectiveIp(req, cookies);
  const rawDeviceToken = cookies[DEVICE_COOKIE];
  const device = rawDeviceToken
    ? await prisma.registeredDevice.findUnique({
        where: { tokenHash: sha256(rawDeviceToken) },
        select: { id: true },
      })
    : null;

  await writeAuditLog({
    action: AuditAction.BLOCKED_EXPORT,
    actorId: user.id,
    actorEmail: user.email,
    ipAddress: effectiveIp,
    deviceId: device?.id ?? null,
    details: `Attempted bulk lead export via ${req.method} /api/leads/export`,
  });

  return NextResponse.json(
    {
      code: "BLOCKED_EXPORT",
      message:
        "Bulk lead export is permanently disabled across all roles (DPDP Act 2027 compliance).",
    },
    { status: 403 }
  );
}

export async function GET(req: Request) {
  return handleBlockedExport(req);
}

export async function POST(req: Request) {
  return handleBlockedExport(req);
}
