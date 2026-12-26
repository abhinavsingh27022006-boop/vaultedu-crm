import { NextResponse } from "next/server";
import { buildCookieOptions, SESSION_COOKIE } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const res = NextResponse.json({ ok: true });
  // Clear session only; keep registered workstation token intact
  res.cookies.set(SESSION_COOKIE, "", buildCookieOptions(0));
  return res;
}
