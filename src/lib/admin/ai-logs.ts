import "server-only";
import { prisma } from "@/lib/db";

/**
 * Admin AI governance queries. AIAnalysisLog records every AI call —
 * document analysis, legal Q&A, intake, embeddings. This is the
 * observability layer for the AI pipeline.
 */

export interface AiLogListFilters {
  search?: string;       // inputSummary or response
  model?: string | "ALL";
  hasSafetyFlag?: boolean;
  page: number;
  pageSize: number;
}

export interface AiLogListItem {
  id: string;
  userId: string | null;
  userName: string | null;
  promptVersion: string;
  model: string | null;
  inputSummary: string | null;
  confidence: number | null;
  safetyFlags: string[];
  latencyMs: number | null;
  createdAt: Date;
}

export interface AiLogListResult {
  logs: AiLogListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export async function getAdminAiLogs(filters: AiLogListFilters): Promise<AiLogListResult> {
  const { search, model, hasSafetyFlag, page, pageSize } = filters;
  const skip = (page - 1) * pageSize;

  const where: Record<string, unknown> = {};
  if (search) {
    where.OR = [
      { inputSummary: { contains: search, mode: "insensitive" } },
      { response: { contains: search, mode: "insensitive" } },
    ];
  }
  if (model && model !== "ALL") where.model = model;
  if (hasSafetyFlag) where.safetyFlags = { isEmpty: false };

  const [rows, total] = await Promise.all([
    prisma.aIAnalysisLog.findMany({
      where,
      skip,
      take: pageSize,
      orderBy: { createdAt: "desc" },
      select: {
        id: true, userId: true, promptVersion: true, model: true,
        inputSummary: true, confidence: true, safetyFlags: true, latencyMs: true,
        createdAt: true,
        user: { select: { name: true } },
      },
    }),
    prisma.aIAnalysisLog.count({ where }),
  ]);

  return {
    logs: rows.map((r) => ({
      ...r,
      userName: r.user?.name ?? null,
    })),
    total, page, pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}

export interface AiStats {
  total: number;
  last7d: number;
  last24h: number;
  avgLatencyMs: number | null;
  avgConfidence: number | null;
  byModel: { model: string; count: number }[];
  withSafetyFlags: number;
  lowConfidence: number;  // confidence < 0.5
  highConfidence: number; // confidence > 0.8
  promptVersions: { promptVersion: string; count: number }[];
}

export async function getAdminAiStats(): Promise<AiStats> {
  const now = new Date();
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const [
    total, last7d, last24h,
    latencyAgg, confidenceAgg,
    byModelRaw, withFlagsRaw,
    lowConfRaw, highConfRaw,
    promptVersionsRaw,
  ] = await Promise.all([
    prisma.aIAnalysisLog.count(),
    prisma.aIAnalysisLog.count({ where: { createdAt: { gte: weekAgo } } }),
    prisma.aIAnalysisLog.count({ where: { createdAt: { gte: dayAgo } } }),
    prisma.aIAnalysisLog.aggregate({ _avg: { latencyMs: true }, where: { latencyMs: { not: null } } }),
    prisma.aIAnalysisLog.aggregate({ _avg: { confidence: true }, where: { confidence: { not: null } } }),
    prisma.aIAnalysisLog.groupBy({ by: ["model"], _count: true, where: { model: { not: null } } }),
    prisma.aIAnalysisLog.count({ where: { safetyFlags: { isEmpty: false } } }),
    prisma.aIAnalysisLog.count({ where: { confidence: { lt: 0.5 } } }),
    prisma.aIAnalysisLog.count({ where: { confidence: { gt: 0.8 } } }),
    prisma.aIAnalysisLog.groupBy({ by: ["promptVersion"], _count: true, orderBy: { _count: { promptVersion: "desc" } } }),
  ]);

  return {
    total,
    last7d,
    last24h,
    avgLatencyMs: latencyAgg._avg.latencyMs ?? null,
    avgConfidence: confidenceAgg._avg.confidence ?? null,
    byModel: (byModelRaw as any[]).map((r) => ({ model: r.model ?? "unknown", count: r._count })),
    withSafetyFlags: withFlagsRaw,
    lowConfidence: lowConfRaw,
    highConfidence: highConfRaw,
    promptVersions: (promptVersionsRaw as any[]).map((r) => ({ promptVersion: r.promptVersion, count: r._count })),
  };
}

export interface AdminAiLogDetail {
  id: string;
  userId: string | null;
  userName: string | null;
  matterId: string | null;
  intakeId: string | null;
  questionId: string | null;
  promptVersion: string;
  model: string | null;
  inputSummary: string | null;
  retrievedSources: unknown;
  sourceIds: string[];
  response: string | null;
  confidence: number | null;
  safetyFlags: string[];
  latencyMs: number | null;
  createdAt: Date;
}

export async function getAdminAiLogById(id: string): Promise<AdminAiLogDetail | null> {
  const log = await prisma.aIAnalysisLog.findUnique({
    where: { id },
    include: { user: { select: { name: true } } },
  });
  if (!log) return null;
  return {
    ...log,
    userName: log.user?.name ?? null,
  };
}
