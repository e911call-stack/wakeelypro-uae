import "server-only";
import { prisma } from "@/lib/db";
import type { MatterStatus } from "@prisma/client";

/**
 * Admin case (LegalMatter) management queries.
 */

export interface CaseListFilters {
  search?: string;       // title | client name
  status?: MatterStatus | "ALL";
  stale?: boolean;       // updated < 30 days ago
  page: number;
  pageSize: number;
}

export interface CaseListItem {
  id: string;
  title: string;
  status: MatterStatus;
  urgency: string | null;
  city: string | null;
  createdAt: Date;
  updatedAt: Date;
  clientName: string;
  lawyerName: string | null;
  lawyerId: string | null;
  documentCount: number;
}

export interface CaseListResult {
  cases: CaseListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export async function getAdminCases(filters: CaseListFilters): Promise<CaseListResult> {
  const { search, status, stale, page, pageSize } = filters;
  const skip = (page - 1) * pageSize;

  const where: Record<string, unknown> = {};
  if (search) {
    where.OR = [
      { title: { contains: search, mode: "insensitive" } },
      { client: { name: { contains: search, mode: "insensitive" } } },
      { client: { email: { contains: search, mode: "insensitive" } } },
    ];
  }
  if (status && status !== "ALL") where.status = status;
  if (stale) where.updatedAt = { lt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) };

  const [rows, total] = await Promise.all([
    prisma.legalMatter.findMany({
      where,
      skip,
      take: pageSize,
      orderBy: { updatedAt: "desc" },
      select: {
        id: true, title: true, status: true, urgency: true, city: true,
        createdAt: true, updatedAt: true,
        client: { select: { name: true } },
        lawyer: { select: { id: true, user: { select: { name: true } } } },
        _count: { select: { documents: true } },
      },
    }),
    prisma.legalMatter.count({ where }),
  ]);

  const cases: CaseListItem[] = rows.map((r) => ({
    id: r.id,
    title: r.title,
    status: r.status,
    urgency: r.urgency,
    city: r.city,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    clientName: r.client.name,
    lawyerName: r.lawyer?.user.name ?? null,
    lawyerId: r.lawyer?.id ?? null,
    documentCount: r._count.documents,
  }));

  return { cases, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
}

export interface AdminCaseDetail {
  id: string;
  title: string;
  status: MatterStatus;
  facts: string | null;
  aiAnalysis: string | null;
  notes: string | null;
  deadline: Date | null;
  urgency: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
  createdAt: Date;
  updatedAt: Date;
  closedAt: Date | null;
  clientId: string;
  clientName: string;
  clientEmail: string | null;
  clientPhone: string;
  lawyerId: string | null;
  lawyerName: string | null;
  lawyerBarNumber: string | null;
  practiceAreaId: string | null;
  practiceAreaName: string | null;
  jurisdictionId: string | null;
  jurisdictionName: string | null;
  documents: { id: string; fileName: string; fileUrl: string; fileType: string; createdAt: Date }[];
  conversations: { id: string; kind: string; createdAt: Date }[];
}

export async function getAdminCaseById(id: string): Promise<AdminCaseDetail | null> {
  const matter = await prisma.legalMatter.findUnique({
    where: { id },
    include: {
      client: { select: { name: true, email: true, phone: true } },
      lawyer: { select: { id: true, barNumber: true, user: { select: { name: true } } } },
      practiceArea: { select: { id: true, nameAr: true, nameEn: true } },
      jurisdiction: { select: { id: true, nameAr: true, nameEn: true } },
      documents: { select: { id: true, fileName: true, fileUrl: true, fileType: true, createdAt: true }, orderBy: { createdAt: "desc" } },
      conversations: { select: { id: true, kind: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 10 },
    },
  });
  if (!matter) return null;
  return {
    ...matter,
    clientName: matter.client.name,
    clientEmail: matter.client.email,
    clientPhone: matter.client.phone,
    lawyerName: matter.lawyer?.user.name ?? null,
    lawyerBarNumber: matter.lawyer?.barNumber ?? null,
    practiceAreaId: matter.practiceArea?.id ?? null,
    practiceAreaName: matter.practiceArea?.nameAr ?? null,
    jurisdictionId: matter.jurisdiction?.id ?? null,
    jurisdictionName: matter.jurisdiction?.nameAr ?? null,
  };
}

/**
 * Get lawyers available for assignment to a case.
 * Returns verified lawyers ordered by rating.
 */
export async function getAssignableLawyers(): Promise<{ id: string; name: string; barNumber: string; rating: number; verified: boolean }[]> {
  const lawyers = await prisma.lawyerProfile.findMany({
    where: { verified: true, isAvailable: true, user: { revokedAt: null } },
    select: { id: true, barNumber: true, rating: true, verified: true, user: { select: { name: true } } },
    orderBy: [{ rating: "desc" }, { totalReviews: "desc" }],
    take: 100,
  });
  return lawyers.map((l) => ({ id: l.id, name: l.user.name, barNumber: l.barNumber, rating: l.rating, verified: l.verified }));
}
