import { NextResponse } from "next/server";
import { z } from "zod";
import { InstitutionMode, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  enforcePerimeter,
  invalidateOrgSettingCache,
  perimeterErrorResponse,
} from "@/lib/perimeter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const settingsSchema = z.object({
  institutionMode: z.enum(["EDTECH_200", "UNIVERSITY_50"]).optional(),
  enforceIpLock: z.boolean().optional(),
  enforceDeviceLock: z.boolean().optional(),
  slaMinutes: z.number().int().min(1).max(1440).optional(),
});

export async function PATCH(req: Request) {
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

  const parsed = settingsSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: "Invalid governance settings payload.",
      },
      { status: 400 }
    );
  }

  const data = parsed.data;
  if (
    data.institutionMode === undefined &&
    data.enforceIpLock === undefined &&
    data.enforceDeviceLock === undefined &&
    data.slaMinutes === undefined
  ) {
    return NextResponse.json(
      { code: "VALIDATION_ERROR", message: "No settings provided to update." },
      { status: 400 }
    );
  }

  const orgSetting = await prisma.orgSetting.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      institutionName: gate.orgSetting.institutionName,
      institutionMode:
        data.institutionMode === "UNIVERSITY_50"
          ? InstitutionMode.UNIVERSITY_50
          : InstitutionMode.EDTECH_200,
      enforceIpLock: data.enforceIpLock ?? gate.orgSetting.enforceIpLock,
      enforceDeviceLock:
        data.enforceDeviceLock ?? gate.orgSetting.enforceDeviceLock,
      slaMinutes: data.slaMinutes ?? gate.orgSetting.slaMinutes,
    },
    update: {
      ...(data.institutionMode !== undefined
        ? { institutionMode: data.institutionMode as InstitutionMode }
        : {}),
      ...(data.enforceIpLock !== undefined
        ? { enforceIpLock: data.enforceIpLock }
        : {}),
      ...(data.enforceDeviceLock !== undefined
        ? { enforceDeviceLock: data.enforceDeviceLock }
        : {}),
      ...(data.slaMinutes !== undefined ? { slaMinutes: data.slaMinutes } : {}),
    },
  });

  invalidateOrgSettingCache();

  return NextResponse.json({ orgSetting });
}
