import "server-only";
import { prisma } from "@/lib/db";
import type { LegalCorpusStatus } from "@prisma/client";
import { LAW_TYPES as LAW_TYPES_SHARED, CORPUS_STATUSES as CORPUS_STATUSES_SHARED } from "./legal-corpus-shared";

export const LAW_TYPES = [...LAW_TYPES_SHARED];
export const CORPUS_STATUSES = [...CORPUS_STATUSES_SHARED] as LegalCorpusStatus[];

export interface CorpusListFilters {
  search?: string;
  status?: LegalCorpusStatus | "ALL";
  lawType?: string | "ALL";
  page: number;
  pageSize: number;
}

export interface CorpusListItem {
  id: string;
  lawName: string;
  lawNameEn: string | null;
  lawType: string;
  articleNumber: string | null;
  title: string | null;
  status: LegalCorpusStatus;
  effectiveFrom: Date | null;
  effectiveTo: Date | null;
  hasEmbedding: boolean;
  updatedAt: Date;
  createdAt: Date;
}

export interface CorpusListResult {
  items: CorpusListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export async function getAdminCorpus(filters: CorpusListFilters): Promise<CorpusListResult> {
  const { search, status, lawType, page, pageSize } = filters;
  const skip = (page - 1) * pageSize;

  const where: Record<string, unknown> = {};
  if (search) {
    where.OR = [
      { lawName: { contains: search, mode: "insensitive" } },
      { lawNameEn: { contains: search, mode: "insensitive" } },
      { title: { contains: search, mode: "insensitive" } },
      { articleNumber: { contains: search, mode: "insensitive" } },
      { content: { contains: search, mode: "insensitive" } },
    ];
  }
  if (status && status !== "ALL") where.status = status;
  if (lawType && lawType !== "ALL") where.lawType = lawType;

  const [rows, total] = await Promise.all([
    prisma.legalCorpus.findMany({
      where, skip, take: pageSize,
      orderBy: [{ lawName: "asc" }, { articleNumber: "asc" }],
      select: {
        id: true, lawName: true, lawNameEn: true, lawType: true,
        articleNumber: true, title: true, status: true,
        effectiveFrom: true, effectiveTo: true, updatedAt: true, createdAt: true,
      },
    }),
    prisma.legalCorpus.count({ where }),
  ]);

  const allIds = rows.map((r) => r.id);
  let embeddedIds: Set<string> = new Set();
  if (allIds.length > 0) {
    const placeholders = allIds.map((_, i) => `$${i + 1}`).join(",");
    const embeddedRows = await prisma.$queryRawUnsafe(
      `SELECT id FROM "LegalCorpus" WHERE id IN (${placeholders}) AND embedding IS NOT NULL`,
      ...allIds,
    ) as { id: string }[];
    embeddedIds = new Set(embeddedRows.map((r: any) => r.id));
  }

  return {
    items: rows.map((r) => ({ ...r, hasEmbedding: embeddedIds.has(r.id) })),
    total, page, pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}

export interface AdminCorpusDetail {
  id: string;
  lawName: string;
  lawNameEn: string | null;
  lawType: string;
  articleNumber: string | null;
  title: string | null;
  content: string;
  metadata: unknown;
  status: LegalCorpusStatus;
  effectiveFrom: Date | null;
  effectiveTo: Date | null;
  amendedBy: string | null;
  supersededBy: string | null;
  sourceUrl: string | null;
  lastCheckedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  hasEmbedding: boolean;
  citingAnalyses: { id: string; documentTitle: string; createdAt: Date }[];
}

export async function getAdminCorpusById(id: string): Promise<AdminCorpusDetail | null> {
  const article = await prisma.legalCorpus.findUnique({ where: { id } });
  if (!article) return null;

  const embeddingCheck = await prisma.$queryRaw`SELECT embedding IS NOT NULL AS has FROM "LegalCorpus" WHERE id = ${id}` as unknown as { has: boolean }[];
  const hasEmbedding = embeddingCheck[0]?.has ?? false;

  const citingAnalyses = await prisma.analysis.findMany({
    where: { sourceIds: { has: id } },
    select: { id: true, documentTitle: true, createdAt: true },
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  return { ...article, hasEmbedding, citingAnalyses };
}

export interface CorpusInput {
  lawName: string;
  lawNameEn?: string | null;
  lawType: string;
  articleNumber?: string | null;
  title?: string | null;
  content: string;
  sourceUrl?: string | null;
  effectiveFrom?: Date | null;
}

export async function createCorpusArticle(input: CorpusInput): Promise<{ id: string }> {
  const article = await prisma.legalCorpus.create({
    data: {
      lawName: input.lawName,
      lawNameEn: input.lawNameEn ?? null,
      lawType: input.lawType,
      articleNumber: input.articleNumber ?? null,
      title: input.title ?? null,
      content: input.content,
      sourceUrl: input.sourceUrl ?? null,
      effectiveFrom: input.effectiveFrom ?? null,
      status: "in_force",
      lastCheckedAt: new Date(),
      metadata: { source: "admin-manual", createdAt: new Date().toISOString() },
    },
  });
  return { id: article.id };
}

export async function updateCorpusArticle(id: string, input: Partial<CorpusInput>): Promise<void> {
  await prisma.legalCorpus.update({
    where: { id },
    data: {
      ...(input.lawName !== undefined && { lawName: input.lawName }),
      ...(input.lawNameEn !== undefined && { lawNameEn: input.lawNameEn }),
      ...(input.lawType !== undefined && { lawType: input.lawType }),
      ...(input.articleNumber !== undefined && { articleNumber: input.articleNumber }),
      ...(input.title !== undefined && { title: input.title }),
      ...(input.content !== undefined && { content: input.content }),
      ...(input.sourceUrl !== undefined && { sourceUrl: input.sourceUrl }),
      ...(input.effectiveFrom !== undefined && { effectiveFrom: input.effectiveFrom }),
      lastCheckedAt: new Date(),
    },
  });
}

export async function changeCorpusStatus(
  id: string,
  newStatus: LegalCorpusStatus,
  metadata?: { amendedBy?: string; supersededBy?: string; effectiveTo?: Date },
): Promise<void> {
  const data: Record<string, unknown> = { status: newStatus };
  if (metadata?.amendedBy !== undefined) data.amendedBy = metadata.amendedBy;
  if (metadata?.supersededBy !== undefined) data.supersededBy = metadata.supersededBy;
  if (metadata?.effectiveTo !== undefined) data.effectiveTo = metadata.effectiveTo;
  if (newStatus === "repealed" || newStatus === "superseded") {
    data.effectiveTo = metadata?.effectiveTo ?? new Date();
  }
  await prisma.legalCorpus.update({ where: { id }, data });
}
