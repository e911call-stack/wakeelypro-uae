import "server-only";
import { prisma } from "@/lib/db";

/**
 * Attorney finance — server-side, scoped queries.
 *
 * CRITICAL SECURITY NOTE:
 *   Every query in this module is scoped to `lawyerId`. We NEVER trust a
 *   client-supplied lawyerId. The caller is `requireLawyer()` which resolves
 *   the lawyerId from the session + DB, so an attorney can only ever see
 *   their own earnings.
 *
 * Money model:
 *   - `Payment.amount` is in AED fils (1 AED = 100 fils) — see
 *     `formatAed()` in src/lib/admin/metrics.ts.
 *   - "Net earnings" = sum of PAID payments linked to this attorney's
 *     consultations + appointments, minus REFUNDED payments.
 *   - "Pending" = PENDING payments (Citizen initiated, awaiting confirmation
 *     from Payment webhook).
 *   - "Refunded" = REFUNDED payments (already counted in gross then deducted).
 *
 * Why we filter by Payment.kind:
 *   Payments can be 'single_report', 'monthly_sub', 'lawyer_sub', or
 *   'consultation'. Only 'consultation' payments are attorney earnings — the
 *   others are platform fees the lawyer never receives.
 */

export interface AttorneyFinanceSummary {
  /** Sum of PAID consultation + appointment payments for this lawyer (in fils). */
  grossEarnedFils: number;
  /** Sum of REFUNDED payments (already netted out of grossEarnedFils). */
  refundedFils: number;
  /** Net = gross - refunded (in fils). */
  netEarnedFils: number;
  /** PENDING payments — awaiting gateway confirmation. */
  pendingFils: number;
  /** Failed payments (gateway declined). */
  failedFils: number;
  /** Counts. */
  paidCount: number;
  pendingCount: number;
  refundedCount: number;
  failedCount: number;
  /** This lawyer's hourly rate (AED/hour, integer). */
  hourlyRateAed: number;
  /** Last 6 months breakdown for the chart. */
  monthly: Array<{
    month: string;       // "2026-09" ISO month key
    label: string;        // localized label e.g. "Sep 2026"
    grossFils: number;
    refundedFils: number;
    netFils: number;
    count: number;
  }>;
  /** Recent transactions (last 5) for the dashboard card. */
  recent: Array<AttorneyPaymentRow>;
}

export interface AttorneyPaymentRow {
  id: string;
  amountFils: number;
  currency: string;
  status: string;
  kind: string;
  paymentRef: string | null;
  createdAt: string;       // ISO
  // Linked entity for context
  consultationId: string | null;
  appointmentId: string | null;
  clientName: string | null;
  documentTitle: string | null;   // for consultations
  appointmentStartAt: string | null;  // for appointments
}

/**
 * Get a full finance summary scoped to `lawyerId`.
 *
 * Runs 5 aggregate queries in parallel — fast even on a lawyer with thousands
 * of historical payments.
 */
