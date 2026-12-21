import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_STATUSES = ["PAID", "PENDING", "REFUND_PENDING", "REFUNDED", "FAILED"] as const;

/**
 * GET /api/payments?status=PAID&page=1&pageSize=20
 *
 * Returns the authenticated user's payment history. Scoped to session.id.
 */
export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    const url = new URL(req.url);

    const statusParam = url.searchParams.get("status");
    const page = Math.max(parseInt(url.searchParams.get("page") ?? "1", 10) || 1, 1);
    const pageSize = Math.min(parseInt(url.searchParams.get("pageSize") ?? "20", 10) || 20, 100);
    const skip = (page - 1) * pageSize;

    const where: Record<string, unknown> = { userId: session.id };
    if (statusParam && (VALID_STATUSES as readonly string[]).includes(statusParam)) {
      where.status = statusParam;
    }

    const [payments, total] = await Promise.all([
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
              analysis: { select: { documentTitle: true } },
            },
          },
          appointment: {
            select: {
              id: true,
              startAt: true,
              lawyerProfileId: true,
            },
          },
        },
      }),
      prisma.payment.count({ where }),
    ]);

    // Resolve lawyer names manually (Consultation.lawyerId and
    // Appointment.lawyerProfileId are plain strings pointing to
    // LawyerProfile.id, not Prisma relations).
    const lawyerIds = new Set<string>();
    for (const p of payments) {
      if (p.consultation?.lawyerId) lawyerIds.add(p.consultation.lawyerId);
      if (p.appointment?.lawyerProfileId) lawyerIds.add(p.appointment.lawyerProfileId);
    }
    const lawyers = lawyerIds.size > 0
      ? await prisma.lawyerProfile.findMany({
          where: { id: { in: Array.from(lawyerIds) } },
          include: { user: { select: { name: true } } },
        })
      : [];
    const lawyerMap = new Map(lawyers.map((l) => [l.id, l.user.name]));

    return NextResponse.json({
      payments: payments.map((p) => ({
        id: p.id,
        amount: p.amount,
        currency: p.currency,
        status: p.status,
        kind: p.kind,
        paymentRef: p.paymentRef,
        createdAt: p.createdAt.toISOString(),
        consultation: p.consultation
          ? {
              id: p.consultation.id,
              documentTitle: p.consultation.analysis?.documentTitle ?? null,
              lawyerName: p.consultation.lawyerId ? lawyerMap.get(p.consultation.lawyerId) ?? null : null,
            }
          : null,
        appointment: p.appointment
          ? {
              id: p.appointment.id,
              startAt: p.appointment.startAt.toISOString(),
              lawyerName: p.appointment.lawyerProfileId ? lawyerMap.get(p.appointment.lawyerProfileId) ?? null : null,
            }
          : null,
      })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    });
  } catch (e: unknown) {
    return handleApiError("payments:list", e);
  }
}
