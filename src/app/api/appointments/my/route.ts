import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { verifySessionStrict } from "@/lib/session-server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";

export async function GET() {
  try {
    const session = await verifySessionStrict();
    if (!session) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const now = new Date();

    const appointments = await prisma.appointment.findMany({
      where: { clientUserId: session.id },
      orderBy: { startAt: "desc" },
      include: {
        payment: { select: { status: true, paymentRef: true, amount: true } },
        lawyer: { select: { id: true, barNumber: true, hourlyRate: true } },
      },
    });

    const upcoming = appointments.filter((a) => a.startAt >= now && a.status !== "CANCELLED" && a.status !== "COMPLETED" && a.status !== "NO_SHOW");
    const past = appointments.filter((a) => a.startAt < now || a.status === "COMPLETED" || a.status === "CANCELLED" || a.status === "NO_SHOW");

    return NextResponse.json({ upcoming: upcoming.map(serialize), past: past.map(serialize) });
  } catch (e: unknown) {
    return handleApiError("appointment:my", e);
  }
}

// M6: explicit allow-list instead of `...a`. A spread returns every column on
// the row (and silently any column added later). attorneyNotes is gated on
// COMPLETED exactly like GET /api/appointments/[id].
type AppointmentRow = Prisma.AppointmentGetPayload<{
  include: {
    payment: { select: { status: true; paymentRef: true; amount: true } };
    lawyer: { select: { id: true; barNumber: true; hourlyRate: true } };
  };
}>;

function serialize(a: AppointmentRow) {
  return {
    id: a.id,
    lawyerProfileId: a.lawyerProfileId,
    startAt: a.startAt.toISOString(),
    endAt: a.endAt.toISOString(),
    status: a.status,
    matterType: a.matterType,
    city: a.city,
    urgency: a.urgency,
    budget: a.budget,
    description: a.description,
    attorneyNotes: a.status === "COMPLETED" ? a.attorneyNotes : undefined,
    paymentRef: a.paymentRef,
    payment: a.payment
      ? { status: a.payment.status, paymentRef: a.payment.paymentRef, amount: a.payment.amount }
      : null,
    lawyer: a.lawyer,
    createdAt: a.createdAt.toISOString(),
    completedAt: a.completedAt?.toISOString() ?? null,
    cancelledAt: a.cancelledAt?.toISOString() ?? null,
  };
}
