import "server-only";
import { prisma } from "@/lib/db";

/**
 * Admin Command Center metrics. Every count is a real DB query.
 *
 * All queries run in parallel via Promise.all — no N+1, no client-side
 * aggregation, no caching (the dashboard is force-dynamic).
 *
 * Empty database = honest empty state (all zeros). No mock data.
 */
export interface AdminMetrics {
  users: {
    total: number;
    citizens: number;
    lawyers: number;
    admins: number;
    verified: number;
    /** Registered in the last 7 days */
    newThisWeek: number;
  };
  lawyers: {
    total: number;
    verified: number;
    /** Verified=false → awaiting verification */
    pendingVerification: number;
    available: number;
  };
  cases: {
    total: number;
    active: number;
    /** status = 'new_matter' or 'intake' — barely started */
    newOrIntake: number;
    /** No activity in 30 days */
    stale30d: number;
    resolved: number;
    closed: number;
  };
  analysis: {
    total: number;
    pendingReview: number;
    approved: number;
    rejected: number;
    flagged: number;
  };
  documents: {
    total: number;
    pending: number;
    processed: number;
    failed: number;
    reviewed: number;
  };
  appointments: {
    total: number;
    /** status = 'PENDING_PAYMENT' — needs intervention */
    pendingPayment: number;
    confirmed: number;
    completed: number;
    cancelled: number;
    noShow: number;
  };
  consultations: {
    total: number;
    requested: number;
    paid: number;
    assigned: number;
    completed: number;
  };
  payments: {
    total: number;
    paid: number;
    pending: number;
    failed: number;
    refunded: number;
    /** Sum of PAID payment amounts in AED fils (1 AED = 100 fils) */
    paidRevenueFils: bigint;
  };
  leads: {
    total: number;
    pending: number;
    accepted: number;
    rejected: number;
    converted: number;
  };
  legalQuestions: {
    total: number;
    /** status = 'open_for_answers' — unanswered */
    openForAnswers: number;
    answered: number;
    resolved: number;
    moderated: number;
  };
  moderation: {
    pendingReports: number;
  };
  legalCorpus: {
    total: number;
    inForce: number;
    amended: number;
    repealed: number;
    superseded: number;
    withEmbeddings: number;
  };
  aiLogs: {
    total: number;
    recent: number;
  };
}

function sevenDaysAgo(): Date {
  return new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
}
function thirtyDaysAgo(): Date {
  return new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
}

/**
 * Fetch every metric in parallel. Prisma's count() is fast (uses indexes),
 * and groupBy is efficient for the small enum-cardinality columns we
 * aggregate on. Returns in ~200ms on Neon pooled.
 */
