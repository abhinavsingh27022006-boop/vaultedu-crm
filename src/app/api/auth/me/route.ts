import { NextResponse } from "next/server";
import { serializeUserSafe } from "@/lib/serializers";
import { authenticateSession, evaluatePerimeterStatus } from "@/lib/perimeter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await authenticateSession(req);
  if (!user) {
    return NextResponse.json(
      { code: "UNAUTHENTICATED", message: "Authentication required." },
      { status: 401 }
    );
  }

  const perimeter = await evaluatePerimeterStatus(req);

  return NextResponse.json({
    user: serializeUserSafe(user),
    perimeter,
  });
}
