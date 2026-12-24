import "server-only";

/**
 * Server wiring for the bulk LegalCorpus importer.
 *
 * The pure parser (`@/lib/legal-corpus/import-parse`) and the engine
 * (`@/lib/legal-corpus/importer`) are shared with the CLI script; this
 * module binds them to the real Prisma client, the existing Gemini
 * embedding logic (`generateEmbeddingDetailed`, same helper the bootstrap
 * ingest uses) and the audit log.
 */

import { prisma } from "@/lib/db";
import { generateEmbeddingDetailed, isGeminiConfigured } from "@/lib/ai-gemini";
import { audit } from "@/lib/audit";
import { clientIpFrom } from "@/lib/rate-limit";
import {
  parseCorpusImport,
  type CorpusImportFormat,
} from "@/lib/legal-corpus/import-parse";
import {
  runCorpusImport,
  type CorpusImportDb,
  type CorpusImportResult,
  type ExistingCorpusRow,
} from "@/lib/legal-corpus/importer";

export type { CorpusImportResult } from "@/lib/legal-corpus/importer";
export type { CorpusImportFormat } from "@/lib/legal-corpus/import-parse";

/** Prisma-backed adapter for the import engine (see importer.ts). */
export function createPrismaCorpusImportDb(): CorpusImportDb {
  return {
    async findExistingByKeys(keys) {
      if (keys.length === 0) return [];
      const rows = await prisma.legalCorpus.findMany({
        where: {
          OR: keys.map((k) => ({
            lawName: { equals: k.lawName, mode: "insensitive" as const },
            articleNumber: { equals: k.articleNumber, mode: "insensitive" as const },
          })),
        },
        orderBy: [{ createdAt: "asc" }],
        select: {
          id: true,
          lawName: true,
          lawNameEn: true,
          lawNumber: true,
          lawType: true,
          jurisdictionCode: true,
          articleNumber: true,
          title: true,
          content: true,
          status: true,
          effectiveFrom: true,
          amendedBy: true,
          supersededBy: true,
          sourceUrl: true,
          metadata: true,
        },
      });
      return rows as ExistingCorpusRow[];
    },

    async findEmbeddedIds(ids) {
      if (ids.length === 0) return new Set<string>();
      const placeholders = ids.map((_, i) => `$${i + 1}`).join(",");
      const rows = (await prisma.$queryRawUnsafe(
        `SELECT id FROM "LegalCorpus" WHERE id IN (${placeholders}) AND embedding IS NOT NULL`,
        ...ids,
      )) as Array<{ id: string }>;
      return new Set(rows.map((r) => r.id));
    },

    async create(data) {
      const article = await prisma.legalCorpus.create({
        data: {
          id: data.id,
          lawName: data.lawName,
          lawNameEn: data.lawNameEn,
          lawNumber: data.lawNumber,
          lawType: data.lawType,
          jurisdictionCode: data.jurisdictionCode,
          articleNumber: data.articleNumber,
          title: data.title,
          content: data.content,
          metadata: data.metadata as object,
          status: data.status,
          effectiveFrom: data.effectiveFrom,
          amendedBy: data.amendedBy,
          supersededBy: data.supersededBy,
          sourceUrl: data.sourceUrl,
          lastCheckedAt: new Date(),
        },
      });
      return { id: article.id };
    },

    async update(id, data) {
      await prisma.legalCorpus.update({
        where: { id },
        data: {
          lawName: data.lawName,
          lawNameEn: data.lawNameEn,
          lawNumber: data.lawNumber,
          lawType: data.lawType,
          jurisdictionCode: data.jurisdictionCode,
          articleNumber: data.articleNumber,
          title: data.title,
          content: data.content,
          metadata: data.metadata as object,
          status: data.status,
          effectiveFrom: data.effectiveFrom,
          amendedBy: data.amendedBy,
          supersededBy: data.supersededBy,
          sourceUrl: data.sourceUrl,
          lastCheckedAt: new Date(),
        },
      });
    },

    async setEmbedding(id, vector) {
      const vec = "[" + vector.join(",") + "]";
      await prisma.$executeRawUnsafe(
        `UPDATE "LegalCorpus" SET embedding = $1::vector WHERE id = $2`,
        vec,
        id,
      );
    },

    async countByLaw(lawNames) {
      if (lawNames.length === 0) return [];
      const wanted = new Set(lawNames.map((n) => n.trim().toLowerCase()));
      const grouped = await prisma.legalCorpus.groupBy({
        by: ["lawName"],
        _count: { _all: true },
      });
      return grouped
        .filter((g) => wanted.has(g.lawName.trim().toLowerCase()))
        .map((g) => ({ lawName: g.lawName, count: g._count._all }));
    },

    async totalCount() {
      return prisma.legalCorpus.count();
    },
  };
}

