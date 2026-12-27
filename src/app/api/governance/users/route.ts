import { NextResponse } from "next/server";
import { z } from "zod";
import { AuditAction, Prisma, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/crypto";
import { enforcePerimeter, perimeterErrorResponse } from "@/lib/perimeter";
import { writeAuditLog } from "@/lib/audit";
import {
  formatSpecialties,
  parseSpecialties,
  serializeUserSafe,
} from "@/lib/serializers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createStaffSchema = z.object({
  name: z.string().trim().min(2, "Full name must be at least 2 characters.").max(80),
  email: z
    .string()
    .trim()
    .email("Please provide a valid work email.")
    .max(120)
    .transform((v) => v.toLowerCase()),
  role: z.enum(["COUNSELLOR", "TEAM_LEAD"]),
  specialties: z.array(z.string().trim().min(1).max(60)).default([]),
  tempPassword: z
    .string()
    .min(8, "Temporary password must be at least 8 characters.")
    .max(64),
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

  const parsed = createStaffSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message:
          parsed.error.issues[0]?.message ??
          "Please check staff onboarding details.",
      },
      { status: 400 }
    );
  }

  const { name, email, role, specialties, tempPassword } = parsed.data;

  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json(
      {
        code: "EMAIL_EXISTS",
        message: "A staff account with this email already exists.",
      },
      { status: 409 }
    );
  }

  const specialization = formatSpecialties(
    specialties,
    role === "TEAM_LEAD" ? "ALL" : "General"
  );
  const normalizedSpecialties = parseSpecialties(specialization);
  const passwordHash = hashPassword(tempPassword);

  let created;
  try {
    created = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        role: role as UserRole,
        specialization,
        maxActiveLeads: role === "TEAM_LEAD" ? 60 : 40,
        isActive: true,
      },
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      return NextResponse.json(
        {
          code: "EMAIL_EXISTS",
          message: "A staff account with this email already exists.",
        },
        { status: 409 }
      );
    }
    throw err;
  }

  // Two-Key Zero-Trust Onboarding:
  // Key 1 (Identity) is provisioned above with NO auto-approved workstation.
  // Key 2 (Workstation approval) is enforced on first desk login.
  await writeAuditLog({
    action: AuditAction.STAFF_PROVISION,
    actorId: gate.user.id,
    actorEmail: gate.user.email,
    ipAddress: gate.clientIp,
    deviceId: gate.device?.id ?? null,
    details: `Provisioned staff account "${created.name}" <${created.email}> role=${created.role} specialties=[${normalizedSpecialties.join(", ")}] (Key 2 workstation approval pending)`,
  });

  return NextResponse.json(
    {
      user: {
        ...serializeUserSafe(created),
        specialties: normalizedSpecialties,
      },
      onboardingNote:
        "Account created (Key 1). Workstation approval (Key 2) required on first desk login.",
    },
    { status: 201 }
  );
}
