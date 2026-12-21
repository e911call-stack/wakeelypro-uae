import "server-only";
import { prisma } from "@/lib/db";

// ─── Content Reports ────────────────────────────────────────────────────

export interface ReportListFilters {
  search?: string;
  status?: string | "ALL";
  reason?: string | "ALL";
  page: number;
  pageSize: number;
}

export async function getAdminReports(filters: ReportListFilters) {
  const { search, status, reason, page, pageSize } = filters;
  const skip = (page - 1) * pageSize;
  const where: Record<string, unknown> = {};
  if (search) {
    where.OR = [
      { details: { contains: search, mode: "insensitive" } },
      { reporter: { name: { contains: search, mode: "insensitive" } } },
      { entityId: { contains: search, mode: "insensitive" } },
    ];
  }
  if (status && status !== "ALL") where.status = status;
  if (reason && reason !== "ALL") where.reason = reason;

  const [rows, total] = await Promise.all([
    prisma.contentReport.findMany({
      where, skip, take: pageSize,
      orderBy: { createdAt: "desc" },
      include: { reporter: { select: { name: true } } },
    }),
    prisma.contentReport.count({ where }),
  ]);

  return {
    reports: rows.map((r) => ({
      ...r,
      reporterName: r.reporter?.name ?? "—",
    })),
    total, page, pageSize, totalPages: Math.ceil(total / pageSize),
  };
}

export async function getAdminReportById(id: string) {
  const report = await prisma.contentReport.findUnique({
    where: { id },
    include: { reporter: { select: { name: true, email: true } } },
  });
  if (!report) return null;
  // Fetch reviewer name if reviewed
  let reviewerName: string | null = null;
  if (report.reviewedById) {
    const reviewer = await prisma.user.findUnique({ where: { id: report.reviewedById }, select: { name: true } });
    reviewerName = reviewer?.name ?? null;
  }
  return { ...report, reviewerName };
}

// ─── Reviews ────────────────────────────────────────────────────────────

export interface ReviewListFilters {
  search?: string;
  minRating?: number;
  maxRating?: number;
  lawyerId?: string;
  page: number;
  pageSize: number;
}

export async function getAdminReviews(filters: ReviewListFilters) {
  const { search, minRating, maxRating, lawyerId, page, pageSize } = filters;
  const skip = (page - 1) * pageSize;
  const where: Record<string, unknown> = {};
  if (search) {
    where.OR = [
      { comment: { contains: search, mode: "insensitive" } },
      { user: { name: { contains: search, mode: "insensitive" } } },
      { lawyer: { user: { name: { contains: search, mode: "insensitive" } } } },
    ];
  }
  if (minRating !== undefined) where.rating = { gte: minRating };
  if (maxRating !== undefined) where.rating = { ...(where.rating as object), lte: maxRating };
  if (lawyerId) where.lawyerId = lawyerId;

  const [rows, total] = await Promise.all([
    prisma.review.findMany({
      where, skip, take: pageSize,
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { name: true } },
        lawyer: { select: { id: true, user: { select: { name: true } } } },
      },
    }),
    prisma.review.count({ where }),
  ]);

  return {
    reviews: rows.map((r) => ({
      ...r,
      userName: r.user.name,
      lawyerName: r.lawyer?.user.name ?? "—",
    })),
    total, page, pageSize, totalPages: Math.ceil(total / pageSize),
  };
}

export async function getAdminReviewById(id: string) {
  return await prisma.review.findUnique({
    where: { id },
    include: {
      user: { select: { name: true, email: true } },
      lawyer: { select: { id: true, user: { select: { name: true } } } },
    },
  });
}
