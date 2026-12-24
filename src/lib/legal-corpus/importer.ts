/**
 * Bulk-import engine for the UAE law library (LegalCorpus).
 *
 * Shared by the admin API route and the CLI script — both inject their own
 * DB adapter + embedding function, so this module stays free of Prisma /
 * Next.js / `server-only` imports and is unit-testable with fakes.
 *
 * Behaviour (mirrors the established ingest logic in
 * `scripts/ingest-laws.ts` and `src/app/api/admin/bootstrap/route.ts`):
 *   - Upsert by (lawName, articleNumber): an existing row with that key is
 *     updated in place (never duplicated); the DB also carries a unique
 *     index `LegalCorpus_law_article_uniq` (prisma/setup.sql + migrations)
 *     as a backstop, and creates use a deterministic id so a concurrent
 *     duplicate create collides and falls back to update.
 *   - Embeddings are written via raw SQL (`embedding = $1::vector`) because
 *     the pgvector column is not in the Prisma schema.
 *   - The embedding text is `${lawName} ${articleNumber} ${title}. ${content}`
 *     — exactly what ingest-laws.ts / bootstrap embed, so imported rows are
 *     searchable identically to seeded rows.
 *   - Re-embedding only happens when the embedding text changed or the row
 *     has no embedding yet (unchanged re-imports cost no Gemini calls).
 *   - Embedding calls are processed in batches, sequentially, with a delay
 *     between calls (rate limit) and exponential-backoff retries.
 *
 * This module contains no legal text; it only persists rows parsed from a
 * file the operator provides.
 */

import { createHash } from "node:crypto";
import type { LegalCorpusStatus } from "./types";
import {
  corpusImportKey,
  type CorpusImportRowData,
  type ParseCorpusImportResult,
} from "./import-parse";

// ---------------------------------------------------------------------------
// Injected dependencies
// ---------------------------------------------------------------------------

export interface ExistingCorpusRow {
  id: string;
  lawName: string;
  lawNameEn: string | null;
  lawNumber: string | null;
  lawType: string;
  jurisdictionCode?: string | null;
  articleNumber: string | null;
  title: string | null;
  content: string;
  status: LegalCorpusStatus;
  effectiveFrom: Date | null;
  amendedBy: string | null;
  supersededBy: string | null;
  sourceUrl: string | null;
  metadata: unknown;
}

export interface CorpusWriteData extends CorpusImportRowData {
  metadata: Record<string, unknown>;
}

export interface CorpusImportDb {
  /** Existing rows matching any of the (lawName, articleNumber) keys. */
  findExistingByKeys(
    keys: Array<{ lawName: string; articleNumber: string }>,
  ): Promise<ExistingCorpusRow[]>;
  /** Ids (subset of the argument) that already have a pgvector embedding. */
  findEmbeddedIds(ids: string[]): Promise<Set<string>>;
  create(data: CorpusWriteData & { id: string }): Promise<{ id: string }>;
  update(id: string, data: CorpusWriteData): Promise<void>;
  setEmbedding(id: string, vector: number[]): Promise<void>;
  /** Current article counts for the given law names (DB casing returned). */
  countByLaw(lawNames: string[]): Promise<Array<{ lawName: string; count: number }>>;
  totalCount(): Promise<number>;
}

export type EmbedTextResult =
  | { ok: true; vector: number[] }
  | { ok: false; error: string };

/** Single-attempt embedding (e.g. `generateEmbeddingDetailed` from ai-gemini). */
export type EmbedTextFn = (text: string) => Promise<EmbedTextResult>;

// ---------------------------------------------------------------------------
// Options / report types
// ---------------------------------------------------------------------------

export interface CorpusImportEngineOptions {
  dryRun?: boolean;
  /** Rows processed per batch (embedding calls stay sequential inside a batch). */
  batchSize?: number;
  /** Delay between embedding calls, ms (rate limit). Default 250 (~4/s). */
  embedDelayMs?: number;
  embedMaxAttempts?: number;
  embedBackoffMs?: number;
  sleep?: (ms: number) => Promise<void>;
  /** Null/omitted = embeddings disabled (rows are saved without vectors). */
  embedFn?: EmbedTextFn | null;
  now?: () => Date;
  /** Value written to row metadata, e.g. "bulk-import" (API) or "cli-import". */
  source?: string;
  onProgress?: (message: string) => void;
}

export type CorpusImportRowAction = "create" | "update" | "skip" | "error";
export type CorpusImportRowOutcome = "added" | "updated" | "skipped" | "failed";

