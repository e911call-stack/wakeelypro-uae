import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

/**
 * Admin payments — server-side queries + refund flow.
 *
 * SECURITY:
 *   - All reads use plain `prisma.payment.*` (no user-scoping needed —
 *     admin-only). Authorization is enforced at the route layer via
 *     requirePermission("payments:read" | "payments:refund").
 *   - The refund function uses a serialized transaction with row-level
 *     locking (SELECT ... FOR UPDATE) so two concurrent refund requests
 *     can't both succeed. See `refundPayment()` for details.
 *
 * MONEY MODEL:
 *   - Payment.amount is in AED fils (1 AED = 100 fils) per the schema.
 *   - Refunds are NOT partial — we refund the full amount. Partial refunds
 *     would require a new `Refund` table to track multiple refunds per
 *     payment; that's a Phase 10.1 enhancement if needed.
 */

export interface AdminPaymentDetail {
  id: string;
  amount: number;       // AED fils
  currency: string;
  status: string;       // PENDING | PAID | FAILED | REFUNDED
  kind: string;         // single_report | monthly_sub | lawyer_sub | consultation
  paymentRef: string | null;
  externalId: string | null;
  invoiceUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
  // Linked user
  userId: string;
  userName: string | null;
  userEmail: string | null;
  userPhone: string | null;
  // Linked consultation (if any)
  consultationId: string | null;
  consultationStatus: string | null;
  consultationQuestion: string | null;
  // Linked appointment (if any)
  appointmentId: string | null;
  appointmentStartAt: Date | null;
  appointmentStatus: string | null;
  // Linked analysis (via consultation)
  analysisDocumentTitle: string | null;
  // Audit trail for this payment (most recent first)
  auditLogs: Array<{
    id: string;
    action: string;
    reasonCode: string | null;
    actorName: string | null;
    createdAt: Date;
    before: unknown;
    after: unknown;
  }>;
}

/**
 * Get a single payment with all related entities + audit history.
 * Returns null if not found.
 */
export async function getAdminPaymentById(id: string): Promise<AdminPaymentDetail | null> {
  const payment = await prisma.payment.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, name: true, email: true, phone: true } },
      consultation: {
        select: {
          id: true,
          status: true,
          question: true,
          analysis: { select: { documentTitle: true } },
        },
      },
      appointment: {
        select: {
          id: true,
          startAt: true,
          status: true,
        },
      },
    },
  });
  if (!payment) return null;

  // Fetch audit logs for this payment (most recent first, last 20).
  // entityId is a string column so we filter by it directly.
  const auditLogs = await prisma.auditLog.findMany({
    where: { entity: "Payment", entityId: id },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: {
      id: true,
      action: true,
      reasonCode: true,
      actorId: true,
      createdAt: true,
      before: true,
      after: true,
    },
  });

  // Resolve actor names in parallel (best-effort — null if user was deleted).
  const actorIds = [...new Set(auditLogs.map((l) => l.actorId).filter((x): x is string => !!x))];
  const actors = actorIds.length > 0
    ? await prisma.user.findMany({
        where: { id: { in: actorIds } },
        select: { id: true, name: true },
      })
    : [];
  const actorMap = new Map(actors.map((a) => [a.id, a.name]));

  return {
    id: payment.id,
    amount: payment.amount,
    currency: payment.currency,
    status: payment.status,
    kind: payment.kind,
    paymentRef: payment.paymentRef,
    externalId: payment.externalId,
    invoiceUrl: payment.invoiceUrl,
    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt,
    userId: payment.user.id,
    userName: payment.user.name,
    userEmail: payment.user.email,
    userPhone: payment.user.phone,
    consultationId: payment.consultation?.id ?? null,
    consultationStatus: payment.consultation?.status ?? null,
    consultationQuestion: payment.consultation?.question ?? null,
    appointmentId: payment.appointment?.id ?? null,
    appointmentStartAt: payment.appointment?.startAt ?? null,
    appointmentStatus: payment.appointment?.status ?? null,
    analysisDocumentTitle: payment.consultation?.analysis?.documentTitle ?? null,
    auditLogs: auditLogs.map((l) => ({
      id: l.id,
      action: l.action,
      reasonCode: l.reasonCode,
      actorName: l.actorId ? actorMap.get(l.actorId) ?? null : null,
      createdAt: l.createdAt,
      before: l.before,
      after: l.after,
    })),
  };
}

/**
 * List payments with optional filters. Used by the admin payments list page.
 */