export interface RunCorpusImportFromTextInput {
  text: string;
  format?: CorpusImportFormat | string | null;
  dryRun: boolean;
  actorId: string;
  req?: Request;
  /** Stamped on rows without a jurisdictionCode column/value (default "AE"). */
  jurisdictionCode?: string;
}

export interface RunCorpusImportFromTextOutput {
  result: CorpusImportResult;
  /** File-level parse errors; when non-empty nothing was imported. */
  fileErrors: string[];
}

/**
 * Parse + (dry-run preview | import) + audit. Audit failures never break
 * the import (the shared `audit()` helper is best-effort by design).
 */
export async function runCorpusImportFromText(
  input: RunCorpusImportFromTextInput,
): Promise<RunCorpusImportFromTextOutput> {
  const parsed = parseCorpusImport(
    input.text,
    typeof input.format === "string" ? input.format : null,
    { defaultJurisdictionCode: input.jurisdictionCode },
  );

  if (parsed.fileErrors.length > 0) {
    return {
      result: {
        dryRun: input.dryRun,
        totalRows: 0,
        validRows: 0,
        errorRows: 0,
        added: 0,
        updated: 0,
        skipped: 0,
        failed: 0,
        embeddings: { attempted: 0, succeeded: 0, failed: 0, skipped: 0 },
        plannedCreate: 0,
        plannedUpdate: 0,
        plannedSkip: 0,
        totalsByLaw: [],
        totalArticles: 0,
        rows: [],
      },
      fileErrors: parsed.fileErrors,
    };
  }

  const db = createPrismaCorpusImportDb();
  const result = await runCorpusImport(parsed, db, {
    dryRun: input.dryRun,
    source: "admin-bulk-import",
    // Reuse the existing Gemini embedding logic; the engine adds the
    // batching / retries / rate-limit on top of this single-attempt fn.
    embedFn: isGeminiConfigured()
      ? async (text) => {
          const r = await generateEmbeddingDetailed(text);
          return r.ok ? { ok: true, vector: r.vector } : { ok: false, error: r.error };
        }
      : null,
  });

  await audit(
    input.dryRun ? "corpus.import_preview" : "corpus.imported",
    "LegalCorpus",
    "bulk-import",
    {
      actorId: input.actorId,
      ip: input.req ? clientIpFrom(input.req) : undefined,
      userAgent: input.req?.headers.get("user-agent") ?? undefined,
      reasonCode: input.dryRun ? "corpus_bulk_import_dry_run" : "corpus_bulk_import",
      after: {
        format: parsed.format,
        jurisdictionCode: input.jurisdictionCode ?? null,
        totalRows: result.totalRows,
        validRows: result.validRows,
        errorRows: result.errorRows,
        added: result.added,
        updated: result.updated,
        skipped: result.skipped,
        failed: result.failed,
        embeddingsFailed: result.embeddings.failed,
        plannedCreate: result.plannedCreate,
        plannedUpdate: result.plannedUpdate,
        plannedSkip: result.plannedSkip,
        totalArticles: result.totalArticles,
      },
    },
    result.failed === 0,
  );

  return { result, fileErrors: [] };
}
