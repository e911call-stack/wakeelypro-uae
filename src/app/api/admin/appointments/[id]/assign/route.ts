import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/session-server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";

const Schema = z.object({
  lawyerProfileId: z.string(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    // C4 follow-up (Sprint 2): fresh DB role check via requireAdmin() —
    // re-reads User.role from the DB (the JWT role claim can be up to 7
    // days stale after a downgrade/suspend) and enforces sessionVersion +
    // revocation. On failure it redirects (NEXT_REDIRECT), matching the
    // other migrated admin routes.
    await requireAdmin();

    const { id } = await params;
    const body = await req.json();
    const parsed = Schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_request", details: parsed.error.flatten() }, { status: 400 });
    }

    const { lawyerProfileId } = parsed.data;
    const appointment = await prisma.appointment.findUnique({ where: { id } });
    if (!appointment) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    if (appointment.status !== "PAID") {
      return NextResponse.json({ error: "invalid_status", status: appointment.status }, { status: 400 });
    }

    const lawyer = await prisma.lawyerProfile.findUnique({ where: { id: lawyerProfileId } });
    if (!lawyer) {
      return NextResponse.json({ error: "lawyer_not_found" }, { status: 404 });
    }

    // H6 (audit Sprint 3): atomic status precondition. The earlier PAID
    // check is advisory; between it and the write, another admin (or the
    // payment/cancel flow) could have transitioned the appointment. The
    // updateMany WHERE clause makes the transition safe: it only applies
    // if the row is STILL 'PAID' at write time. Two admins racing to
    // assign different lawyers can no longer both succeed.
    const updated = await prisma.appointment.updateMany({
      where: { id, status: "PAID" },
      data: { lawyerProfileId, status: "CONFIRMED" },
    });
    if (updated.count === 0) {
      return NextResponse.json({ error: "status_changed" }, { status: 409 });
    }

    return NextResponse.json({ ok: true, status: "CONFIRMED", lawyerProfileId });
  } catch (e: unknown) {
    return handleApiError("admin:appointments:assign", e);
  }
}
