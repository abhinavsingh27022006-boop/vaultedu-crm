import { NextResponse } from "next/server";
import {
  AuditAction,
  DeviceStatus,
  InstitutionMode,
  type OrgSetting,
  type RegisteredDevice,
  type User,
  UserRole,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sha256 } from "@/lib/crypto";
import { writeAuditLog } from "@/lib/audit";
import { extractClientIp, isIpAllowed } from "@/lib/ip";
import {
  DEVICE_COOKIE,
  parseCookies,
  SESSION_COOKIE,
  SIM_HOME_IP_COOKIE,
  verifySessionToken,
} from "@/lib/auth";

export const SIMULATED_HOME_IP = "49.36.122.18";
const PERIMETER_CONFIG_TTL_MS = 15_000;

let orgSettingCache: { value: OrgSetting; expiresAt: number } | null = null;
let ipAllowlistCache: {
  value: Awaited<ReturnType<typeof prisma.officeIpAllowlist.findMany>>;
  expiresAt: number;
} | null = null;

/**
 * Clears the cached `officeIpAllowlist` rows immediately after allowlist mutations.
 */
export function invalidateIpAllowlistCache(): void {
  ipAllowlistCache = null;
}

/**
 * Clears the cached `orgSetting` record immediately after governance setting mutations.
 */
export function invalidateOrgSettingCache(): void {
  orgSettingCache = null;
}

export type PerimeterFailure =
  | {
      ok: false;
      status: 401;
      code: "UNAUTHENTICATED";
      message: string;
    }
  | {
      ok: false;
      status: 403;
      code: "BLOCKED_IP";
      detectedIp: string;
      isSimulatedHomeIp: boolean;
      message: string;
    }
  | {
      ok: false;
      status: 403;
      code: "BLOCKED_DEVICE";
      deviceStatus: DeviceStatus | "UNREGISTERED";
      detectedIp: string;
      isSimulatedHomeIp: boolean;
      message: string;
    }
  | {
      ok: false;
      status: 403;
      code: "ACCOUNT_SUSPENDED";
      message: string;
    }
  | {
      ok: false;
      status: 403;
      code: "FORBIDDEN_ROLE";
      message: string;
    };

export interface PerimeterSuccess {
  ok: true;
  user: User;
  device: RegisteredDevice | null;
  clientIp: string;
  isSimulatedHomeIp: boolean;
  orgSetting: OrgSetting;
}

export type PerimeterResult = PerimeterSuccess | PerimeterFailure;

async function getOrgSettingOrDefault(): Promise<OrgSetting> {
  const now = Date.now();
  if (orgSettingCache && orgSettingCache.expiresAt > now) {
    return orgSettingCache.value;
  }

  const existing = await prisma.orgSetting.findUnique({
    where: { id: "default" },
  });
  const value: OrgSetting = existing ?? {
    id: "default",
    institutionName: "VaultEdu Admissions Hub",
    institutionMode: InstitutionMode.EDTECH_200,
    enforceIpLock: true,
    enforceDeviceLock: true,
    slaMinutes: 15,
    anomalyViewThreshold: 15,
    anomalyWindowMinutes: 5,
    updatedAt: new Date(),
  };

  orgSettingCache = {
    value,
    expiresAt: now + PERIMETER_CONFIG_TTL_MS,
  };
  return value;
}

async function getActiveIpAllowlist() {
  const now = Date.now();
  if (ipAllowlistCache && ipAllowlistCache.expiresAt > now) {
    return ipAllowlistCache.value;
  }

  const value = await prisma.officeIpAllowlist.findMany({
    where: { isActive: true },
  });
  ipAllowlistCache = {
    value,
    expiresAt: now + PERIMETER_CONFIG_TTL_MS,
  };
  return value;
}

export function resolveEffectiveIp(req: Request, cookies: Record<string, string>) {
  const realIp = extractClientIp(req);
  const isSimulatedHomeIp =
    req.headers.get("x-simulate-home-ip") === "true" ||
    cookies[SIM_HOME_IP_COOKIE] === "true";

  return {
    realIp,
    effectiveIp: isSimulatedHomeIp ? SIMULATED_HOME_IP : realIp,
    isSimulatedHomeIp,
  };
}

/**
 * Evaluates current IP allowlist and workstation cookie status without blocking
 * or recording violation logs (used by `/api/auth/login` and `/api/auth/me`).
 */
