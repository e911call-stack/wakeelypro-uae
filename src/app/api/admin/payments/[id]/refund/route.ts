import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/session-server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { refundPayment } from "@/lib/admin/payments";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";

const Schema = z.object({
  reason: z.string().min(5, "reason_too_short").max(500, "reason_too_long"),
});

function getClientIp(req: Request): string | undefined {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim() || undefined;
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim() || undefined;
  return undefined;
}

/**
 * POST /api/admin/payments/[id]/refund
 *
 * Refund a PAID payment. Idempotent — if the payment is already REFUNDED,
 * returns 409 with a friendly message. Atomic — uses a SERIALIZABLE
 * transaction with row-level locking so two concurrent refund requests
 * can't both succeed.
 *
 * Requires the `payments:refund` permission (FINANCE role + SUPER_ADMIN).
 *
 * Body: { reason: string }
 *   - reason is required (5-500 chars), audited, and shown in the payment's
 *     audit trail so the ops team knows why each refund was issued.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { session } = await requirePermission("payments:refund");
    // Refunds are irreversible and dangerous — extra-strict rate limit.
    const denied = await enforceRateLimit(req, { bucket: "admin-refund", identity: session.id, perMinute: 3, perHour: 15 });
    if (denied) return denied;
    const { id: paymentId } = await params;

    const body = await req.json();
    const parsed = Schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "invalid_request" },
        { status: 400 },
      );
    }

    const outcome = await refundPayment({
      paymentId,
      actorId: session.id,
      reason: parsed.data.reason,
      ip: getClientIp(req),
      userAgent: req.headers.get("user-agent") ?? undefined,
    });

    if (outcome.ok) {
      return NextResponse.json({
        ok: true,
        paymentId: outcome.paymentId,
        amountFils: outcome.amountFils,
        // The linked appointment (if any) was cancelled in the same
        // transaction as the refund — surface it so the UI can say so.
        appointmentCancelled: outcome.appointmentCancelled,
      });
    }

    // Map internal error to HTTP status + user-facing message.
    const statusMap: Record<string, number> = {
      not_found: 404,
      not_refundable: 409,
      already_refunded: 409,
      gateway_error: 502,
      internal: 500,
    };
    return NextResponse.json(
      { error: outcome.error, message: outcome.message },
      { status: statusMap[outcome.error] ?? 500 },
    );
  } catch (e: unknown) {
    return handleApiError("admin:payment-refund", e);
  }
}