export async function getAdminMetrics(): Promise<AdminMetrics> {
  const [
    userTotal, userByRole, userVerified, userNewThisWeek,
    lawyerTotal, lawyerVerifiedTrue, lawyerAvailableTrue,
    caseTotal, caseByStatus, caseStale30d,
    analysisTotal, analysisByStatus,
    docTotal, docByStatus,
    apptTotal, apptByStatus,
    consultTotal, consultByStatus,
    payTotal, payByStatus, payPaidSum,
    leadTotal, leadByStatus,
    qTotal, qByStatus,
    reportPending,
    corpusTotal, corpusByStatus, corpusWithEmbeddings,
    aiLogTotal, aiLogRecent,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.groupBy({ by: ["role"], _count: true }),
    prisma.user.count({ where: { isVerified: true } }),
    prisma.user.count({ where: { createdAt: { gte: sevenDaysAgo() } } }),

    prisma.lawyerProfile.count(),
    prisma.lawyerProfile.count({ where: { verified: true } }),
    prisma.lawyerProfile.count({ where: { isAvailable: true } }),

    prisma.legalMatter.count(),
    prisma.legalMatter.groupBy({ by: ["status"], _count: true }),
    prisma.legalMatter.count({ where: { updatedAt: { lt: thirtyDaysAgo() } } }),

    prisma.analysis.count(),
    prisma.analysis.groupBy({ by: ["reviewStatus"], _count: true }),

    prisma.document.count(),
    prisma.document.groupBy({ by: ["status"], _count: true }),

    prisma.appointment.count(),
    prisma.appointment.groupBy({ by: ["status"], _count: true }),

    prisma.consultation.count(),
    prisma.consultation.groupBy({ by: ["status"], _count: true }),

    prisma.payment.count(),
    prisma.payment.groupBy({ by: ["status"], _count: true }),
    prisma.payment.aggregate({ _sum: { amount: true }, where: { status: "PAID" } }),

    prisma.lead.count(),
    prisma.lead.groupBy({ by: ["status"], _count: true }),

    prisma.legalQuestion.count(),
    prisma.legalQuestion.groupBy({ by: ["status"], _count: true }),

    prisma.contentReport.count({ where: { status: "pending" } }),

    prisma.legalCorpus.count(),
    prisma.legalCorpus.groupBy({ by: ["status"], _count: true }),
    prisma.$queryRaw`SELECT COUNT(*)::int AS count FROM "LegalCorpus" WHERE embedding IS NOT NULL` as Promise<{ count: number }[]>,

    prisma.aIAnalysisLog.count(),
    prisma.aIAnalysisLog.count({ where: { createdAt: { gte: sevenDaysAgo() } } }),
  ]);

  // Helpers
  const countOf = <T extends { status: string; _count: number }>(rows: T[], status: string) =>
    rows.find((r) => r.status === status)?._count ?? 0;
  const countOfRole = (rows: { role: string; _count: number }[], role: string) =>
    rows.find((r) => r.role === role)?._count ?? 0;
  const countOfReview = (rows: { reviewStatus: string; _count: number }[], s: string) =>
    rows.find((r) => r.reviewStatus === s)?._count ?? 0;

  return {
    users: {
      total: userTotal,
      citizens: countOfRole(userByRole as any, "CITIZEN"),
      lawyers: countOfRole(userByRole as any, "LAWYER"),
      admins: countOfRole(userByRole as any, "ADMIN"),
      verified: userVerified,
      newThisWeek: userNewThisWeek,
    },
    lawyers: {
      total: lawyerTotal,
      verified: lawyerVerifiedTrue,
      pendingVerification: lawyerTotal - lawyerVerifiedTrue,
      available: lawyerAvailableTrue,
    },
    cases: {
      total: caseTotal,
      active: countOf(caseByStatus as any, "active"),
      newOrIntake:
        countOf(caseByStatus as any, "new_matter") +
        countOf(caseByStatus as any, "intake"),
      stale30d: caseStale30d,
      resolved: countOf(caseByStatus as any, "resolved"),
      closed: countOf(caseByStatus as any, "closed"),
    },
    analysis: {
      total: analysisTotal,
      pendingReview: countOfReview(analysisByStatus as any, "PENDING"),
      approved: countOfReview(analysisByStatus as any, "APPROVED"),
      rejected: countOfReview(analysisByStatus as any, "REJECTED"),
      flagged: countOfReview(analysisByStatus as any, "FLAGGED"),
    },
    documents: {
      total: docTotal,
      pending: (docByStatus as any[]).find((r) => r.status === "PENDING")?._count ?? 0,
      processed: (docByStatus as any[]).find((r) => r.status === "PROCESSED")?._count ?? 0,
      reviewed: (docByStatus as any[]).find((r) => r.status === "REVIEWED")?._count ?? 0,
      failed: (docByStatus as any[]).find((r) => r.status === "FAILED")?._count ?? 0,
    },
    appointments: {
      total: apptTotal,
      pendingPayment: countOf(apptByStatus as any, "PENDING_PAYMENT"),
      confirmed: countOf(apptByStatus as any, "CONFIRMED"),
      completed: countOf(apptByStatus as any, "COMPLETED"),
      cancelled: countOf(apptByStatus as any, "CANCELLED"),
      noShow: countOf(apptByStatus as any, "NO_SHOW"),
    },
    consultations: {
      total: consultTotal,
      requested: countOf(consultByStatus as any, "REQUESTED"),
      paid: countOf(consultByStatus as any, "PAID"),
      assigned: countOf(consultByStatus as any, "ASSIGNED"),
      completed: countOf(consultByStatus as any, "COMPLETED"),
    },
    payments: {
      total: payTotal,
      paid: countOf(payByStatus as any, "PAID"),
      pending: countOf(payByStatus as any, "PENDING"),
      failed: countOf(payByStatus as any, "FAILED"),
      refunded: countOf(payByStatus as any, "REFUNDED"),
      paidRevenueFils: BigInt(payPaidSum._sum.amount ?? 0),
    },
    leads: {
      total: leadTotal,
      pending: countOf(leadByStatus as any, "PENDING"),
      accepted: countOf(leadByStatus as any, "ACCEPTED"),
      rejected: countOf(leadByStatus as any, "REJECTED"),
      converted: countOf(leadByStatus as any, "CONVERTED"),
    },
    legalQuestions: {
      total: qTotal,
      openForAnswers: countOf(qByStatus as any, "open_for_answers"),
      answered: countOf(qByStatus as any, "answered"),
      resolved: countOf(qByStatus as any, "resolved"),
      moderated: countOf(qByStatus as any, "moderated"),
    },
    moderation: {
      pendingReports: reportPending,
    },
    legalCorpus: {
      total: corpusTotal,
      inForce: (corpusByStatus as any[]).find((r) => r.status === "in_force")?._count ?? 0,
      amended: (corpusByStatus as any[]).find((r) => r.status === "amended")?._count ?? 0,
      repealed: (corpusByStatus as any[]).find((r) => r.status === "repealed")?._count ?? 0,
      superseded: (corpusByStatus as any[]).find((r) => r.status === "superseded")?._count ?? 0,
      withEmbeddings: corpusWithEmbeddings[0]?.count ?? 0,
    },
    aiLogs: {
      total: aiLogTotal,
      recent: aiLogRecent,
    },
  };
}

