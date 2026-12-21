import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireVerifiedLawyer } from "@/lib/session-server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";
const Schema = z.object({ reason: z.string().min(3).max(500) });

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const guard = await requireVerifiedLawyer();
    if (guard instanceof NextResponse) return guard;
    const { session, lawyerId } = guard;
    const denied = await enforceRateLimit(req, { bucket: "attorney-appt-cancel", identity: session.id, perMinute: 10, perHour: 60 });
    if (denied) return denied;
    const { id } = await params;
    const body = await req.json(); const parsed = Schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
    const appt = await prisma.appointment.findFirst({
      where: { id, lawyerProfileId: lawyerId },
      select: { id: true, status: true, payment: { select: { id: true, status: true } } },
    });
    if (!appt) return NextResponse.json({ error: "not_found" }, { status: 404 });
    // Same rule as the citizen cancel route: COMPLETED / CANCELLED / NO_SHOW are terminal.
    // (NO_SHOW was previously cancellable here, which also flipped its payment to REFUND_PENDING.)
    const CANCELLABLE = ["PENDING_PAYMENT", "PAID", "CONFIRMED", "IN_PROGRESS"] as const;
    if (!CANCELLABLE.includes(appt.status as (typeof CANCELLABLE)[number])) return NextResponse.json({ error: "invalid_status" }, { status: 400 });

    // SECURITY FIX (audit C8): the attorney-cancel path previously did NOT
    // touch the payment row at all — so a citizen who paid via Payment lost
    // money AND lost the appointment when the attorney cancelled. Now: if
    // the payment was PAID, mark it REFUND_PENDING (the citizen's UI then
    // shows "refund pending manual processing" rather than silently keeping
    // the payment as PAID). The ops team reconciles externally via Payment.
    await prisma.$transaction(async (tx) => {
      // H6: atomic precondition — only cancels if still in a cancellable status.
      const moved = await tx.appointment.updateMany({
        where: { id, lawyerProfileId: lawyerId, status: { in: [...CANCELLABLE] } },
        data: { status: "CANCELLED", cancelledAt: new Date() },
      });
      if (moved.count === 0) throw new Error("status_changed");
      if (appt.payment) {
        // Precondition on the payment too: only a still-PAID payment becomes REFUND_PENDING.
        await tx.payment.updateMany({
          where: { id: appt.payment.id, status: "PAID" },
          data: { status: "REFUND_PENDING" },
        });
      }
    });
    await audit("appointment.cancelled", "Appointment", id, {
      actorId: session.id, ok: true, reasonCode: "attorney_cancel",
      before: { status: appt.status }, after: { status: "CANCELLED" },
      metadata: {
        reason: parsed.data.reason,
        // Document that the refund is pending manual processing, not actually issued.
        refundStatus: appt.payment && appt.payment.status === "PAID" ? "REFUND_PENDING" : "no_payment",
        refundReason: "attorney_cancelled_no_real_gateway_call",
      },
    });
    return NextResponse.json({ ok: true, message: "Appointment cancelled." });
  } catch (e) {
    if (e instanceof Error && e.message === "status_changed") {
      return NextResponse.json({ error: "status_changed" }, { status: 409 });
    }
    return handleApiError("attorney:appt-cancel", e);
  }
}
