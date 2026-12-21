import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_STATUSES = ["REQUESTED", "PAID", "ASSIGNED", "COMPLETED"] as const;

/**
 * GET /api/consultations?status=COMPLETED
 *
 * Returns the authenticated user's consultations. Scoped to session.id.
 * Supports optional status filter.
 *
 * Note: Consultation.lawyerId is a plain string (LawyerProfile.id), NOT a
 * Prisma relation. We manually resolve the lawyer profile + user name after
 * fetching the consultations.
 */
export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    const url = new URL(req.url);

    const statusParam = url.searchParams.get("status");
    const where: Record<string, unknown> = { userId: session.id };
    if (statusParam && (VALID_STATUSES as readonly string[]).includes(statusParam)) {
      where.status = statusParam;
    }

    const [consultations, total] = await Promise.all([
      prisma.consultation.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: 50,
        include: {
          analysis: { select: { id: true, documentTitle: true, documentType: true } },
          payment: { select: { status: true, amount: true, paymentRef: true } },
        },
      }),
      prisma.consultation.count({ where }),
    ]);

    // Resolve lawyer profiles manually (lawyerId is a plain string, not a relation).
    const lawyerIds = [...new Set(consultations.map((c) => c.lawyerId).filter(Boolean))] as string[];
    const lawyers = lawyerIds.length > 0
      ? await prisma.lawyerProfile.findMany({
          where: { id: { in: lawyerIds } },
          include: { user: { select: { name: true } } },
        })
      : [];
    const lawyerMap = new Map(lawyers.map((l) => [l.id, l]));

    return NextResponse.json({
      consultations: consultations.map((c) => {
        const lawyer = c.lawyerId ? lawyerMap.get(c.lawyerId) : null;
        return {
          id: c.id,
          analysisId: c.analysisId,
          status: c.status,
          question: c.question,
          attorneyNotes: c.status === "COMPLETED" ? c.attorneyNotes : undefined,
          roundNumber: c.roundNumber,
          createdAt: c.createdAt.toISOString(),
          completedAt: c.completedAt?.toISOString() ?? null,
          analysis: c.analysis
            ? { id: c.analysis.id, documentTitle: c.analysis.documentTitle, documentType: c.analysis.documentType }
            : null,
          lawyer: lawyer
            ? {
                id: lawyer.id,
                name: lawyer.user.name,
                rating: lawyer.rating,
                avatar: lawyer.avatarUrl ?? "/attorneys/placeholder.svg",
              }
            : null,
          payment: c.payment
            ? { status: c.payment.status, amount: c.payment.amount, paymentRef: c.payment.paymentRef }
            : null,
        };
      }),
      total,
    });
  } catch (e: unknown) {
    return handleApiError("consultations:list", e);
  }
}
