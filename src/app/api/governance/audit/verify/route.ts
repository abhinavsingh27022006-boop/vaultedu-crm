import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { enforcePerimeter, perimeterErrorResponse } from "@/lib/perimeter";
import { verifyAuditChain } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const gate = await enforcePerimeter(req, {
    requiredRoles: [UserRole.MANAGER],
  });
  if (!gate.ok) {
    return perimeterErrorResponse(gate);
  }

  const result = await verifyAuditChain();

  return NextResponse.json({
    ...result,
    verifiedAt: new Date().toISOString(),
  });
}
