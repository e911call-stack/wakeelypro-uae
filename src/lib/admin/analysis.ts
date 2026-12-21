import "server-only";
import { prisma } from "@/lib/db";
import type { ReviewStatus } from "@prisma/client";

/**
 * Admin legal-analysis queries. Analyses are AI-generated document
 * analyses (the Analysis model) — the core product feature.
 */

/**
 * Canonical allow-list of valid `Analysis.reviewStatus` values.
 *
 * The Prisma enum is `PENDING | APPROVED | REJECTED | FLAGGED`. Any other
 * value passed to a Prisma `where: { reviewStatus: ... }` clause throws a
 * Prisma validation error, which surfaces to the client as an opaque
 * `internal_error` 500 (see `handleApiError`). This allow-list is used to
 * defensively validate user-supplied `status` query params before they
 * reach Prisma, so a bad URL (bookmark, share-link, stale history entry)
 * can never crash the admin list endpoint.
 */
export const VALID_REVIEW_STATUSES: readonly ReviewStatus[] = [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "FLAGGED",
] as const;

/**
 * Coerce an unknown (likely user-supplied) value into a valid
 * `ReviewStatus`, falling back to `fallback` (default `"ALL"`) for any
 * unrecognized value. Never throws.
 */
export function coerceReviewStatus(
  raw: unknown,
  fallback: ReviewStatus | "ALL" = "ALL",
): ReviewStatus | "ALL" {
  if (typeof raw !== "string") return fallback;
  if (raw === "ALL") return "ALL";
  return (VALID_REVIEW_STATUSES as readonly string[]).includes(raw)
    ? (raw as ReviewStatus)
    : fallback;
}

export interface AnalysisListFilters {
  search?: string;       // document title or user name
  status?: ReviewStatus | "ALL";
  page: number;
  pageSize: number;
}

export interface AnalysisListItem {
  id: string;
  documentTitle: string;
  documentType: string;
  reviewStatus: ReviewStatus;
  plan: string;
  confidenceScore: number;
  lawyerScore: string;
  createdAt: Date;
  userName: string;
  documentId: string;
  userId: string;
}

export interface AnalysisListResult {
  analyses: AnalysisListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export async function getAdminAnalyses(filters: AnalysisListFilters): Promise<AnalysisListResult> {
  const { search, page, pageSize } = filters;
  // Defensively coerce `status` — callers may pass an unchecked string from
  // URL search params (e.g. /admin/legal-analysis?status=PENDING_REVIEW).
  // Without this guard, an invalid value reaches `where.reviewStatus` and
  // Prisma throws a validation error → opaque `internal_error` 500.
  const status = coerceReviewStatus(filters.status);
  const skip = (page - 1) * pageSize;

  const where: Record<string, unknown> = {};
  if (search) {
    where.OR = [
      { documentTitle: { contains: search, mode: "insensitive" } },
      { user: { name: { contains: search, mode: "insensitive" } } },
    ];
  }
  if (status !== "ALL") where.reviewStatus = status;

  const [rows, total] = await Promise.all([
    prisma.analysis.findMany({
      where,
      skip,
      take: pageSize,
      orderBy: { createdAt: "desc" },
      select: {
        id: true, documentTitle: true, documentType: true, reviewStatus: true,
        plan: true, confidenceScore: true, lawyerScore: true, createdAt: true,
        documentId: true, userId: true,
        user: { select: { name: true } },
      },
    }),
    prisma.analysis.count({ where }),
  ]);

  return {
    analyses: rows.map((r) => ({
      ...r,
      userName: r.user.name,
    })),
    total, page, pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}

export interface AdminAnalysisDetail {
  id: string;
  documentId: string;
  userId: string;
  userName: string;
  userEmail: string | null;
  documentType: string;
  documentTitle: string;
  summary: string;
  rights: string[];
  obligations: string[];
  risks: unknown;
  lawyerScore: string;
  lawyerReason: string;
  nextSteps: unknown;
  sources: unknown;
  sourceIds: string[];
  confidenceScore: number;
  plan: string;
  reviewStatus: ReviewStatus;
  reviewedById: string | null;
  reviewedByName: string | null;
  reviewNotes: string | null;
  reviewedAt: Date | null;
  rawResponse: unknown;
  createdAt: Date;
  updatedAt: Date;
  // Linked AIAnalysisLog entries
  aiLogs: {
    id: string;
    promptVersion: string;
    model: string | null;
    confidence: number | null;
    latencyMs: number | null;
    createdAt: Date;
  }[];
}

export async function getAdminAnalysisById(id: string): Promise<AdminAnalysisDetail | null> {
  const a = await prisma.analysis.findUnique({
    where: { id },
    include: {
      user: { select: { name: true, email: true } },
    },
  });
  if (!a) return null;

  // Fetch reviewer name separately (reviewedById is a plain string, not a relation)
  let reviewedByName: string | null = null;
  if (a.reviewedById) {
    const reviewer = await prisma.user.findUnique({
      where: { id: a.reviewedById },
      select: { name: true },
    });
    reviewedByName = reviewer?.name ?? null;
  }

  // Fetch linked AIAnalysisLog entries by userId (not a direct relation on Analysis)
  const aiLogs = await prisma.aIAnalysisLog.findMany({
    where: { userId: a.userId },
    select: { id: true, promptVersion: true, model: true, confidence: true, latencyMs: true, createdAt: true },
    orderBy: { createdAt: "desc" },
    take: 10,
  });

  return {
    ...a,
    userName: a.user.name,
    userEmail: a.user.email,
    reviewedByName,
    aiLogs,
  };
}