export async function getAdminPayments(filters: {
  status?: "PAID" | "PENDING" | "REFUND_PENDING" | "REFUNDED" | "FAILED";
  search?: string;       // paymentRef or user email/name
  page?: number;
  pageSize?: number;
}): Promise<{
  payments: Array<{
    id: string;
    amount: number;
    currency: string;
    status: string;
    kind: string;
    paymentRef: string | null;
    createdAt: Date;
    userName: string | null;
    userEmail: string | null;
  }>;
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}> {
  const page = Math.max(filters.page ?? 1, 1);
  const pageSize = Math.min(filters.pageSize ?? 20, 100);
  const skip = (page - 1) * pageSize;

  const where: Prisma.PaymentWhereInput = {};
  if (filters.status) where.status = filters.status;
  if (filters.search) {
    where.OR = [
      { paymentRef: { contains: filters.search, mode: "insensitive" } },
      { user: { name: { contains: filters.search, mode: "insensitive" } } },
      { user: { email: { contains: filters.search, mode: "insensitive" } } },
    ];
  }

  const [rows, total] = await Promise.all([
    prisma.payment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: pageSize,
      include: {
        user: { select: { name: true, email: true } },
      },
    }),
    prisma.payment.count({ where }),
  ]);

  return {
    payments: rows.map((p) => ({
      id: p.id,
      amount: p.amount,
      currency: p.currency,
      status: p.status,
      kind: p.kind,
      paymentRef: p.paymentRef,
      createdAt: p.createdAt,
      userName: p.user?.name ?? null,
      userEmail: p.user?.email ?? null,
    })),
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}

// ─── Refund flow ────────────────────────────────────────────────────────────

export type RefundOutcome =
  | { ok: true; paymentId: string; amountFils: number; appointmentCancelled: boolean }
  | { ok: false; error: "not_found" | "not_refundable" | "already_refunded" | "gateway_error" | "internal"; message: string };

/**
 * Refund a payment — idempotent, atomic, audited.
 *
 * CRITICAL: This function uses a SERIALIZABLE transaction with an explicit
 * row lock on the Payment row so that two concurrent refund requests for
 * the same payment can't both succeed. Without the lock, both could read
 * status="PAID", both could pass the guard, and both could write
 * status="REFUNDED" — resulting in a double-refund.
 *
 * Flow:
 *   1. BEGIN SERIALIZABLE transaction.
 *   2. SELECT ... FOR UPDATE on the Payment row (via Prisma's $queryRaw).
 *   3. Check status === "PAID". If not, abort with the appropriate error.
 *   4. Mark status = "REFUNDED" + record refundedAt via the audit log.
 *   5. Call the Payment refund endpoint (if configured). If the gateway call
 *      fails AFTER we've marked the row refunded, we DON'T roll back —
 *      the row is the source of truth, and the ops team can manually
 *      reconcile with the gateway. (Rolling back would leave the row
 *      in PAID state, allowing a duplicate refund attempt later.)
 *   6. Write an audit log entry with before/after state + reasonCode + IP.
 *
 * @param paymentId - The Payment.id to refund.
 * @param actorId - The admin user ID performing the refund.
 * @param reason - Required reason for the refund (audited).
 * @param ip - Client IP for the audit log.
 * @param userAgent - Client User-Agent for the audit log.
 */
