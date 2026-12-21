import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/session-server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";

// SECURITY FIX (audit C7): the previous version accepted a bare POST with
// no body. Any admin could click "Verify payment" in the UI and the payment
// would be marked PAID with NO proof that the user actually transferred
// money via Payment (the platform has no Payment webhook). This makes the
// money-in path fully trust-on-admin — a corrupt or compromised admin
// could mint unlimited PAID appointments.
//
// Now: the admin MUST supply a `reason` string (min 10 chars) documenting
// the manual reconciliation — e.g. "Payment transfer ID 123456 confirmed via
// Payment merchant dashboard, amount 14.99 AED, timestamp 2026-11-08T09:12Z".
// The reason is stored in the audit-log metadata so it can be reviewed
// later. This does not close the trust-on-admin gap entirely (only a
// Payment webhook can do that), but it forces the admin to leave a paper
// trail and makes fraudulent verifications visible.
const VerifySchema = z.object({
  reason: z.string().min(10).max(500),
  // Optional: external reference (Payment transaction ID, dashboard URL, etc.)
  externalRef: z.string().max(200).optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // H6 (audit Sprint 3): sentinel for a concurrent status change between our
  // read and our write — caught below and surfaced as a 409, not a 500.
  class StatusChangedError extends Error {}

  try {
    // Payment confirmation is money-movement: require the granular
    // `payments:verify` staff permission (FINANCE role + SUPER_ADMIN, like
    // `payments:refund`) on top of the fresh-DB admin check + 2FA gate that
    // requirePermission() performs. Previously any ADMIN could verify.
    const { session } = await requirePermission("payments:verify");

    const { id } = await params;

    // Parse + validate the body — reason is MANDATORY.
    let body: z.infer<typeof VerifySchema>;
    try {
      const raw = await req.json();
      const parsed = VerifySchema.safeParse(raw);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "invalid_request", details: parsed.error.flatten() },
          { status: 400 },
        );
      }
      body = parsed.data;
    } catch {
      return NextResponse.json(
        { error: "invalid_request", hint: "Body must be JSON with a 'reason' field (min 10 chars)." },
        { status: 400 },
      );
    }

    const appointment = await prisma.appointment.findUnique({
      where: { id },
      include: { payment: true },
    });

    if (!appointment) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    if (appointment.status !== "PENDING_PAYMENT") {
      return NextResponse.json({ ok: true, appointmentId: id, status: appointment.status });
    }

    // Mark payment as PAID + advance appointment to PAID in a single
    // atomic transaction — if either fails, both roll back (no half-state).
    // The mandatory `reason` is captured in the audit log so every manual
    // verification leaves a paper trail.
    //
    // H6 (audit Sprint 3): both writes now carry ATOMIC status preconditions
    // (updateMany WHERE). The earlier PENDING_PAYMENT check is advisory —
    // two admins clicking "verify" simultaneously used to double-advance
    // the appointment; now only the first request succeeds and the second
    // gets a clean 409.
    try {
      await prisma.$transaction(async (tx) => {
        const paymentUpdated = await tx.payment.updateMany({
          where: { id: appointment.paymentId ?? "__none__", status: "PENDING" },
          data: { status: "PAID" },
        });
        const appointmentUpdated = await tx.appointment.updateMany({
          where: { id, status: "PENDING_PAYMENT" },
          data: { status: "PAID" },
        });
        if (paymentUpdated.count === 0 || appointmentUpdated.count === 0) {
          throw new StatusChangedError();
        }
        await tx.auditLog.create({
          data: {
            actorId: session.id,
            action: "appointment.payment_verified",
            entity: "Appointment",
            entityId: id,
            metadata: {
              previousStatus: "PENDING_PAYMENT",
              newStatus: "PAID",
              // Manual reconciliation paper trail — audit C7.
              reconciliationMethod: "manual_admin_verification",
              reconciliationReason: body.reason,
              externalRef: body.externalRef ?? null,
              // Explicitly note that no gateway webhook was involved.
              gatewayWebhookReceived: false,
            },
          },
        });
      });
    } catch (e) {
      if (e instanceof StatusChangedError) {
        return NextResponse.json({ error: "status_changed" }, { status: 409 });
      }
      throw e;
    }

    return NextResponse.json({ ok: true, appointmentId: id, status: "PAID" });
  } catch (e: unknown) {
    return handleApiError("admin:appointments:verify-payment", e);
  }
}

export async function GET() {
  return NextResponse.json({ error: "method_not_allowed" }, { status: 405 });
}
