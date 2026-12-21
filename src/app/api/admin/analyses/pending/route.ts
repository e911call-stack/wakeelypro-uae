import { NextResponse } from "next/server";
import { requireFreshRole } from "@/lib/session-server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";

const VALID_STATUSES = ["PENDING", "APPROVED", "REJECTED", "FLAGGED"] as const;
type ReviewStatusFilter = (typeof VALID_STATUSES)[number];

/**
 * GET /api/admin/analyses/pending?status=PENDING&page=1&limit=20
 *
 * Lists analyses pending admin review. Admin-only — uses requireFreshRole()
 * so the role check re-reads the live User.role from the DB (not the JWT claim).
 *
 * Unknown / unsupported `status` values fall back to `PENDING` instead of
 * throwing a Prisma validation error (which previously surfaced as an
 * opaque `internal_error` 500 to the client).
 */
export async function GET(req: Request) {
  try {
    const { liveRole } = await requireFreshRole("ADMIN", "LAWYER");
    if (liveRole !== "ADMIN" && liveRole !== "LAWYER") {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const url = new URL(req.url);
    const rawStatus = url.searchParams.get("status") ?? "PENDING";
    const status: ReviewStatusFilter = (VALID_STATUSES as readonly string[]).includes(rawStatus)
      ? (rawStatus as ReviewStatusFilter)
      : "PENDING";
    const page = Math.max(parseInt(url.searchParams.get("page") ?? "1", 10) || 1, 1);
    const limit = Math.min(parseInt(url.searchParams.get("limit") ?? "20", 10) || 20, 200);
    const skip = (page - 1) * limit;

    const [rows, totalCount] = await Promise.all([
      prisma.analysis.findMany({
        where: { reviewStatus: status },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        select: {
          id: true,
          documentId: true,
          documentTitle: true,
          documentType: true,
          lawyerScore: true,
          confidenceScore: true,
          reviewStatus: true,
          createdAt: true,
          userId: true,
          summary: true,
        },
      }),
      prisma.analysis.count({ where: { reviewStatus: status } }),
    ]);

    return NextResponse.json({
      analyses: rows,
      page,
      limit,
      totalCount,
      totalPages: Math.ceil(totalCount / limit),
    });
  } catch (e: unknown) {
    return handleApiError("admin:pending", e);
  }
}