export interface CorpusImportRowResult {
  row: number;
  lawName: string;
  articleNumber: string;
  lawType: string;
  status: LegalCorpusStatus;
  action: CorpusImportRowAction;
  /** Real runs only; dry-run rows carry `action` + `errors` instead. */
  outcome?: CorpusImportRowOutcome;
  detail?: string;
  errors?: string[];
  existingId?: string | null;
  embedded?: boolean;
}

export interface CorpusImportResult {
  dryRun: boolean;
  totalRows: number;
  validRows: number;
  errorRows: number;
  /** Real-run counters (0 in dry-run). Invalid + unchanged rows count as skipped. */
  added: number;
  updated: number;
  skipped: number;
  failed: number;
  embeddings: { attempted: number; succeeded: number; failed: number; skipped: number };
  /** Dry-run planned counters (0 in a real run). */
  plannedCreate: number;
  plannedUpdate: number;
  plannedSkip: number;
  /** Article counts per law after the run (current counts in dry-run). */
  totalsByLaw: Array<{ lawName: string; count: number }>;
  totalArticles: number;
  rows: CorpusImportRowResult[];
}

// ---------------------------------------------------------------------------
// Helpers (exported for tests / reuse)
// ---------------------------------------------------------------------------

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Deterministic id for rows created by the importer (stable across re-imports). */
export function deterministicImportId(
  data: Pick<CorpusImportRowData, "lawName" | "articleNumber">,
): string {
  const hex = createHash("sha256").update(corpusImportKey(data)).digest("hex");
  return `import-${hex.slice(0, 24)}`;
}

/** The exact text ingest-laws.ts / bootstrap embed for a provision. */
export function corpusEmbeddingText(
  data: Pick<CorpusImportRowData, "lawName" | "articleNumber" | "title" | "content">,
): string {
  return `${data.lawName} ${data.articleNumber} ${data.title ?? ""}. ${data.content}`;
}

function datesEqual(a: Date | null, b: Date | null): boolean {
  if (a === null || b === null) return a === b;
  return a.getTime() === b.getTime();
}

/** Extract metadata.verified from a stored row (null = not recorded). */
export function verifiedFromMetadata(metadata: unknown): boolean | null {
  if (metadata && typeof metadata === "object" && !Array.isArray(metadata)) {
    const v = (metadata as Record<string, unknown>).verified;
    if (v === true || v === false) return v;
  }
  return null;
}

/** True when every imported field already matches the stored row. */
export function isCorpusRowIdentical(
  existing: ExistingCorpusRow,
  data: CorpusImportRowData,
): boolean {
  return (
    existing.lawName === data.lawName &&
    existing.lawNameEn === data.lawNameEn &&
    existing.lawNumber === data.lawNumber &&
    existing.lawType === data.lawType &&
    (existing.jurisdictionCode ?? "AE") === data.jurisdictionCode &&
    verifiedFromMetadata(existing.metadata) === data.verified &&
    existing.articleNumber === data.articleNumber &&
    existing.title === data.title &&
    existing.content === data.content &&
    existing.status === data.status &&
    datesEqual(existing.effectiveFrom, data.effectiveFrom) &&
    existing.amendedBy === data.amendedBy &&
    existing.supersededBy === data.supersededBy &&
    existing.sourceUrl === data.sourceUrl
  );
}

function embeddingFieldsChanged(
  existing: ExistingCorpusRow,
  data: CorpusImportRowData,
): boolean {
  return (
    existing.lawName !== data.lawName ||
    existing.articleNumber !== data.articleNumber ||
    existing.title !== data.title ||
    existing.content !== data.content
  );
}

/**
 * Call the single-attempt embed fn with bounded retries + exponential
 * backoff. A missing API key is not retried (it will not fix itself).
 */
export async function embedWithRetries(
  embedFn: EmbedTextFn,
  text: string,
  opts: { maxAttempts?: number; backoffMs?: number; sleep?: (ms: number) => Promise<void> } = {},
): Promise<EmbedTextResult> {
  const maxAttempts = Math.max(1, opts.maxAttempts ?? 3);
  const backoffMs = opts.backoffMs ?? 500;
  const sleep = opts.sleep ?? defaultSleep;
  let lastError = "unknown embedding error";

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const r = await embedFn(text);
      if (r.ok) return r;
      else {
        lastError = r.error;
        if (/GEMINI_API_KEY is not set/i.test(r.error)) break;
      }
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
    }
    if (attempt < maxAttempts) await sleep(backoffMs * 2 ** (attempt - 1));
  }
  return { ok: false, error: lastError };
}

function isUniqueViolation(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  if (code === "P2002") return true;
  const msg = e instanceof Error ? e.message : String(e);
  return /unique|duplicate key/i.test(msg);
}

