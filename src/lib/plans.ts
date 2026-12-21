import "server-only";
import { prisma } from "./db";

// ── Single source of truth for consumer plan limits ──
// Prices match src/app/pricing/page.tsx.
// Lawyer tiers are display-only (no analyze enforcement).

export type PlanId = "free" | "single" | "monthly" | "lawyer_basic" | "lawyer_pro";

export interface PlanConfig {
  priceAed: number;
  /** Max analyses per rolling 30-day window. null = unlimited. */
  maxAnalysesPerMonth: number | null;
  /** Max analyses over the account lifetime (for one-time packs). null = unlimited. */
  maxAnalysesTotal: number | null;
}

export const PLANS: Record<PlanId, PlanConfig> = {
  free:        { priceAed: 0,     maxAnalysesPerMonth: 3,  maxAnalysesTotal: null },
  single:      { priceAed: 14.99, maxAnalysesPerMonth: 1,  maxAnalysesTotal: 1 },
  monthly:     { priceAed: 29.99, maxAnalysesPerMonth: 10, maxAnalysesTotal: null },
  lawyer_basic:{ priceAed: 149,   maxAnalysesPerMonth: null, maxAnalysesTotal: null },
  lawyer_pro:  { priceAed: 299,   maxAnalysesPerMonth: null, maxAnalysesTotal: null },
};

export interface Entitlement {
  planId: PlanId;
  used: number;
  limit: number | null; // null = unlimited
}

/**
 * Resolve a user's effective plan for analysis enforcement.
 *
 * Priority:
 * 1. Most recent PAID Payment with kind in (single_report, monthly_sub) — future
 *    when Payment subscription checkout is built.
 * 2. Last Analysis.plan on file (adopted at analysis-creation time).
 * 3. Default → "free".
 *
 * Count is analyses created in the rolling 30-day window.
 *
 * NOTE: callers that need to enforce the limit MUST use
 * `consumeAnalysisEntitlement()` below — it performs the count + insert
 * atomically inside a transaction. Calling this function THEN inserting
 * separately creates a TOCTOU race (two concurrent requests can both pass
 * `used < limit`).
 */
export async function getUserAnalyzeEntitlement(userId: string): Promise<Entitlement> {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [used, lastAnalysis, activePayment] = await Promise.all([
    prisma.analysis.count({
      where: { userId, createdAt: { gte: thirtyDaysAgo } },
    }),
    prisma.analysis.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: { plan: true },
    }),
    prisma.payment.findFirst({
      where: {
        userId,
        kind: { in: ["single_report", "monthly_sub"] },
        status: "PAID",
      },
      orderBy: { createdAt: "desc" },
      select: { kind: true },
    }),
  ]);

  // Active paid subscription overrides everything
  if (activePayment) {
    const planId = activePayment.kind === "monthly_sub" ? "monthly" as PlanId : "single" as PlanId;
    const cfg = PLANS[planId];
    return { planId, used, limit: cfg.maxAnalysesPerMonth ?? cfg.maxAnalysesTotal ?? null };
  }

  // Fall back to last analysis plan, then free
  const planId: PlanId = (lastAnalysis?.plan as PlanId) ?? "free";
  const cfg = PLANS[planId];
  const limit = cfg.maxAnalysesPerMonth ?? cfg.maxAnalysesTotal ?? null;
  return { planId, used, limit };
}

/**
 * ATOMIC plan-limit enforcement.
 *
 * Counts the user's analyses from the last 30 days and inserts a new one
 * inside the SAME transaction. If `used >= limit`, the transaction rolls
 * back (no insert) and we return `{ allowed: false }`.
 *
 * This closes the TOCTOU race where two concurrent /api/analyze requests
 * both called getUserAnalyzeEntitlement, both saw `used < limit`, and both
 * proceeded to insert — exceeding the limit by 1.
 *
 * Caller still has to do the actual analysis generation + Document insert
 * AFTER this function returns `{ allowed: true, analysisId }` — but the
 * COUNT-then-INSERT race is closed: the count is locked-in via the
 * transaction, and the analysis row is created in a "PENDING" state
 * (`reviewStatus = "PENDING"` matches what the analyze route expects).
 *
 * If the caller's later work fails, the analysis row stays in the DB with
 * minimal content (just the id, userId, documentId, plan, timestamps) and
 * is treated as "used" against the limit. This is the conservative
 * trade-off: a failed analysis still counts toward your quota, which
 * prevents abusers from generating infinite analyses by sabotaging the
 * post-insert step.
 */
export async function consumeAnalysisEntitlement(
  userId: string,
  documentId: string,
  documentType: string,
  documentTitle: string,
  /**
   * Caller-provided analysis ID. /api/analyze generates a cuid on the client
   * and uses it as the Analysis primary key (so the client can poll the
   * analysis status before the response is even returned). If omitted, we
   * generate one server-side (used by tests and future callers).
   */
  analysisId?: string,
): Promise<
  | { allowed: true; analysisId: string; planId: PlanId; used: number; limit: number | null }
  | { allowed: false; planId: PlanId; used: number; limit: number | null }
> {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  // Run the count + insert in a transaction with SERIALIZABLE isolation
  // so concurrent calls can't both pass the limit check.
  return await prisma.$transaction(async (tx) => {
    // 1. Resolve plan (same logic as getUserAnalyzeEntitlement but on tx).
    const [used, lastAnalysis, activePayment] = await Promise.all([
      tx.analysis.count({
        where: { userId, createdAt: { gte: thirtyDaysAgo } },
      }),
      tx.analysis.findFirst({
        where: { userId },
        orderBy: { createdAt: "desc" },
        select: { plan: true },
      }),
      tx.payment.findFirst({
        where: {
          userId,
          kind: { in: ["single_report", "monthly_sub"] },
          status: "PAID",
        },
        orderBy: { createdAt: "desc" },
        select: { kind: true },
      }),
    ]);

    let planId: PlanId;
    if (activePayment) {
      planId = activePayment.kind === "monthly_sub" ? "monthly" : "single";
    } else {
      planId = (lastAnalysis?.plan as PlanId) ?? "free";
    }
    const cfg = PLANS[planId];
    const limit = cfg.maxAnalysesPerMonth ?? cfg.maxAnalysesTotal ?? null;

    // 2. Enforce limit.
    if (limit !== null && used >= limit) {
      return { allowed: false, planId, used, limit } as const;
    }

    // 3. Insert the analysis row atomically — counts as "used" immediately.
    // Use the caller-provided id (client cuid) when available so the client
    // can poll the analysis status using the id it generated. Fall back to
    // a server-generated id for non-route callers (tests, scripts).
    const finalAnalysisId = analysisId ?? `an_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    await tx.analysis.create({
      data: {
        id: finalAnalysisId,
        documentId,
        userId,
        documentType: documentType as any,
        documentTitle,
        summary: "",
        rights: [],
        obligations: [],
        risks: [],
        lawyerScore: "MEDIUM",
        lawyerReason: "",
        nextSteps: [],
        sources: [],
        sourceIds: [],
        confidenceScore: 0,
        plan: planId,
        reviewStatus: "PENDING",
        rawResponse: { pending: true, createdAt: new Date().toISOString() },
      },
    });

    return { allowed: true, analysisId: finalAnalysisId, planId, used, limit } as const;
  }, {
    // SERIALIZABLE is the strongest isolation level — concurrent transactions
    // behave as if they ran one at a time. Performance is fine for this
    // single-row-insert pattern.
    isolationLevel: "Serializable",
  });
}
