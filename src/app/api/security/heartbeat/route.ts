import { NextResponse } from "next/server";
import { enforcePerimeter, perimeterErrorResponse } from "@/lib/perimeter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Lightweight 8-second session kill-switch heartbeat.
 * CRITICAL: On valid 200, writes ZERO audit logs so the ledger is never spammed.
 * On revoked device or blocked IP, `enforcePerimeter` automatically logs the violation
 * and returns HTTP 403 (`BLOCKED_DEVICE` / `BLOCKED_IP`).
 */
export async function GET(req: Request) {
  const gate = await enforcePerimeter(req);
  if (!gate.ok) {
    return perimeterErrorResponse(gate);
  }

  return NextResponse.json({
    status: "active",
    deviceId: gate.device?.id ?? null,
    clientIp: gate.clientIp,
    serverTime: new Date().toISOString(),
  });
}
