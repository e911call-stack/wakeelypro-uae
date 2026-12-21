import {NextRequest, NextResponse} from "next/server";
import {z} from "zod";
import {requirePermission} from "@/lib/session-server";
import {prisma} from "@/lib/db";
import {handleApiError} from "@/lib/api-error";

export const runtime = "nodejs";

// SECURITY FIX (audit C7): the previous version accepted a bare POST with
// no body. Any admin could click "Verify payment" in the UI and the payment
// would be marked PAID with NO proof that the user actually transferred
// money via Payment (the platform has no Payment webhook). This makes the
// money-in path fully trust-on-admin.
//
// Now: the admin MUST supply a `reason` string (min 10 chars) documenting
// the manual reconciliation. The reason is stored in the audit-log
// metadata so it can be reviewed later. This forces a paper trail.
//
// SECURITY FIX (audit C4): swapped requireRole("ADMIN") (JWT-only) for
// requireFreshRole("ADMIN") so a downgraded/suspended admin's stale JWT
// is rejected immediately rather than passing for up to 7 days.
const VerifySchema = z.object({
  reason: z.string().min(10).max(500),
  externalRef: z.string().max(200).optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // H6 (audit Sprint 3): sentinel for a concurrent status change between our
  // read and our write — caught below and surfaced as a 409, not a 500.
  class StatusChangedError extends Error {}

  try {
    // Money-movement: require the granular `payments:verify` staff
    // permission (FINANCE role + SUPER_ADMIN, like `payments:refund`) on
    // top of the fresh-DB admin check + 2FA gate requirePermission()
    // performs. Previously any ADMIN could verify payments.
    const { session } = await requirePermission("payments:verify");

    const { id } = await params;

    // Parse + validate the body — reason is MANDATORY (audit C7).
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

    const consultation = await prisma.consultation.findUnique({
      where: { id },
      include: { payment: true },
    });

    if (!consultation) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    // Idempotent: already past REQUESTED → succeed silently
    if (consultation.status !== "REQUESTED") {
      return NextResponse.json({ ok: true, consultationId: id, status: consultation.status });
    }

    // Mark payment as PAID + advance consultation to PAID in a single
    // atomic transaction — if either fails, both roll back (no half-state).
    // The mandatory `reason` is captured in the audit log.
    //
    // H6 (audit Sprint 3): both writes now carry ATOMIC status preconditions
    // (updateMany WHERE). The earlier REQUESTED check is advisory — two
    // admins clicking "verify" simultaneously used to double-advance the
    // consultation; now only the first request succeeds and the second
    // gets a clean 409.
    try {
      await prisma.$transaction(async (tx) => {
        const paymentUpdated = await tx.payment.updateMany({
          where: { id: consultation.paymentId ?? "__none__", status: "PENDING" },
          data: { status: "PAID" },
        });
        const consultationUpdated = await tx.consultation.updateMany({
          where: { id, status: "REQUESTED" },
          data: { status: "PAID" },
        });
        if (paymentUpdated.count === 0 || consultationUpdated.count === 0) {
          throw new StatusChangedError();
        }
        await tx.auditLog.create({
          data: {
            actorId: session.id,
            action: "consultation.payment_verified",
            entity: "Consultation",
            entityId: id,
            metadata: {
              previousStatus: "REQUESTED",
              newStatus: "PAID",
              // Manual reconciliation paper trail — audit C7.
              reconciliationMethod: "manual_admin_verification",
              reconciliationReason: body.reason,
              externalRef: body.externalRef ?? null,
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

    return NextResponse.json({ ok: true, consultationId: id, status: "PAID" });
  } catch (e: unknown) {
    return handleApiError("admin:consultations:verify-payment", e);
  }
}

// Reject GET explicitly — admin must POST
export async function GET() {
  return NextResponse.json({ error: "method_not_allowed" }, { status: 405 });
}
