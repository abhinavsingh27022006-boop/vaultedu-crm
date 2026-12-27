import { NextResponse } from "next/server";
import { z } from "zod";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  enforcePerimeter,
  invalidateIpAllowlistCache,
  perimeterErrorResponse,
} from "@/lib/perimeter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const IP_OR_CIDR_REGEX =
  /^(?:(?:\d{1,3}\.){3}\d{1,3}(?:\/(?:[0-9]|[1-2][0-9]|3[0-2]))?|::1|[0-9a-fA-F:]{2,45})$/;

const allowlistSchema = z.object({
  label: z.string().trim().min(2).max(80),
  ipOrCidr: z
    .string()
    .trim()
    .min(3)
    .max(64)
    .refine((val) => IP_OR_CIDR_REGEX.test(val), {
      message: "Enter a valid IPv4, IPv4 CIDR (e.g. 103.21.44.0/24), or IPv6 address.",
    }),
});

export async function POST(req: Request) {
  const gate = await enforcePerimeter(req, {
    requiredRoles: [UserRole.MANAGER],
  });
  if (!gate.ok) {
    return perimeterErrorResponse(gate);
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { code: "INVALID_JSON", message: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const parsed = allowlistSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message:
          parsed.error.issues[0]?.message ??
          "Valid label and IP/CIDR are required.",
      },
      { status: 400 }
    );
  }

  const { label, ipOrCidr } = parsed.data;

  const entry = await prisma.officeIpAllowlist.upsert({
    where: { ipOrCidr },
    create: {
      label,
      ipOrCidr,
      isActive: true,
      createdBy: gate.user.email,
    },
    update: {
      label,
      isActive: true,
      createdBy: gate.user.email,
    },
  });

  invalidateIpAllowlistCache();

  return NextResponse.json({ entry }, { status: 201 });
}
