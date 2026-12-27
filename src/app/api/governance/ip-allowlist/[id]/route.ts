import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  enforcePerimeter,
  invalidateIpAllowlistCache,
  perimeterErrorResponse,
} from "@/lib/perimeter";
import { isIpAllowed } from "@/lib/ip";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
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

  const entry = await prisma.officeIpAllowlist.findUnique({
    where: { id },
  });
  if (!entry) {
    return NextResponse.json(
      { code: "NOT_FOUND", message: "Allowlist entry not found." },
      { status: 404 }
    );
  }

  const activeEntries = await prisma.officeIpAllowlist.findMany({
    where: { isActive: true },
  });

  const targetMatchesClient = entry.isActive && isIpAllowed(gate.clientIp, [entry]);
  if (targetMatchesClient) {
    const remaining = activeEntries.filter((item) => item.id !== entry.id);
    if (!isIpAllowed(gate.clientIp, remaining)) {
      return NextResponse.json(
        {
          code: "LAST_MATCHING_RULE",
          message:
            "Cannot remove the only active allowlist rule matching your current office IP.",
        },
        { status: 400 }
      );
    }
  }

  await prisma.officeIpAllowlist.delete({ where: { id: entry.id } });
  invalidateIpAllowlistCache();

  return NextResponse.json({ deleted: true, id: entry.id });
}