export async function refundPayment(input: {
  paymentId: string;
  actorId: string;
  reason: string;
  ip?: string;
  userAgent?: string;
}): Promise<RefundOutcome> {
  const { paymentId, actorId, reason, ip, userAgent } = input;

  if (!reason.trim()) {
    return { ok: false, error: "internal", message: "Reason is required." };
  }

  try {
    return await prisma.$transaction(
      async (tx) => {
        // 1. Lock the row + read current state. SELECT ... FOR UPDATE
        //    prevents concurrent transactions from reading the same row
        //    until this transaction commits or rolls back.
        const rows = await tx.$queryRaw<
          Array<{ id: string; status: string; amount: number; currency: string; paymentRef: string | null }>
        >`
          SELECT "id", "status", "amount", "currency", "paymentRef"
          FROM "Payment"
          WHERE "id" = ${paymentId}
          FOR UPDATE
        `;
        if (rows.length === 0) {
          return { ok: false, error: "not_found", message: "Payment not found." } as RefundOutcome;
        }
        const payment = rows[0];

        // 2. Idempotency guard — only PAID or REFUND_PENDING payments can be
        //    refunded. REFUND_PENDING is what the cancel flows set when a
        //    paid booking is cancelled; this action is the ops step that
        //    closes it out once the money has actually been returned.
        if (payment.status === "REFUNDED") {
          return {
            ok: false,
            error: "already_refunded",
            message: "This payment has already been refunded. No action taken.",
          } as RefundOutcome;
        }
        if (payment.status !== "PAID" && payment.status !== "REFUND_PENDING") {
          return {
            ok: false,
            error: "not_refundable",
            message: `Cannot refund a payment with status '${payment.status}'. Only PAID or REFUND_PENDING payments can be refunded.`,
          } as RefundOutcome;
        }

        // 3. Mark as REFUNDED. The audit log captures the before/after.
        await tx.payment.update({
          where: { id: paymentId },
          data: { status: "REFUNDED" },
        });

        // 3b. A refunded payment must not leave a live booking behind: the
        // client got their money back, so the lawyer must not keep (and
        // show up for) the appointment. Cancel the linked appointment if it
        // is still in an active state — COMPLETED / NO_SHOW / already
        // CANCELLED are terminal history and are left untouched. This runs
        // in the same transaction, so payment and appointment can never
        // disagree.
        const cancelledAppointments = await tx.appointment.updateMany({
          where: {
            paymentId,
            status: { in: ["PENDING_PAYMENT", "PAID", "CONFIRMED", "IN_PROGRESS"] },
          },
          data: { status: "CANCELLED", cancelledAt: new Date() },
        });
        const appointmentCancelled = cancelledAppointments.count > 0;
        if (appointmentCancelled) {
          await tx.auditLog.create({
            data: {
              actorId,
              action: "appointment.cancelled",
              entity: "Payment",
              entityId: paymentId,
              reasonCode: "payment_refunded",
              after: { appointmentStatus: "CANCELLED", reason } as unknown as Prisma.InputJsonValue,
              ipAddress: ip ?? null,
              userAgent: userAgent ?? null,
              metadata: { paymentId, reason } as unknown as Prisma.InputJsonValue,
            },
          });
        }

        // 4. Audit log entry — captures who refunded what, when, and why.
        //    Stored on the AuditLog table with entity="Payment", entityId=paymentId.
        await tx.auditLog.create({
          data: {
            actorId,
            action: "payment.refunded",
            entity: "Payment",
            entityId: paymentId,
            reasonCode: "manual_refund",
            before: { status: payment.status, amount: payment.amount } as unknown as Prisma.InputJsonValue,
            after: { status: "REFUNDED", amount: payment.amount, reason } as unknown as Prisma.InputJsonValue,
            ipAddress: ip ?? null,
            userAgent: userAgent ?? null,
            metadata: {
              reason,
              amountFils: payment.amount,
              currency: payment.currency,
              paymentRef: payment.paymentRef,
            } as unknown as Prisma.InputJsonValue,
          },
        });

        // 5. Best-effort gateway call. If this fails, the payment is already
        //    marked REFUNDED in our DB — the ops team will need to manually
        //    reconcile with Payment. We log the gateway error to the audit log
        //    as a separate entry so it's visible in the payment's history.
        //    We do NOT roll back the DB update because that would allow a
        //    retry to double-refund.
        //    (Gateway integration is deferred until Payment exposes a refund API.
        //    For now, refunds are recorded as "manual_refund" in the audit
        //    log and the ops team processes them externally.)
        try {
          await callPaymentRefundGateway(paymentId, payment.paymentRef, payment.amount);
        } catch (gatewayErr) {
          // Log the gateway failure as a separate audit entry so it's
          // visible in the payment's audit trail. The DB state is still
          // REFUNDED (source of truth).
          await tx.auditLog.create({
            data: {
              actorId,
              action: "payment.refund_gateway_warning",
              entity: "Payment",
              entityId: paymentId,
              reasonCode: "gateway_call_failed_manual_reconciliation_required",
              metadata: {
                error: gatewayErr instanceof Error ? gatewayErr.message : String(gatewayErr),
                note: "Payment marked REFUNDED in DB but gateway call failed. Manual reconciliation required.",
              } as unknown as Prisma.InputJsonValue,
              ipAddress: ip ?? null,
              userAgent: userAgent ?? null,
            },
          });
        }

        return {
          ok: true,
          paymentId,
          amountFils: payment.amount,
          appointmentCancelled,
        } as RefundOutcome;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        timeout: 10_000, // 10s — refunds should be fast
      },
    );
  } catch (e: unknown) {
    // P2034 = serialization failure (concurrent transaction modified the row).
    // This is expected when two admins click "Refund" at the same time —
    // one wins, the other gets this error. We translate it to a friendly
    // "already_refunded" message since the most common cause is the other
    // refund succeeding first.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2034") {
      return {
        ok: false,
        error: "already_refunded",
        message: "This payment was refunded by another admin just now. Refresh the page.",
      };
    }
    return {
      ok: false,
      error: "internal",
      message: e instanceof Error ? e.message : "Unknown error",
    };
  }
}

/**
 * Call the Payment refund endpoint.
 *
 * TODO: Payment doesn't currently expose a public refund API for merchants.
 * When they do, this function should POST to their refund endpoint with
 * the original paymentRef + amount. For now, refunds are recorded in the DB
 * only, and the ops team processes them externally via the Payment dashboard.
 *
 * This function is intentionally a no-op (resolves successfully) so the
 * refund flow completes without a real gateway call. The audit log
 * captures the fact that no gateway call was made.
 */
async function callPaymentRefundGateway(
  _paymentId: string,
  _paymentRef: string | null,
  _amountFils: number,
): Promise<void> {
  // No-op until Payment exposes a refund API.
  // To enable: POST to https://api.payment.jo/v1/refunds with the paymentRef.
  // Return early so the DB refund isn't blocked.
  return;
}