function mergeMetadata(existing: unknown, source: string, batchId: string, now: Date): Record<string, unknown> {
  const base =
    existing && typeof existing === "object" && !Array.isArray(existing)
      ? (existing as Record<string, unknown>)
      : {};
  return { ...base, source, batchId, importedAt: now.toISOString() };
}

// ---------------------------------------------------------------------------
// Engine
// ---------------------------------------------------------------------------

export async function runCorpusImport(
  parsed: ParseCorpusImportResult,
  db: CorpusImportDb,
  opts: CorpusImportEngineOptions = {},
): Promise<CorpusImportResult> {
  const dryRun = opts.dryRun === true;
  const batchSize = Math.max(1, opts.batchSize ?? 10);
  const embedDelayMs = opts.embedDelayMs ?? 250;
  const sleep = opts.sleep ?? defaultSleep;
  const now = opts.now ?? (() => new Date());
  const source = opts.source ?? "bulk-import";
  const runStartedAt = now();
  const batchId = `imp_${runStartedAt.getTime().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

  const validParsed = parsed.rows.filter((r) => r.data && r.errors.length === 0);
  const invalidParsed = parsed.rows.filter((r) => !r.data || r.errors.length > 0);

  // --- Load existing rows for every valid key (one batch query) ----------
  const keys = validParsed.map((r) => ({
    lawName: r.data!.lawName,
    articleNumber: r.data!.articleNumber,
  }));
  const existingRows = keys.length > 0 ? await db.findExistingByKeys(keys) : [];
  const existingByKey = new Map<string, ExistingCorpusRow>();
  for (const row of existingRows) {
    if (!row.articleNumber) continue;
    const key = corpusImportKey({ lawName: row.lawName, articleNumber: row.articleNumber });
    if (!existingByKey.has(key)) existingByKey.set(key, row); // earliest created wins
  }
  const existingIds = [...existingByKey.values()].map((r) => r.id);
  const embeddedIds =
    existingIds.length > 0 ? await db.findEmbeddedIds(existingIds) : new Set<string>();

  // --- Plan one action per valid row --------------------------------------
  type Planned = {
    parsedRow: (typeof validParsed)[number];
    data: CorpusImportRowData;
    existing: ExistingCorpusRow | null;
    action: "create" | "update" | "skip";
    needsEmbed: boolean;
  };
  const plan: Planned[] = validParsed.map((parsedRow) => {
    const data = parsedRow.data!;
    const existing = existingByKey.get(corpusImportKey(data)) ?? null;
    if (!existing) return { parsedRow, data, existing, action: "create", needsEmbed: true };
    const identical = isCorpusRowIdentical(existing, data);
    const needsEmbed = embeddingFieldsChanged(existing, data) || !embeddedIds.has(existing.id);
    if (identical && !needsEmbed) return { parsedRow, data, existing, action: "skip", needsEmbed: false };
    // Changed fields, or identical fields but a missing embedding to fill in.
    return { parsedRow, data, existing, action: "update", needsEmbed };
  });

  const affectedLaws = [...new Set(validParsed.map((r) => r.data!.lawName))];

  const rowResults: CorpusImportRowResult[] = [];
  // Invalid rows first (stable order by row number when we sort at the end).
  for (const r of invalidParsed) {
    rowResults.push({
      row: r.row,
      lawName: r.data?.lawName ?? "(invalid row)",
      articleNumber: r.data?.articleNumber ?? "",
      lawType: r.data?.lawType ?? "",
      status: r.data?.status ?? "in_force",
      action: "error",
      outcome: dryRun ? undefined : "skipped",
      errors: r.errors,
      existingId: null,
    });
  }

  const embeddings = { attempted: 0, succeeded: 0, failed: 0, skipped: 0 };

  if (dryRun) {
    for (const p of plan) {
      rowResults.push({
        row: p.parsedRow.row,
        lawName: p.data.lawName,
        articleNumber: p.data.articleNumber,
        lawType: p.data.lawType,
        status: p.data.status,
        action: p.action,
        existingId: p.existing?.id ?? null,
        detail: [
          p.action === "skip" ? "unchanged" : undefined,
          ...(p.parsedRow.warnings ?? []),
        ]
          .filter(Boolean)
          .join("; ") || undefined,
      });
    }
    rowResults.sort((a, b) => a.row - b.row);
    return {
      dryRun: true,
      totalRows: parsed.rows.length,
      validRows: validParsed.length,
      errorRows: invalidParsed.length,
      added: 0,
      updated: 0,
      skipped: 0,
      failed: 0,
      embeddings,
      plannedCreate: plan.filter((p) => p.action === "create").length,
      plannedUpdate: plan.filter((p) => p.action === "update").length,
      plannedSkip: plan.filter((p) => p.action === "skip").length,
      totalsByLaw: await db.countByLaw(affectedLaws),
      totalArticles: await db.totalCount(),
      rows: rowResults,
    };
  }

  // --- Real run: batched, sequential writes + embedding calls -------------
  let added = 0;
  let updated = 0;
  let failed = 0;

  const doEmbed = async (targetId: string, data: CorpusImportRowData): Promise<boolean> => {
    if (!opts.embedFn) {
      embeddings.skipped++;
      return false;
    }
    embeddings.attempted++;
    const res = await embedWithRetries(opts.embedFn, corpusEmbeddingText(data), {
      maxAttempts: opts.embedMaxAttempts ?? 3,
      backoffMs: opts.embedBackoffMs ?? 500,
      sleep,
    });
    if (!res.ok || res.vector.length !== 768) {
      embeddings.failed++;
      return false;
    }
    await db.setEmbedding(targetId, res.vector);
    embeddedIds.add(targetId);
    embeddings.succeeded++;
    return true;
  };

  for (let start = 0; start < plan.length; start += batchSize) {
    const batch = plan.slice(start, start + batchSize);
    opts.onProgress?.(
      `batch ${Math.floor(start / batchSize) + 1}: rows ${start + 1}–${start + batch.length} of ${plan.length}`,
    );

    for (const p of batch) {
      const base: CorpusImportRowResult = {
        row: p.parsedRow.row,
        lawName: p.data.lawName,
        articleNumber: p.data.articleNumber,
        lawType: p.data.lawType,
        status: p.data.status,
        action: p.action,
        existingId: p.existing?.id ?? null,
      };

      const parseWarnings = p.parsedRow.warnings?.join("; ") || undefined;

      if (p.action === "skip") {
        rowResults.push({
          ...base,
          outcome: "skipped",
          detail: ["unchanged", parseWarnings].filter(Boolean).join("; "),
        });
        continue;
      }

      try {
        let targetId: string;
        let outcome: "added" | "updated";
        const writeData: CorpusWriteData = {
          ...p.data,
          metadata: {
            ...mergeMetadata(p.existing?.metadata, source, batchId, now()),
            // An explicit verified flag in the file wins; null preserves any
            // flag already recorded on the existing row.
            ...(p.data.verified !== null ? { verified: p.data.verified } : {}),
          },
        };

        if (p.action === "create") {
          try {
            const created = await db.create({ ...writeData, id: deterministicImportId(p.data) });
            targetId = created.id;
            outcome = "added";
          } catch (e) {
            if (!isUniqueViolation(e)) throw e;
            // Lost a create race (unique index / deterministic id): update instead.
            const [raced] = await db.findExistingByKeys([
              { lawName: p.data.lawName, articleNumber: p.data.articleNumber },
            ]);
            if (!raced) throw e;
            await db.update(raced.id, writeData);
            targetId = raced.id;
            outcome = "updated";
          }
        } else {
          await db.update(p.existing!.id, writeData);
          targetId = p.existing!.id;
          outcome = "updated";
        }

        let embedded = false;
        let detail: string | undefined = parseWarnings;
        if (p.needsEmbed) {
          embedded = await doEmbed(targetId, p.data);
          if (!embedded) {
            const embedNote = opts.embedFn
              ? "saved without embedding (embedding failed — re-import to retry)"
              : "saved without embedding (embeddings not configured)";
            detail = [parseWarnings, embedNote].filter(Boolean).join("; ");
          }
          if (embedDelayMs > 0) await sleep(embedDelayMs);
        }

        if (outcome === "added") added++;
        else updated++;
        rowResults.push({ ...base, action: outcome === "added" ? "create" : "update", outcome, detail, embedded });
      } catch (e) {
        failed++;
        rowResults.push({
          ...base,
          outcome: "failed",
          detail: e instanceof Error ? e.message.slice(0, 300) : String(e).slice(0, 300),
        });
      }
    }
  }

  const skippedCount =
    invalidParsed.length + plan.filter((p) => p.action === "skip").length;

  rowResults.sort((a, b) => a.row - b.row);
  return {
    dryRun: false,
    totalRows: parsed.rows.length,
    validRows: validParsed.length,
    errorRows: invalidParsed.length,
    added,
    updated,
    skipped: skippedCount,
    failed,
    embeddings,
    plannedCreate: 0,
    plannedUpdate: 0,
    plannedSkip: 0,
    totalsByLaw: await db.countByLaw(affectedLaws),
    totalArticles: await db.totalCount(),
    rows: rowResults,
  };
}
