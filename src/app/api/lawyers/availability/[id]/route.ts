import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { guardVerifiedLawyerApi } from "@/lib/session-server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";

const UpdateSchema = z.object({
  dayOfWeek: z.number().min(0).max(6).optional(),
  startMinutes: z.number().min(0).max(1439).optional(),
  endMinutes: z.number().min(0).max(1440).optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const guard = await guardVerifiedLawyerApi();
    if (!guard.ok) return guard.response;
    const { session, lawyerId } = guard;
    const denied = await enforceRateLimit(req, { bucket: "availability-patch", identity: session.id, perMinute: 20, perHour: 100 });
    if (denied) return denied;


    const { id } = await params;
    const slot = await prisma.lawyerAvailability.findFirst({
      where: { id, lawyerProfileId: lawyerId },
    });
    if (!slot) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    const body = await req.json();
    const parsed = UpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_request", details: parsed.error.flatten() }, { status: 400 });
    }

    const updated = await prisma.lawyerAvailability.update({
      where: { id },
      data: parsed.data,
    });

    return NextResponse.json({ ok: true, slot: updated });
  } catch (e: unknown) {
    return handleApiError("lawyer:availability:update", e);
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const guard = await guardVerifiedLawyerApi();
    if (!guard.ok) return guard.response;
    const { lawyerId } = guard;

    const { id } = await params;
    const slot = await prisma.lawyerAvailability.findFirst({
      where: { id, lawyerProfileId: lawyerId },
    });
    if (!slot) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    await prisma.lawyerAvailability.delete({ where: { id } });

    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return handleApiError("lawyer:availability:delete", e);
  }
}
