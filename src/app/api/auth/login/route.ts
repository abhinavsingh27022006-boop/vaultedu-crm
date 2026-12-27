import { NextResponse } from "next/server";
import { z } from "zod";
import { AuditAction } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/crypto";
import { writeAuditLog } from "@/lib/audit";
import { serializeUserSafe } from "@/lib/serializers";
import { extractClientIp } from "@/lib/ip";
import {
  getSessionCookieOptions,
  SESSION_COOKIE,
  signSessionToken,
} from "@/lib/auth";
import { evaluatePerimeterStatus } from "@/lib/perimeter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { code: "INVALID_JSON", message: "Invalid request payload." },
      { status: 400 }
    );
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { code: "VALIDATION_ERROR", message: "Valid email and password are required." },
      { status: 400 }
    );
  }

  const email = parsed.data.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    return NextResponse.json(
      { code: "INVALID_CREDENTIALS", message: "Invalid email or password." },
      { status: 401 }
    );
  }

  if (user.isActive === false) {
    return NextResponse.json(
      {
        code: "ACCOUNT_SUSPENDED",
        message: "This staff account has been suspended by Management.",
      },
      { status: 403 }
    );
  }

  const token = await signSessionToken({
    userId: user.id,
    role: user.role,
    email: user.email,
    name: user.name,
  });

  const clientIp = extractClientIp(req);
  const perimeter = await evaluatePerimeterStatus(req);

  await writeAuditLog({
    action: AuditAction.LOGIN_SUCCESS,
    actorId: user.id,
    actorEmail: user.email,
    ipAddress: clientIp,
    deviceId: perimeter.deviceId,
    details: "Authenticated zero-trust session",
  });

  const res = NextResponse.json({
    user: serializeUserSafe(user),
    perimeter: {
      ipAllowed: perimeter.ipAllowed,
      deviceStatus: perimeter.deviceStatus,
      detectedIp: perimeter.detectedIp,
      deviceName: perimeter.deviceName,
      isSimulatedHomeIp: perimeter.isSimulatedHomeIp,
    },
  });

  res.cookies.set(SESSION_COOKIE, token, getSessionCookieOptions());
  return res;
}