export async function evaluatePerimeterStatus(req: Request) {
  const cookies = parseCookies(req);
  const { effectiveIp, isSimulatedHomeIp } = resolveEffectiveIp(req, cookies);

  // Run sequentially to avoid pool exhaustion; orgSetting and allowlist use a 15s TTL cache.
  const orgSetting = await getOrgSettingOrDefault();
  const allowlist = await getActiveIpAllowlist();

  const ipAllowed = !orgSetting.enforceIpLock || isIpAllowed(effectiveIp, allowlist);

  const rawDeviceToken = cookies[DEVICE_COOKIE];
  const device = rawDeviceToken
    ? await prisma.registeredDevice.findUnique({
        where: { tokenHash: sha256(rawDeviceToken) },
      })
    : null;

  return {
    ipAllowed,
    deviceStatus: (device?.status ?? "UNREGISTERED") as
      | DeviceStatus
      | "UNREGISTERED",
    deviceId: device?.id ?? null,
    deviceName: device?.deviceName ?? null,
    detectedIp: effectiveIp,
    isSimulatedHomeIp,
    enforceIpLock: orgSetting.enforceIpLock,
    enforceDeviceLock: orgSetting.enforceDeviceLock,
  };
}

async function resolveSessionUser(req: Request): Promise<User | null> {
  const cookies = parseCookies(req);
  const sessionToken = cookies[SESSION_COOKIE];
  const session = sessionToken ? await verifySessionToken(sessionToken) : null;
  if (!session) {
    return null;
  }

  return prisma.user.findUnique({
    where: { id: session.userId },
  });
}

/**
 * Authenticates the `vaultedu_session` JWT cookie and returns the active `User`, or `null`.
 */
export async function authenticateSession(req: Request): Promise<User | null> {
  const user = await resolveSessionUser(req);
  if (!user || !user.isActive) {
    return null;
  }

  return user;
}

/**
 * Centralized zero-trust perimeter gate verifying:
 * 1. Valid JWT session & active (non-suspended) user
 * 2. Active Office IP allowlist (when `enforceIpLock` is enabled)
 * 3. Approved registered workstation token (when `enforceDeviceLock` is enabled)
 * 4. Optional RBAC role check
 */
export async function enforcePerimeter(
  req: Request,
  options?: { requiredRoles?: UserRole[] }
): Promise<PerimeterResult> {
  const cookies = parseCookies(req);
  const { effectiveIp, isSimulatedHomeIp } = resolveEffectiveIp(req, cookies);

  const user = await resolveSessionUser(req);
  if (!user) {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHENTICATED",
      message: "Authentication required.",
    };
  }

  if (user.isActive === false) {
    console.warn(
      `[SECURITY] Blocked request from suspended staff account ${user.email} (${user.id}) at IP ${effectiveIp}`
    );
    return {
      ok: false,
      status: 403,
      code: "ACCOUNT_SUSPENDED",
      message: "This staff account has been suspended by Management.",
    };
  }

  // Run sequentially to avoid pool exhaustion; orgSetting and allowlist use a 15s TTL cache.
  const orgSetting = await getOrgSettingOrDefault();
  const allowlist = await getActiveIpAllowlist();

  if (orgSetting.enforceIpLock && !isIpAllowed(effectiveIp, allowlist)) {
    await writeAuditLog({
      action: AuditAction.BLOCKED_IP,
      actorId: user.id,
      actorEmail: user.email,
      ipAddress: effectiveIp,
      details: "Access blocked: IP outside registered office perimeter",
    });
    return {
      ok: false,
      status: 403,
      code: "BLOCKED_IP",
      detectedIp: effectiveIp,
      isSimulatedHomeIp,
      message:
        "Access denied. Only registered office networks can access student data.",
    };
  }

  let device: RegisteredDevice | null = null;
  const rawDeviceToken = cookies[DEVICE_COOKIE];
  if (rawDeviceToken) {
    device = await prisma.registeredDevice.findUnique({
      where: { tokenHash: sha256(rawDeviceToken) },
    });
  }

  if (orgSetting.enforceDeviceLock) {
    if (!device || device.status !== DeviceStatus.APPROVED) {
      const deviceStatus = device?.status ?? "UNREGISTERED";
      await writeAuditLog({
        action: AuditAction.BLOCKED_DEVICE,
        actorId: user.id,
        actorEmail: user.email,
        ipAddress: effectiveIp,
        deviceId: device?.id ?? null,
        details: `Access blocked: workstation status is ${deviceStatus}`,
      });
      return {
        ok: false,
        status: 403,
        code: "BLOCKED_DEVICE",
        deviceStatus,
        detectedIp: effectiveIp,
        isSimulatedHomeIp,
        message:
          "Access denied. This device is not an approved office workstation.",
      };
    }

    if (device.lastIp !== effectiveIp) {
      device = await prisma.registeredDevice.update({
        where: { id: device.id },
        data: { lastIp: effectiveIp },
      });
    }
  }

  if (
    options?.requiredRoles?.length &&
    !options.requiredRoles.includes(user.role)
  ) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN_ROLE",
      message: "Your role does not have permission for this resource.",
    };
  }

  return {
    ok: true,
    user,
    device,
    clientIp: effectiveIp,
    isSimulatedHomeIp,
    orgSetting,
  };
}

/**
 * Converts a failed `enforcePerimeter` result into a structured JSON response.
 */
export function perimeterErrorResponse(failure: PerimeterFailure): NextResponse {
  const { status, ...body } = failure;
  return NextResponse.json(body, { status });
}
