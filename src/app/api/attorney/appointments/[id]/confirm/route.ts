import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireVerifiedLawyer } from "@/lib/session-server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const guard = await requireVerifiedLawyer();
    if (guard instanceof NextResponse) return guard;
    const { session, lawyerId } = guard;
    const denied = await enforceRateLimit(_req, { bucket: "attorney-appt-confirm", identity: session.id, perMinute: 10, perHour: 60 });
    if (denied) return denied;
    const { id } = await params;
    const appt = await prisma.appointment.findFirst({ where: { id, lawyerProfileId: lawyerId }, select: { id: true, status: true } });
    if (!appt) return NextResponse.json({ error: "not_found" }, { status: 404 });
    if (appt.status !== "PAID") return NextResponse.json({ error: "invalid_status" }, { status: 400 });
    // H6: atomic precondition — only confirms if STILL PAID at write time.
    const done = await prisma.appointment.updateMany({
      where: { id, lawyerProfileId: lawyerId, status: "PAID" },
      data: { status: "CONFIRMED" },
    });
    if (done.count === 0) return NextResponse.json({ error: "status_changed" }, { status: 409 });
    await audit("appointment.confirmed", "Appointment", id, { actorId: session.id, ok: true, reasonCode: "attorney_confirm", before: { status: "PAID" }, after: { status: "CONFIRMED" } });
    return NextResponse.json({ ok: true, message: "Appointment confirmed." });
  } catch (e) { return handleApiError("attorney:appt-confirm", e); }
}
