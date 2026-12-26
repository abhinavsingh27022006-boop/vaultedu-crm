import { NextResponse } from "next/server";
import { z } from "zod";
import { AuditAction, DeviceStatus, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { enforcePerimeter, perimeterErrorResponse } from "@/lib/perimeter";
import { writeAuditLog } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const devicePatchSchema = z.object({
  status: z.enum(["APPROVED", "REVOKED"]),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const gate = await enforcePerimeter(req, {
    requiredRoles: [UserRole.MANAGER],
  });
  if (!gate.ok) {
    return perimeterErrorResponse(gate);
  }

  const { id } = await context.params;

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { code: "INVALID_JSON", message: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const parsed = devicePatchSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: "Status must be APPROVED or REVOKED.",
      },
      { status: 400 }
    );
  }

  const { status } = parsed.data;

  if (status === "REVOKED" && gate.device?.id && id === gate.device.id) {
    return NextResponse.json(
      {
        code: "CANNOT_REVOKE_SELF",
        message:
          "Cannot revoke your own active demo workstation directly; revoke another workstation or use Simulate Perimeter.",
      },
      { status: 400 }
    );
  }

  const existing = await prisma.registeredDevice.findUnique({
    where: { id },
    select: { id: true, deviceName: true, userId: true },
  });

  if (!existing) {
    return NextResponse.json(
      { code: "NOT_FOUND", message: "Registered workstation not found." },
      { status: 404 }
    );
  }

  const updated = await prisma.registeredDevice.update({
    where: { id: existing.id },
    data: {
      status:
        status === "APPROVED" ? DeviceStatus.APPROVED : DeviceStatus.REVOKED,
      approvedBy: gate.user.email,
      revokedAt: status === "REVOKED" ? new Date() : null,
    },
    select: {
      id: true,
      userId: true,
      deviceName: true,
      status: true,
      lastIp: true,
      approvedBy: true,
      revokedAt: true,
      createdAt: true,
      updatedAt: true,
      user: {
        select: {
          name: true,
          email: true,
          role: true,
        },
      },
    },
  });

  await writeAuditLog({
    action:
      status === "APPROVED"
        ? AuditAction.APPROVE_DEVICE
        : AuditAction.REVOKE_DEVICE,
    actorId: gate.user.id,
    actorEmail: gate.user.email,
    ipAddress: gate.clientIp,
    deviceId: gate.device?.id ?? null,
    details: `${
      status === "APPROVED" ? "Approved" : "Revoked"
    } workstation "${existing.deviceName}" (${existing.id})`,
  });

  return NextResponse.json({ device: updated });
}
