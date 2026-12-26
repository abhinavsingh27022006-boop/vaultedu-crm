import { NextResponse } from "next/server";
import { z } from "zod";
import {
  buildCookieOptions,
  DEVICE_COOKIE,
  parseCookies,
  SIM_HOME_IP_COOKIE,
} from "@/lib/auth";
import { authenticateSession } from "@/lib/perimeter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const simulateSchema = z.object({
  simulateHomeIp: z.boolean().optional(),
  clearDeviceCookie: z.boolean().optional(),
});

export async function POST(req: Request) {
  const user = await authenticateSession(req);
  if (!user) {
    return NextResponse.json(
      { code: "UNAUTHENTICATED", message: "Authentication required." },
      { status: 401 }
    );
  }

  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { code: "INVALID_JSON", message: "Invalid JSON body." },
      { status: 400 }
    );
  }

  const parsed = simulateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { code: "VALIDATION_ERROR", message: "Invalid simulation flags." },
      { status: 400 }
    );
  }

  const cookies = parseCookies(req);
  const currentSimHomeIp = cookies[SIM_HOME_IP_COOKIE] === "true";
  const nextSimHomeIp =
    typeof parsed.data.simulateHomeIp === "boolean"
      ? parsed.data.simulateHomeIp
      : currentSimHomeIp;

  const res = NextResponse.json({
    ok: true,
    simulateHomeIp: nextSimHomeIp,
    deviceCleared: Boolean(parsed.data.clearDeviceCookie),
  });

  if (typeof parsed.data.simulateHomeIp === "boolean") {
    if (parsed.data.simulateHomeIp) {
      res.cookies.set(
        SIM_HOME_IP_COOKIE,
        "true",
        buildCookieOptions(60 * 60 * 12)
      );
    } else {
      res.cookies.set(SIM_HOME_IP_COOKIE, "", buildCookieOptions(0));
    }
  }

  if (parsed.data.clearDeviceCookie) {
    res.cookies.set(DEVICE_COOKIE, "", buildCookieOptions(0));
  }

  return res;
}