export async function getAttorneyFinanceSummary(lawyerId: string): Promise<AttorneyFinanceSummary> {
  // The "where" clause that scopes every payment to this lawyer.
  // We accept payments linked via either Consultation.lawyerId OR
  // Appointment.lawyerProfileId.
  //
  // We filter kind='consultation' for consultation-linked payments so we don't
  // double-count single_report fees the citizen paid to the platform (not to
  // the lawyer). For appointments, the kind is also 'consultation' per the
  // current convention (the appointment booking fee is the consultation fee
  // paid up-front) — if a future migration introduces kind='appointment', this
  // filter still works because we OR the relations.
  const whereLawyer = {
    OR: [
      {
        kind: "consultation",
        consultation: { lawyerId },
      },
      {
        appointment: { lawyerProfileId: lawyerId },
      },
    ],
  };

  const [
    grossAgg,
    refundedAgg,
    pendingAgg,
    failedAgg,
    paidCount,
    pendingCount,
    refundedCount,
    failedCount,
    lawyerProfile,
    recentPayments,
    monthlyAgg,
  ] = await Promise.all([
    // Gross = everything that was ever paid, including payments later refunded.
    // Refunded = the part of that gross which was given back. Net = gross - refunded.
    // A refunded payment moves to status REFUNDED, so gross must include it or the
    // subtraction would remove money that was never counted.
    prisma.payment.aggregate({
      _sum: { amount: true },
      where: { ...whereLawyer, status: { in: ["PAID", "REFUNDED"] } },
    }),
    prisma.payment.aggregate({
      _sum: { amount: true },
      where: { ...whereLawyer, status: "REFUNDED" },
    }),
    prisma.payment.aggregate({
      _sum: { amount: true },
      where: { ...whereLawyer, status: "PENDING" },
    }),
    prisma.payment.aggregate({
      _sum: { amount: true },
      where: { ...whereLawyer, status: "FAILED" },
    }),
    prisma.payment.count({ where: { ...whereLawyer, status: "PAID" } }),
    prisma.payment.count({ where: { ...whereLawyer, status: "PENDING" } }),
    prisma.payment.count({ where: { ...whereLawyer, status: "REFUNDED" } }),
    prisma.payment.count({ where: { ...whereLawyer, status: "FAILED" } }),
    prisma.lawyerProfile.findUnique({
      where: { id: lawyerId },
      select: { hourlyRate: true },
    }),
    prisma.payment.findMany({
      where: whereLawyer,
      orderBy: { createdAt: "desc" },
      take: 5,
      include: {
        consultation: {
          select: {
            id: true,
            lawyerId: true,
            user: { select: { name: true } },
            analysis: { select: { documentTitle: true } },
          },
        },
        appointment: {
          select: {
            id: true,
            lawyerProfileId: true,
            startAt: true,
            clientUser: { select: { name: true } },
          },
        },
      },
    }),
    // Monthly breakdown — Postgres `date_trunc` via Prisma `$queryRaw`.
    // Returns one row per ISO month for the last 6 months.
    prisma.$queryRaw<
      Array<{ month: string; gross: bigint; refunded: bigint; count: bigint }>
    >`
      SELECT
        TO_CHAR(DATE_TRUNC('month', "Payment"."createdAt"), 'YYYY-MM') AS month,
        COALESCE(SUM(CASE WHEN "Payment"."status" IN ('PAID', 'REFUNDED') THEN "Payment"."amount" ELSE 0 END), 0) AS gross,
        COALESCE(SUM(CASE WHEN "Payment"."status" = 'REFUNDED' THEN "Payment"."amount" ELSE 0 END), 0) AS refunded,
        COUNT(*) AS count
      FROM "Payment"
      LEFT JOIN "Consultation" ON "Consultation"."paymentId" = "Payment"."id"
      LEFT JOIN "Appointment"  ON "Appointment"."paymentId"  = "Payment"."id"
      WHERE
        "Payment"."createdAt" >= NOW() - INTERVAL '6 months'
        AND (
          ("Payment"."kind" = 'consultation' AND "Consultation"."lawyerId" = ${lawyerId})
          OR ("Appointment"."lawyerProfileId" = ${lawyerId})
        )
      GROUP BY DATE_TRUNC('month', "Payment"."createdAt")
      ORDER BY month DESC
      LIMIT 6
    `,
  ]);

  const grossEarnedFils = grossAgg._sum.amount ?? 0;
  const refundedFils = refundedAgg._sum.amount ?? 0;
  const pendingFils = pendingAgg._sum.amount ?? 0;
  const failedFils = failedAgg._sum.amount ?? 0;

  const monthly = monthlyAgg.map((row) => {
    const gross = Number(row.gross);
    const refunded = Number(row.refunded);
    return {
      month: row.month,
      label: formatMonthLabel(row.month),
      grossFils: gross,
      refundedFils: refunded,
      netFils: gross - refunded,
      count: Number(row.count),
    };
  });

  const recent: AttorneyPaymentRow[] = recentPayments.map((p) =>
    paymentToRow(p),
  );

  return {
    grossEarnedFils,
    refundedFils,
    netEarnedFils: grossEarnedFils - refundedFils,
    pendingFils,
    failedFils,
    paidCount,
    pendingCount,
    refundedCount,
    failedCount,
    hourlyRateAed: lawyerProfile?.hourlyRate ?? 0,
    monthly,
    recent,
  };
}

