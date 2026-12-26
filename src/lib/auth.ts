import crypto from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import type { UserRole } from "@prisma/client";

export const SESSION_COOKIE = "vaultedu_session";
export const DEVICE_COOKIE = "vaultedu_device";
export const SIM_HOME_IP_COOKIE = "vaultedu_sim_home_ip";

const SESSION_DURATION_SECONDS = 60 * 60 * 12; // 12 hours

export interface SessionPayload {
  userId: string;
  role: UserRole;
  email: string;
  name: string;
}

export interface WidgetTokenPayload {
  leadId: string;
  fullName: string;
}

const WIDGET_TOKEN_AUDIENCE = "vaultedu-widget";

function getJwtSecretBytes(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.trim().length === 0) {
    throw new Error("JWT_SECRET environment variable must be set.");
  }
  return new TextEncoder().encode(secret);
}

/**
 * Cookie option builder adhering to Zero-Trust HttpOnly / SameSite=Lax policy.
 */
export function buildCookieOptions(maxAgeSeconds?: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
    ...(maxAgeSeconds !== undefined ? { maxAge: maxAgeSeconds } : {}),
  };
}

/**
 * Default session cookie options (12-hour TTL).
 */
export function getSessionCookieOptions() {
  return buildCookieOptions(SESSION_DURATION_SECONDS);
}

/**
 * Signs an HS256 JWT session token valid for 12 hours.
 */
export async function signSessionToken(
  payload: SessionPayload
): Promise<string> {
  const secret = getJwtSecretBytes();
  return new SignJWT({
    userId: payload.userId,
    role: payload.role,
    email: payload.email,
    name: payload.name,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.userId)
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(secret);
}

/**
 * Verifies an HS256 JWT session token and returns the payload, or `null` if invalid/expired.
 */
export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  if (!token) {
    return null;
  }
  try {
    const secret = getJwtSecretBytes();
    const { payload } = await jwtVerify(token, secret, {
      algorithms: ["HS256"],
    });
    if (
      typeof payload.userId !== "string" ||
      typeof payload.role !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.name !== "string"
    ) {
      return null;
    }
    return {
      userId: payload.userId,
      role: payload.role as UserRole,
      email: payload.email,
      name: payload.name,
    };
  } catch {
    return null;
  }
}

/**
 * Signs a 24-hour HS256 JWT token scoped to the public website chat widget.
 */
export async function signWidgetToken(
  payload: WidgetTokenPayload
): Promise<string> {
  const secret = getJwtSecretBytes();
  return new SignJWT({
    leadId: payload.leadId,
    fullName: payload.fullName,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.leadId)
    .setAudience(WIDGET_TOKEN_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime("24h")
    .sign(secret);
}

/**
 * Verifies a public website chat widget JWT token, returning `{ leadId, fullName }` or `null`.
 */
export async function verifyWidgetToken(
  token: string
): Promise<WidgetTokenPayload | null> {
  if (!token) {
    return null;
  }
  try {
    const secret = getJwtSecretBytes();
    const { payload } = await jwtVerify(token, secret, {
      algorithms: ["HS256"],
      audience: WIDGET_TOKEN_AUDIENCE,
    });
    if (
      typeof payload.leadId !== "string" ||
      typeof payload.fullName !== "string"
    ) {
      return null;
    }
    return {
      leadId: payload.leadId,
      fullName: payload.fullName,
    };
  } catch {
    return null;
  }
}

/**
 * Generates a cryptographically strong 32-byte random device token (hex).
 */
export function generateRawDeviceToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

/**
 * Parses HTTP Cookie header from a `Request` into a key-value map.
 */
export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.get("cookie");
  if (!header) {
    return {};
  }

  const out: Record<string, string> = {};
  const pairs = header.split(";");
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
    if (idx === -1) {
      continue;
    }
    const key = pair.slice(0, idx).trim();
    const rawVal = pair.slice(idx + 1).trim();
    if (!key) {
      continue;
    }
    try {
      out[key] = decodeURIComponent(rawVal);
    } catch {
      out[key] = rawVal;
    }
  }
  return out;
}
