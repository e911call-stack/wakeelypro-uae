// scripts/import-laws.ts
//
// Bulk-import UAE law articles (LegalCorpus) from a CSV or JSON file
// provided by the operator. This is the CLI twin of the admin importer at
// POST /api/admin/law/import — both share the parser
// (src/lib/legal-corpus/import-parse.ts) and the engine
// (src/lib/legal-corpus/importer.ts); only the DB wiring and the embedding
// call differ, because src/lib modules are `server-only` and cannot be
// imported under tsx (exactly why scripts/ingest-laws.ts carries its own
// embed() implementation — the single-attempt fetch below mirrors it and
// the engine adds retries/rate-limiting around it).
//
// Usage:
//   npm run corpus:import -- <file.csv|file.json> [--dry-run]
//   DATABASE_URL=... GEMINI_API_KEY=... npx tsx scripts/import-laws.ts laws.csv --dry-run
//
// Options:
//   --dry-run            Preview only: validate + diff against the DB, write nothing.
//   --format csv|json    Force a format (default: from file extension / content).
//   --batch-size N       Rows per batch (default 10).
//   --embed-delay-ms N   Delay between embedding calls (default 250).
//   --no-embed           Save rows without generating embeddings.
//   --jurisdiction CODE  Jurisdiction stamped on rows with no jurisdictionCode
//                        column/value (AE|AE-DU|AE-AZ|AE-SH|AE-AJ|AE-FU|AE-RK|AE-UQ;
//                        default env CORPUS_JURISDICTION, else AE). Use e.g.
//                        --jurisdiction AE-DU for legal-rag/data/site-export/dubai.csv
//                        files exported before the jurisdictionCode column existed.
//   --actor-id ID        Audit-log actor (default: CORPUS_IMPORT_ACTOR_ID env, else null).
//
// Upserts by (lawName, articleNumber) — re-importing the same file updates
// in place and never duplicates. Every run (including dry-runs) writes an
// AuditLog entry. Exit code is non-zero when any row fails to save.

import { readFileSync } from "node:fs";
import { extname } from "node:path";
import { PrismaClient } from "@prisma/client";
import {
  parseCorpusImport,
  type CorpusImportFormat,
} from "../src/lib/legal-corpus/import-parse";
import {
  runCorpusImport,
  type CorpusImportDb,
  type ExistingCorpusRow,
} from "../src/lib/legal-corpus/importer";

const EMBED_MODEL = process.env.GEMINI_EMBED_MODEL || "gemini-embedding-001";
const EMBED_DIM = 768;

function printUsage(): void {
  console.log(
    [
      "Usage: npm run corpus:import -- <file.csv|file.json> [options]",
      "",
      "  --dry-run            Preview only — validate + diff, write nothing",
      "  --format csv|json    Force format (default: detect from extension/content)",
      "  --batch-size N       Rows per batch (default 10)",
      "  --embed-delay-ms N   Delay between embedding calls (default 250)",
      "  --no-embed           Save rows without embeddings",
      "  --jurisdiction CODE  Default jurisdiction for rows without one (default AE)",
      "  --actor-id ID        Audit actor id (default: CORPUS_IMPORT_ACTOR_ID)",
      "  -h, --help           Show this help",
      "",
      "Columns: lawName, lawNameEn, lawNumber, lawType, articleNumber, title, content,",
      "status, effectiveFrom, amendedBy, supersededBy, sourceUrl, jurisdictionCode, verified",
    ].join("\n"),
  );
}

interface CliOptions {
  file: string | null;
  dryRun: boolean;
  format: CorpusImportFormat | null;
  batchSize: number;
  embedDelayMs: number;
  noEmbed: boolean;
  jurisdictionCode?: string;
  actorId: string | null;
  help: boolean;
}

function parseArgs(argv: string[]): CliOptions | null {
  const opts: CliOptions = {
    file: null,
    dryRun: false,
    format: null,
    batchSize: 10,
    embedDelayMs: 250,
    noEmbed: false,
    jurisdictionCode: process.env.CORPUS_JURISDICTION || undefined,
    actorId: process.env.CORPUS_IMPORT_ACTOR_ID ?? null,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "-h" || a === "--help") opts.help = true;
    else if (a === "--dry-run") opts.dryRun = true;
    else if (a === "--no-embed") opts.noEmbed = true;
    else if (a === "--format") {
      const v = argv[++i];
      if (v !== "csv" && v !== "json") return null;
      opts.format = v;
    } else if (a === "--batch-size") {
      const v = Number(argv[++i]);
      if (!Number.isInteger(v) || v < 1) return null;
      opts.batchSize = v;
    } else if (a === "--embed-delay-ms") {
      const v = Number(argv[++i]);
      if (!Number.isInteger(v) || v < 0) return null;
      opts.embedDelayMs = v;
    } else if (a === "--actor-id") {
      opts.actorId = argv[++i] ?? null;
    } else if (a === "--jurisdiction") {
      opts.jurisdictionCode = argv[++i] ?? undefined;
    } else if (a.startsWith("--")) {
      return null;
    } else if (!opts.file) {
      opts.file = a;
    } else {
      return null;
    }
  }
  return opts;
}