/**
 * Get a paginated list of payments for the attorney, with optional status filter.
 */
export async function getAttorneyPayments(
  lawyerId: string,
  options: {
    status?: "PAID" | "PENDING" | "REFUND_PENDING" | "REFUNDED" | "FAILED";
    page?: number;
    pageSize?: number;
  } = {},
): Promise<{
  payments: AttorneyPaymentRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}> {
  const page = Math.max(options.page ?? 1, 1);
  const pageSize = Math.min(options.pageSize ?? 20, 100);
  const skip = (page - 1) * pageSize;

  const whereLawyer = {
    OR: [
      { kind: "consultation", consultation: { lawyerId } },
      { appointment: { lawyerProfileId: lawyerId } },
    ],
  };
  const where =
    options.status !== undefined
      ? { ...whereLawyer, status: options.status }
      : whereLawyer;

  const [rows, total] = await Promise.all([
    prisma.payment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: pageSize,
      include: {
        consultation: {
          select: {
            id: true,
            lawyerId: true,
            user: { select: { name: true } },
            analysis: { select: { documentTitle: true } },
          },
        },
        appointment: {
          select: {
            id: true,
            lawyerProfileId: true,
            startAt: true,
            clientUser: { select: { name: true } },
          },
        },
      },
    }),
    prisma.payment.count({ where }),
  ]);

  return {
    payments: rows.map(paymentToRow),
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

// Cast Prisma's `Payment & { consultation, appointment }` (with nullable
// relations) into the flat `AttorneyPaymentRow` shape the API returns.
type PaymentWithRelations = {
  id: string;
  amount: number;
  currency: string;
  status: string;
  kind: string;
  paymentRef: string | null;
  createdAt: Date;
  consultation: {
    id: string;
    lawyerId: string | null;
    user: { name: string | null } | null;
    analysis: { documentTitle: string | null } | null;
  } | null;
  appointment: {
    id: string;
    lawyerProfileId: string;
    startAt: Date;
    clientUser: { name: string | null } | null;
  } | null;
};

function paymentToRow(p: PaymentWithRelations): AttorneyPaymentRow {
  const fromConsultation = p.consultation
    ? {
        consultationId: p.consultation.id,
        appointmentId: null,
        clientName: p.consultation.user?.name ?? null,
        documentTitle: p.consultation.analysis?.documentTitle ?? null,
        appointmentStartAt: null,
      }
    : null;

  const fromAppointment = p.appointment
    ? {
        consultationId: null,
        appointmentId: p.appointment.id,
        clientName: p.appointment.clientUser?.name ?? null,
        documentTitle: null,
        appointmentStartAt: p.appointment.startAt.toISOString(),
      }
    : null;

  return {
    id: p.id,
    amountFils: p.amount,
    currency: p.currency,
    status: p.status,
    kind: p.kind,
    paymentRef: p.paymentRef,
    createdAt: p.createdAt.toISOString(),
    ...(fromConsultation ?? fromAppointment ?? {
      consultationId: null,
      appointmentId: null,
      clientName: null,
      documentTitle: null,
      appointmentStartAt: null,
    }),
  };
}

/**
 * Format an ISO month key "2026-09" into a localized label "Sep 2026".
 */
function formatMonthLabel(isoMonth: string): string {
  const [year, month] = isoMonth.split("-");
  const monthNum = parseInt(month, 10);
  if (!year || !monthNum) return isoMonth;
  const date = new Date(parseInt(year, 10), monthNum - 1, 1);
  return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}
