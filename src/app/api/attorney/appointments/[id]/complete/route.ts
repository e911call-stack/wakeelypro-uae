import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireVerifiedLawyer } from "@/lib/session-server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";
import { handleApiError } from "@/lib/api-error";
import { hasAppointmentStarted } from "@/lib/booking-time";

export const runtime = "nodejs";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const guard = await requireVerifiedLawyer();
    if (guard instanceof NextResponse) return guard;
    const { session, lawyerId } = guard;
    const denied = await enforceRateLimit(_req, { bucket: "attorney-appt-complete", identity: session.id, perMinute: 10, perHour: 60 });
    if (denied) return denied;
    const { id } = await params;
    const appt = await prisma.appointment.findFirst({ where: { id, lawyerProfileId: lawyerId }, select: { id: true, status: true, startAt: true } });
    if (!appt) return NextResponse.json({ error: "not_found" }, { status: 404 });
    if (appt.status !== "CONFIRMED" && appt.status !== "IN_PROGRESS") return NextResponse.json({ error: "invalid_status" }, { status: 400 });
    if (!hasAppointmentStarted(appt.startAt)) return NextResponse.json({ error: "appointment_not_started", startAt: appt.startAt.toISOString() }, { status: 409 });
    // H6: atomic precondition — only completes if STILL CONFIRMED/IN_PROGRESS at
    // write time, so a concurrent cancel/no-show can't be overwritten.
    const done = await prisma.appointment.updateMany({
      where: { id, lawyerProfileId: lawyerId, status: { in: ["CONFIRMED", "IN_PROGRESS"] } },
      data: { status: "COMPLETED", completedAt: new Date() },
    });
    if (done.count === 0) return NextResponse.json({ error: "status_changed" }, { status: 409 });
    await audit("appointment.completed", "Appointment", id, { actorId: session.id, ok: true, reasonCode: "attorney_complete", before: { status: appt.status }, after: { status: "COMPLETED" } });
    return NextResponse.json({ ok: true, message: "Appointment completed." });
  } catch (e) { return handleApiError("attorney:appt-complete", e); }
}
