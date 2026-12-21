import { NextRequest, NextResponse } from "next/server";
import { requireFreshRole } from "@/lib/session-server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";

/**
 * GET /api/admin/consultations/pending?status=ASSIGNED
 *
 * Lists consultations filtered by status. Admin-only via requireFreshRole.
 * Also accessible by LAWYER (for the attorney workspace's consultation list).
 */
export async function GET(req: NextRequest) {
  try {
    const { session, liveRole } = await requireFreshRole("ADMIN", "LAWYER");

    const url = new URL(req.url);
    const status = (url.searchParams.get("status") ?? "REQUESTED") as "REQUESTED" | "PAID" | "ASSIGNED" | "COMPLETED";

    // If the caller is a LAWYER, scope to their consultations only.
    const where: Record<string, unknown> = { status };
    if (liveRole === "LAWYER") {
      // Resolve the lawyer's LawyerProfile
      const profile = await prisma.lawyerProfile.findUnique({
        where: { userId: session.id },
        select: { id: true },
      });
      if (!profile) {
        return NextResponse.json({ error: "no_lawyer_profile" }, { status: 403 });
      }
      where.lawyerId = profile.id;
    }

    const consultations = await prisma.consultation.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { name: true, phone: true } },
        analysis: { select: { id: true, documentTitle: true } },
        payment: { select: { paymentRef: true, amount: true, status: true } },
      },
    });

    return NextResponse.json(
      consultations.map((c) => ({
        id: c.id,
        analysisId: c.analysisId,
        documentTitle: c.analysis?.documentTitle ?? null,
        userName: c.user?.name ?? null,
        userPhone: c.user?.phone ?? null,
        status: c.status,
        question: c.question,
        roundNumber: c.roundNumber,
        lawyerId: c.lawyerId,
        payment: c.payment
          ? { paymentRef: c.payment.paymentRef, amount: c.payment.amount, status: c.payment.status }
          : null,
        createdAt: c.createdAt.toISOString(),
      })),
    );
  } catch (e: unknown) {
    return handleApiError("admin:consultations:pending", e);
  }
}
