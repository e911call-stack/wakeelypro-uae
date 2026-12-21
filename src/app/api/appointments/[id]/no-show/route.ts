import { NextRequest, NextResponse } from "next/server";
import { verifySessionStrict } from "@/lib/session-server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";
import { hasAppointmentStarted } from "@/lib/booking-time";

export const runtime = "nodejs";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await verifySessionStrict();
    if (!session) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    const denied = await enforceRateLimit(req, { bucket: "appointment-noshow", identity: session.id, perMinute: 10, perHour: 60 });
    if (denied) return denied;

    const { id } = await params;
    const appointment = await prisma.appointment.findUnique({ where: { id } });
    if (!appointment) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    const lawyer = await prisma.lawyerProfile.findUnique({ where: { userId: session.id } });
    const isAssignedLawyer = lawyer && appointment.lawyerProfileId === lawyer.id;
    const isAdmin = session.role === "ADMIN";

    if (!isAssignedLawyer && !isAdmin) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }

    if (appointment.status !== "CONFIRMED" && appointment.status !== "IN_PROGRESS") {
      return NextResponse.json({ error: "invalid_status", status: appointment.status }, { status: 400 });
    }

    // The client cannot be a no-show before the appointment has even
    // started — marking a future booking NO_SHOW would kill it early.
    if (!hasAppointmentStarted(appointment.startAt)) {
      return NextResponse.json({ error: "appointment_not_started", startAt: appointment.startAt.toISOString() }, { status: 409 });
    }

    // H6 (audit Sprint 3): atomic status precondition — only marks NO_SHOW
    // if the appointment is STILL CONFIRMED/IN_PROGRESS at write time, so
    // a concurrent cancel/complete can never be overwritten.
    const updated = await prisma.appointment.updateMany({
      where: { id, status: { in: ["CONFIRMED", "IN_PROGRESS"] } },
      data: { status: "NO_SHOW", completedAt: new Date() },
    });
    if (updated.count === 0) {
      return NextResponse.json({ error: "status_changed" }, { status: 409 });
    }

    return NextResponse.json({ ok: true, status: "NO_SHOW" });
  } catch (e: unknown) {
    return handleApiError("appointment:no-show", e);
  }
}