/**
 * "Requires Your Attention" alert list. Each links to a section with a
 * query-string filter pre-applied. Empty array = no alerts (not "0 alert"
 * cards — just nothing rendered).
 */
export interface AdminAlert {
  id: string;
  count: number;
  labelAr: string;
  labelEn: string;
  href: string;
  severity: "warning" | "danger" | "info";
  phase?: number;
}

export function buildAttentionAlerts(m: AdminMetrics): AdminAlert[] {
  const alerts: AdminAlert[] = [];

  if (m.lawyers.pendingVerification > 0) {
    alerts.push({
      id: "lawyers-pending",
      count: m.lawyers.pendingVerification,
      labelAr: "محامٍ بانتظار التوثيق",
      labelEn: "lawyers awaiting verification",
      href: "/admin/lawyers?status=pending",
      severity: "warning",
      phase: 5,
    });
  }
  if (m.analysis.pendingReview > 0) {
    alerts.push({
      id: "analyses-pending",
      count: m.analysis.pendingReview,
      labelAr: "تحليل قانوني بانتظار المراجعة",
      labelEn: "legal analyses pending review",
      href: "/admin/legal-analysis?status=PENDING",
      severity: "info",
      phase: 7,
    });
  }
  if (m.legalQuestions.openForAnswers > 0) {
    alerts.push({
      id: "questions-open",
      count: m.legalQuestions.openForAnswers,
      labelAr: "سؤال قانوني بدون إجابة",
      labelEn: "unanswered legal questions",
      href: "/admin/questions?status=open_for_answers",
      severity: "info",
    });
  }
  if (m.moderation.pendingReports > 0) {
    alerts.push({
      id: "reports-pending",
      count: m.moderation.pendingReports,
      labelAr: "محتوى مُبلّغ عنه بانتظار المراجعة",
      labelEn: "reported pieces of content",
      href: "/admin/moderation?status=PENDING",
      severity: "warning",
      phase: 11,
    });
  }
  if (m.payments.failed > 0) {
    alerts.push({
      id: "payments-failed",
      count: m.payments.failed,
      labelAr: "فشل في الدفع",
      labelEn: "payment failures",
      href: "/admin/payments?status=FAILED",
      severity: "danger",
      phase: 10,
    });
  }
  if (m.appointments.pendingPayment > 0) {
    alerts.push({
      id: "appts-pending-payment",
      count: m.appointments.pendingPayment,
      labelAr: "موعد يتطلب تدخلاً (بانتظار الدفع)",
      labelEn: "appointments requiring intervention",
      href: "/admin/appointments?status=PENDING_PAYMENT",
      severity: "warning",
      phase: 9,
    });
  }
  if (m.documents.pending > 0) {
    alerts.push({
      id: "docs-stuck",
      count: m.documents.pending,
      labelAr: "مستند عالق في المعالجة",
      labelEn: "documents stuck processing",
      href: "/admin/documents?status=PENDING",
      severity: "warning",
      phase: 7,
    });
  }
  if (m.cases.stale30d > 0) {
    alerts.push({
      id: "cases-stale",
      count: m.cases.stale30d,
      labelAr: "قضية بدون نشاط منذ أكثر من 30 يوماً",
      labelEn: "cases inactive for >30 days",
      href: "/admin/cases?filter=stale",
      severity: "info",
      phase: 6,
    });
  }

  return alerts;
}

/**
 * Convert a fils amount (1 AED = 100 fils per the schema's `amount Int`)
 * to a human-readable AED string.
 */
export function formatAed(fils: bigint | number): string {
  const n = typeof fils === "bigint" ? Number(fils) : fils;
  const aed = n / 100;
  return aed.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 3 });
}
