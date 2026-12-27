import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyWidgetToken } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Lightweight student portal presence heartbeat.
 * Updates ONLY Lead.lastOnlineAt. Zero interactions, zero audit logs.
 */
export async function POST(req: Request) {
  const token = req.headers.get("x-widget-token")?.trim() ?? "";
  const payload = await verifyWidgetToken(token);
  if (!payload) {
    return NextResponse.json(
      { code: "UNAUTHENTICATED", message: "Valid widget token is required." },
      { status: 401 }
    );
  }

  let offline = false;
  try {
    const body = (await req.json()) as { offline?: unknown } | null;
    if (body && body.offline === true) {
      offline = true;
    }
  } catch {
    // Optional body; ignore empty/invalid JSON
  }

  await prisma.lead.update({
    where: { id: payload.leadId },
    data: {
      lastOnlineAt: offline ? null : new Date(),
    },
    select: { id: true },
  });

  return NextResponse.json({ ok: true, isOnlineNow: !offline });
}