// Single-attempt embedding call — mirrors embed() in scripts/ingest-laws.ts
// (same endpoint/model/dimension); retries + rate-limiting live in the
// shared engine (embedWithRetries), so there is no double-retry here.
async function embedOnce(text: string): Promise<{ ok: true; vector: number[] } | { ok: false; error: string }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return { ok: false, error: "GEMINI_API_KEY is not set" };
  const cleaned = text.replace(/\s+/g, " ").trim().slice(0, 8000);
  try {
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${EMBED_MODEL}:embedContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: { parts: [{ text: cleaned }] },
          outputDimensionality: EMBED_DIM,
        }),
      },
    );
    if (!r.ok) return { ok: false, error: `HTTP ${r.status} from ${EMBED_MODEL}` };
    const j = (await r.json()) as { embedding?: { values?: number[] } };
    const v = j.embedding?.values;
    if (!v || v.length !== EMBED_DIM) return { ok: false, error: `Bad embedding dim: ${v?.length}` };
    return { ok: true, vector: v };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? `${e.name}: ${e.message}` : String(e) };
  }
}

function createDb(prisma: PrismaClient): CorpusImportDb {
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

async function main(): Promise<number> {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts || opts.help || !opts.file) {
    printUsage();
    return opts?.help ? 0 : 1;
  }

  if (!process.env.DATABASE_URL && !process.env.DIRECT_URL) {
    console.error("DATABASE_URL / DIRECT_URL is not set. Cannot connect to Postgres.");
    return 1;
  }

  let text: string;
  try {
    text = readFileSync(opts.file, "utf8");
  } catch (e) {
    console.error(`Cannot read ${opts.file}: ${e instanceof Error ? e.message : String(e)}`);
    return 1;
  }

  const formatHint =
    opts.format ?? (extname(opts.file).toLowerCase() === ".json" ? "json" : extname(opts.file).toLowerCase() === ".csv" ? "csv" : null);
  const parsed = parseCorpusImport(text, formatHint, { defaultJurisdictionCode: opts.jurisdictionCode });
  if (parsed.fileErrors.length > 0) {
    for (const e of parsed.fileErrors) console.error(`File error: ${e}`);
    return 1;
  }

  const prisma = new PrismaClient();
  try {
    const useEmbed = !opts.noEmbed && Boolean(process.env.GEMINI_API_KEY);
    if (!opts.dryRun && !useEmbed) {
      console.warn("GEMINI_API_KEY is not set (or --no-embed given) — rows will be saved without embeddings.");
    }

    const started = Date.now();
    const result = await runCorpusImport(parsed, createDb(prisma), {
      dryRun: opts.dryRun,
      batchSize: opts.batchSize,
      embedDelayMs: opts.embedDelayMs,
      source: "cli-import",
      embedFn: useEmbed ? embedOnce : null,
      onProgress: (msg) => console.log(`… ${msg}`),
    });
    const elapsed = ((Date.now() - started) / 1000).toFixed(1);

    // Audit — best-effort, mirrors src/lib/audit.ts (never fail the import
    // because the audit write failed; do warn loudly).
    try {
      const summary = {
        source: "cli-import",
        file: opts.file,
        format: parsed.format,
        jurisdictionCode: opts.jurisdictionCode ?? null,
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
      };
      await prisma.auditLog.create({
        data: {
          actorId: opts.actorId,
          action: opts.dryRun ? "corpus.import_preview" : "corpus.imported",
          entity: "LegalCorpus",
          entityId: "bulk-import",
          metadata: { ok: result.failed === 0, reasonCode: opts.dryRun ? "corpus_bulk_import_dry_run" : "corpus_bulk_import", ...summary } as object,
          after: summary as object,
          reasonCode: opts.dryRun ? "corpus_bulk_import_dry_run" : "corpus_bulk_import",
        },
      });
    } catch (e) {
      console.warn(`[audit] failed to persist corpus import entry: ${e instanceof Error ? e.message : String(e)}`);
    }

    if (opts.dryRun) {
      console.log(
        `\nDRY RUN (${elapsed}s) — nothing written.\n` +
          `  Rows: ${result.totalRows} total, ${result.validRows} valid, ${result.errorRows} with errors\n` +
          `  Would create ${result.plannedCreate}, update ${result.plannedUpdate}, skip ${result.plannedSkip} unchanged\n` +
          `  Current total in DB: ${result.totalArticles}`,
      );
    } else {
      console.log(
        `\nDone in ${elapsed}s.\n` +
          `  Added ${result.added}, updated ${result.updated}, skipped ${result.skipped}, failed ${result.failed}\n` +
          `  Embeddings: ${result.embeddings.succeeded} succeeded, ${result.embeddings.failed} failed, ${result.embeddings.skipped} skipped\n` +
          `  Total articles now: ${result.totalArticles}`,
      );
    }

    if (result.totalsByLaw.length > 0) {
      console.log("  Totals by law:");
      for (const t of result.totalsByLaw) console.log(`    ${t.lawName}: ${t.count}`);
    }

    for (const r of result.rows) {
      if (r.action === "error") {
        console.error(`  Row ${r.row}: ${(r.errors ?? []).join("; ")}`);
      } else if (r.outcome === "failed") {
        console.error(`  Row ${r.row} (${r.lawName} ${r.articleNumber}): FAILED — ${r.detail ?? ""}`);
      } else if (r.detail) {
        console.warn(`  Row ${r.row} (${r.lawName} ${r.articleNumber}): ${r.detail}`);
      }
    }

    return result.failed === 0 ? 0 : 1;
  } finally {
    await prisma.$disconnect();
  }
}

main()
  .then((code) => process.exit(code))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
