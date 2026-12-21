import { NextRequest, NextResponse } from "next/server";
import { verifySessionStrict } from "@/lib/session-server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await verifySessionStrict();
    if (!session) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const appointment = await prisma.appointment.findUnique({
      where: { id },
      include: {
        payment: { select: { status: true, paymentRef: true, amount: true } },
        lawyer: { select: { id: true, barNumber: true, rating: true } },
      },
    });

    if (!appointment) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    const isClient = appointment.clientUserId === session.id;
    const isAdmin = session.role === "ADMIN";
    // A lawyer may only view their OWN appointments — previously any lawyer
    // could read any appointment by ID (IDOR exposing client PII + payment refs).
    let isAssignedLawyer = false;
    if (session.role === "LAWYER" && session.lawyerId) {
      isAssignedLawyer = appointment.lawyerProfileId === session.lawyerId;
    } else if (session.role === "LAWYER") {
      // Fallback: resolve lawyerProfileId via the user's LawyerProfile
      const profile = await prisma.lawyerProfile.findUnique({ where: { userId: session.id }, select: { id: true } });
      isAssignedLawyer = !!profile && appointment.lawyerProfileId === profile.id;
    }
    if (!isClient && !isAssignedLawyer && !isAdmin) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }

    return NextResponse.json({
      id: appointment.id,
      clientUserId: appointment.clientUserId,
      lawyerProfileId: appointment.lawyerProfileId,
      startAt: appointment.startAt.toISOString(),
      endAt: appointment.endAt.toISOString(),
      status: appointment.status,
      matterType: appointment.matterType,
      city: appointment.city,
      urgency: appointment.urgency,
      budget: appointment.budget,
      description: appointment.description,
      attorneyNotes: appointment.status === "COMPLETED" ? appointment.attorneyNotes : undefined,
      paymentRef: appointment.paymentRef,
      payment: appointment.payment
        ? { status: appointment.payment.status, paymentRef: appointment.payment.paymentRef, amount: appointment.payment.amount }
        : null,
      createdAt: appointment.createdAt.toISOString(),
      completedAt: appointment.completedAt?.toISOString() ?? null,
      cancelledAt: appointment.cancelledAt?.toISOString() ?? null,
    });
  } catch (e: unknown) {
    return handleApiError("appointment:get", e);
  }
}

class StatusChangedError extends Error {
  constructor() {
    super("status_changed");
    this.name = "StatusChangedError";
  }
}

const CANCELLABLE_STATUSES = ["PENDING_PAYMENT", "PAID", "CONFIRMED"] as const;

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await verifySessionStrict();
    if (!session) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    const denied = await enforceRateLimit(req, { bucket: "appointment-patch", identity: session.id, perMinute: 10, perHour: 60 });
    if (denied) return denied;

    const { id } = await params;
    const appointment = await prisma.appointment.findUnique({
      where: { id },
      include: { payment: { select: { id: true, status: true } } },
    });

    if (!appointment) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    const isClient = appointment.clientUserId === session.id;
    const isAdmin = session.role === "ADMIN";
    let isLawyer = false;
    if (session.role === "LAWYER") {
      const profile = await prisma.lawyerProfile.findUnique({ where: { userId: session.id } });
      isLawyer = profile !== null && appointment.lawyerProfileId === profile.id;
    }

    if (!isClient && !isLawyer && !isAdmin) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }

    if (appointment.status === "CANCELLED") {
      return NextResponse.json({ error: "already_cancelled" }, { status: 400 });
    }
    if (appointment.status === "COMPLETED") {
      return NextResponse.json({ error: "already_completed" }, { status: 400 });
    }
    if (appointment.status === "NO_SHOW") {
      return NextResponse.json({ error: "no_show_cannot_cancel" }, { status: 400 });
    }

    if (!CANCELLABLE_STATUSES.includes(appointment.status as typeof CANCELLABLE_STATUSES[number])) {
      return NextResponse.json({ error: "invalid_status", status: appointment.status }, { status: 400 });
    }

    const cancelledBy = isAdmin ? "ADMIN" : isLawyer ? "LAWYER" : "CITIZEN";

    await prisma.$transaction(async (tx) => {
      // H6 (audit Sprint 3): the outer read + checks above are advisory only.
      // Between that read and this write, another actor (admin, lawyer,
      // citizen on their phone) could have transitioned the appointment —
      // e.g. admin marks NO_SHOW while the citizen clicks cancel. The
      // updateMany WHERE clause makes the precondition ATOMIC: the row is
      // only cancelled if it is STILL in a cancellable status at write time.
      const updated = await tx.appointment.updateMany({
        where: { id, status: { in: [...CANCELLABLE_STATUSES] } },
        data: { status: "CANCELLED", cancelledAt: new Date() },
      });
      if (updated.count === 0) {
        // Roll back the whole transaction (nothing written yet anyway).
        throw new StatusChangedError();
      }

      // SECURITY FIX (audit C8): the previous code set Payment.status =
      // 'REFUNDED' here, but callPaymentRefundGateway() is a no-op stub
      // (Payment doesn't expose a public refund API). The user's UI then
      // showed "refunded" — a lie. The user never received money back.
      //
      // Now: set REFUND_PENDING instead. The ops team processes refunds
      // externally via the Payment dashboard and manually flips the row to
      // REFUNDED once the money has actually been returned. The UI shows
      // "Refund pending manual processing" rather than "Refunded".
      //
      // NOTE: we deliberately do NOT call refundPayment() here because
      // that helper (correctly) sets status='REFUNDED' and writes a
      // "refund executed" audit log entry — both of which would be lies
      // until the gateway call is real. When Payment exposes a refund API,
      // replace this block with `await refundPayment({...})` and the
      // status will correctly transition REFUND_PENDING → REFUNDED.
      //
      // H6: the status precondition is now atomic too — the payment is
      // only flipped if it is STILL 'PAID' at write time.
      if (appointment.payment) {
        await tx.payment.updateMany({
          where: { id: appointment.payment.id, status: "PAID" },
          data: { status: "REFUND_PENDING" },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: session.id,
          action: "appointment.cancelled",
          entity: "Appointment",
          entityId: id,
          metadata: {
            previousStatus: appointment.status,
            cancelledBy,
            // Document that no actual refund was issued — only the
            // REFUND_PENDING state was set. The ops team reconciles.
            refundStatus: "REFUND_PENDING",
            refundReason: "user_cancelled_no_real_gateway_call",
          },
        },
      });
    });

    return NextResponse.json({ ok: true, status: "CANCELLED" });
  } catch (e: unknown) {
    // H6: someone concurrently transitioned the appointment between our
    // read and our write — surface it as a 409, not a 500.
    if (e instanceof StatusChangedError) {
      return NextResponse.json({ error: "status_changed" }, { status: 409 });
    }
    return handleApiError("appointment:cancel", e);
  }
}
