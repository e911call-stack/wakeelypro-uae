import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifySessionStrict } from "@/lib/session-server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";
import { hasAppointmentStarted } from "@/lib/booking-time";

export const runtime = "nodejs";

const Schema = z.object({
  attorneyNotes: z.string().optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await verifySessionStrict();
    if (!session) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    const denied = await enforceRateLimit(req, { bucket: "appointment-complete", identity: session.id, perMinute: 10, perHour: 60 });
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

    // A future appointment has not happened yet — it cannot be completed
    // before its start time.
    if (!hasAppointmentStarted(appointment.startAt)) {
      return NextResponse.json({ error: "appointment_not_started", startAt: appointment.startAt.toISOString() }, { status: 409 });
    }

    const body = await req.json().catch(() => ({}));
    const parsed = Schema.safeParse(body);
    const attorneyNotes = parsed.success ? parsed.data.attorneyNotes : undefined;

    // H6 (audit Sprint 3): atomic status precondition — only completes if
    // the appointment is STILL CONFIRMED/IN_PROGRESS at write time, so a
    // concurrent cancel/no-show can never be overwritten by COMPLETED.
    const updated = await prisma.appointment.updateMany({
      where: { id, status: { in: ["CONFIRMED", "IN_PROGRESS"] } },
      data: {
        status: "COMPLETED",
        attorneyNotes: attorneyNotes ?? null,
        completedAt: new Date(),
      },
    });
    if (updated.count === 0) {
      return NextResponse.json({ error: "status_changed" }, { status: 409 });
    }

    return NextResponse.json({ ok: true, status: "COMPLETED" });
  } catch (e: unknown) {
    return handleApiError("appointment:complete", e);
  }
}
