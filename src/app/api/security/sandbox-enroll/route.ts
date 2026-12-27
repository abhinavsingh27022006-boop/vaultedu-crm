import { NextResponse } from "next/server";
import { AuditAction, DeviceStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sha256 } from "@/lib/crypto";
import { writeAuditLog } from "@/lib/audit";
import { extractClientIp } from "@/lib/ip";
import {
  buildCookieOptions,
  DEVICE_COOKIE,
  generateRawDeviceToken,
  SIM_HOME_IP_COOKIE,
} from "@/lib/auth";
import {
  authenticateSession,
  invalidateIpAllowlistCache,
} from "@/lib/perimeter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const THIRTY_DAYS_SECONDS = 60 * 60 * 24 * 30;

function deriveShortBrowserLabel(userAgent: string | null): string {
  if (!userAgent) {
    return "Verified Client";
  }
  const browser = userAgent.includes("Edg/")
    ? "Edge"
    : userAgent.includes("Chrome/")
      ? "Chrome"
      : userAgent.includes("Firefox/")
        ? "Firefox"
        : userAgent.includes("Safari/")
          ? "Safari"
          : "HTTP Client";

  const os = userAgent.includes("Windows")
    ? "Win11"
    : userAgent.includes("Mac OS X")
      ? "macOS"
      : userAgent.includes("Linux")
        ? "Linux"
        : "Runtime";

  return `${browser}/${os}`;
}

export async function POST(req: Request) {
  if (process.env.DEMO_MODE === "false") {
    return NextResponse.json(
      {
        code: "DEMO_MODE_DISABLED",
        message: "Sandbox workstation enrollment is disabled in production mode.",
      },
      { status: 403 }
    );
  }

  const user = await authenticateSession(req);
  if (!user) {
    return NextResponse.json(
      { code: "UNAUTHENTICATED", message: "Authentication required." },
      { status: 401 }
    );
  }

  const ip = extractClientIp(req);
  await prisma.officeIpAllowlist.upsert({
    where: { ipOrCidr: ip },
    update: {
      isActive: true,
      label: `Judge Office Network (${ip})`,
    },
    create: {
      ipOrCidr: ip,
      label: `Judge Office Network (${ip})`,
      isActive: true,
      createdBy: user.id,
    },
  });
  invalidateIpAllowlistCache();

  const rawDeviceToken = generateRawDeviceToken();
  const tokenHash = sha256(rawDeviceToken);
  const fingerprintHash = sha256(`sandbox-${user.id}-${rawDeviceToken}`);
  const shortBrowserLabel = deriveShortBrowserLabel(req.headers.get("user-agent"));
  const deviceName = `Office-Workstation (${shortBrowserLabel})`;

  const device = await prisma.registeredDevice.create({
    data: {
      userId: user.id,
      deviceName,
      fingerprintHash,
      tokenHash,
      status: DeviceStatus.APPROVED,
      lastIp: ip,
      approvedBy: user.id,
    },
  });

  await writeAuditLog({
    action: AuditAction.APPROVE_DEVICE,
    actorId: user.id,
    actorEmail: user.email,
    ipAddress: ip,
    deviceId: device.id,
    details: `Sandbox workstation enrolled: ${deviceName}`,
  });

  const res = NextResponse.json({
    enrolled: true,
    ip,
    deviceId: device.id,
    deviceName: device.deviceName,
  });

  res.cookies.set(
    DEVICE_COOKIE,
    rawDeviceToken,
    buildCookieOptions(THIRTY_DAYS_SECONDS)
  );
  res.cookies.set(SIM_HOME_IP_COOKIE, "", buildCookieOptions(0));
  return res;
}
