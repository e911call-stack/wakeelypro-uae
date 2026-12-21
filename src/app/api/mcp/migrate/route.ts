import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { guardAdminApi } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { audit } from "@/lib/audit";
import { PGVECTOR_SETUP_STATEMENTS } from "@/lib/pgvector-setup-sql";
import { detectMigrationStatus } from "@/lib/legal-corpus";

/**
 * Protected migrate / re-seed endpoint for the self-hosted law tool layer.
 *
 *   GET  /api/mcp/migrate
 *        → public, returns whether migration is needed (no auth required).
 *
 *   POST /api/mcp/migrate
 *        body: { action: "migrate" | "seed" | "migrate_and_seed", reembed?: boolean }
 *        → requires:
 *            (a) RAG_SEED_ENABLED=1 env var, AND
 *            (b) ADMIN session
 *
 * What each action does:
 *   - migrate:         ALTER TABLE LegalCorpus ADD COLUMN IF NOT EXISTS ... (idempotent)
 *                      + backfills status='in_force' and lastCheckedAt on existing rows.
 *   - seed:            Upserts CORPUS from data/uae-corpus.ts.
 *                      Re-embeds an article only if its content changed (or reembed=true).
 *   - migrate_and_seed: runs migrate then seed in one shot.
 *
 * The endpoint is intentionally idempotent — running it twice never breaks
 * data, and re-running after a schema bump re-asserts all columns.
 */

export const runtime = "nodejs";
export const maxDuration = 60;

// ---------------------------------------------------------------------------
// Migration SQL — mirrors prisma/migrations/20260802000000_legal_corpus_self_hosted_law_tools/migration.sql
// Kept in code so the API endpoint can run it without shelling out to prisma.
//
// IMPORTANT: Postgres (via Prisma's prepared-statement path) refuses
// multi-statement strings with "cannot insert multiple commands into a
// prepared statement". We split the migration into individual statements
// and run them one at a time via $executeRawUnsafe.
// ---------------------------------------------------------------------------

// Each entry is a single SQL statement. The enum-creation step is conditional
// because `CREATE TYPE` doesn't support `IF NOT EXISTS` — we check existence
// in JS land first (see runMigration below) to keep the array idempotent.
const MIGRATION_STATEMENTS: string[] = [
  // Add the v2 columns. ADD COLUMN IF NOT EXISTS is idempotent.
  `ALTER TABLE "LegalCorpus" ADD COLUMN IF NOT EXISTS "lawNameEn" TEXT`,
  `ALTER TABLE "LegalCorpus" ADD COLUMN IF NOT EXISTS "effectiveFrom" TIMESTAMP(3)`,
  `ALTER TABLE "LegalCorpus" ADD COLUMN IF NOT EXISTS "effectiveTo" TIMESTAMP(3)`,
  `ALTER TABLE "LegalCorpus" ADD COLUMN IF NOT EXISTS "amendedBy" TEXT`,
  `ALTER TABLE "LegalCorpus" ADD COLUMN IF NOT EXISTS "supersededBy" TEXT`,
  `ALTER TABLE "LegalCorpus" ADD COLUMN IF NOT EXISTS "sourceUrl" TEXT`,
  `ALTER TABLE "LegalCorpus" ADD COLUMN IF NOT EXISTS "lastCheckedAt" TIMESTAMP(3)`,

  // Backfill defaults so no row ever has NULL status / lastCheckedAt.
  `UPDATE "LegalCorpus" SET "status" = 'in_force' WHERE "status" IS NULL`,
  `UPDATE "LegalCorpus" SET "lastCheckedAt" = NOW() WHERE "lastCheckedAt" IS NULL`,

  // Indexes (idempotent via IF NOT EXISTS).
  `CREATE INDEX IF NOT EXISTS "LegalCorpus_status_idx" ON "LegalCorpus"("status")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "LegalCorpus_law_article_uniq"
     ON "LegalCorpus" ("lawName", "articleNumber")`,
];

// The status column needs special handling: it depends on the
// LegalCorpusStatus enum existing, AND it has a default + NOT NULL constraint.
// We add it AFTER creating the enum (see runMigration).
const ADD_STATUS_COLUMN_SQL = `ALTER TABLE "LegalCorpus" ADD COLUMN IF NOT EXISTS "status" "LegalCorpusStatus" NOT NULL DEFAULT 'in_force'`;

// ---------------------------------------------------------------------------
// pgvector setup — F10: statements come from the SINGLE SOURCE OF TRUTH in
// src/lib/pgvector-setup-sql.ts, which is parity-tested against the canonical
// migration prisma/migrations/20261019000001_pgvector_and_constraints/ in CI.
// No more inline SQL copies in route handlers.
//
// The `embedding` column + HNSW index are NOT part of the Prisma schema
// (pgvector types aren't natively supported by Prisma 5). Normally the
// migration creates them via `prisma migrate deploy`; this endpoint can
// still self-heal them idempotently so the seed step never crashes with
// "column embedding does not exist". That keeps the migrate endpoint a true
// one-click path even when migrations were skipped.
// ---------------------------------------------------------------------------

// pgvector dims (matches gemini-embedding-001) are owned by the canonical
// SQL in src/lib/pgvector-setup-sql.ts — no local constant needed any more.

/**
 * Hard timeout wrapper — prevents any single DB operation from hanging
 * the entire request. We cap each operation at 5s so the total stays
 * well under Vercel's 60s function limit, leaving room to return JSON.
 */
function withTimeout<T>(p: Promise<T>, ms = 5_000): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`Timed out after ${ms}ms`)), ms);
    p.then(
      (v) => { clearTimeout(t); resolve(v); },
      (e) => { clearTimeout(t); reject(e); },
    );
  });
}

async function ensureVectorInfrastructure(log: string[]): Promise<void> {
  // F10: run the canonical, idempotent, non-destructive statements one at a
  // time (Prisma's prepared-statement path refuses multi-statement strings).
  // Each statement is individually non-fatal so one permission hiccup on a
  // locked-down role doesn't abort the whole self-heal pass.
  for (const stmt of PGVECTOR_SETUP_STATEMENTS) {
    const label = stmt.replace(/\s+/g, " ").slice(0, 48);
    try {
      await withTimeout(prisma.$executeRawUnsafe(stmt));
      log.push(`  ✓ ${label}…`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      log.push(`  • ${label}… -> ${msg.slice(0, 80)}`);
    }
  }

  // match_legal_corpus() is created by the canonical migration. It is
  // intentionally NOT run here: Prisma's prepared-statement parser mishandles
  // the dollar-quoted function body, and creating it via $executeRawUnsafe
  // has been unreliable. If it's missing (operator skipped migrate deploy),
  // searchLegislation creates it lazily (src/lib/legal-corpus/uae-law.ts).
  log.push("  ℹ match_legal_corpus() ensured by migrations / lazy creation");
}
// ---------------------------------------------------------------------------
// GET — migration status. Anyone may learn whether a migration is pending
// (a boolean, no internals). Schema and corpus details, and the error payload,
// are returned only to an ADMIN session, so the public endpoint does not
// disclose database layout or corpus size.
// ---------------------------------------------------------------------------

export async function GET() {
  try {
    const isAdmin = (await guardAdminApi()).ok;
    const r = await detectMigrationStatus();
    if (!r.ok) {
      if (!isAdmin) {
        return NextResponse.json({ migrationNeeded: true }, { status: 503 });
      }
      return NextResponse.json(
        { migrationNeeded: true, error: r.error.toJSON() },
        { status: 503 },
      );
    }
    if (!isAdmin) {
      return NextResponse.json({ migrationNeeded: r.value.migrationNeeded });
    }
    return NextResponse.json({
      migrationNeeded: r.value.migrationNeeded,
      reasons: r.value.reasons,
      columnsPresent: r.value.columnsPresent,
      totalArticles: r.value.totalArticles,
      inForceArticles: r.value.inForceArticles,
      withEmbeddings: r.value.withEmbeddings,
      hint: r.value.migrationNeeded
        ? "POST /api/mcp/migrate with RAG_SEED_ENABLED=1 and an ADMIN session to apply."
        : "All schema columns are present. Re-seed only if you changed data/uae-corpus.ts.",
    });
  } catch (e) {
    return handleApiError("mcp/migrate:GET", e);
  }
}

// ---------------------------------------------------------------------------
// POST — protected migrate / seed
// ---------------------------------------------------------------------------

const PostSchema = z.object({
  action: z.enum(["migrate", "seed", "migrate_and_seed", "embed_batch", "seed_batch"]).default("migrate_and_seed"),
  reembed: z.boolean().default(false),
  batchSize: z.number().int().min(1).max(20).default(15),
});

export async function POST(req: Request) {
  try {
    // ---- Guard 1: env flag ----
    if (process.env.RAG_SEED_ENABLED !== "1") {
      return NextResponse.json(
        {
          error: "rag_seed_disabled",
          message:
            "Set RAG_SEED_ENABLED=1 in your environment before running migrate/seed. Set it back to 0 after the run completes.",
        },
        { status: 403 },
      );
    }

    // ---- Guard 2: ADMIN session ----
    // C4: this endpoint runs raw DDL, so it must not trust the JWT role claim
    // (valid for 7 days after a demotion). guardAdminApi re-reads role,
    // sessionVersion and revokedAt from the DB and enforces admin 2FA.
    const guard = await guardAdminApi();
    if (!guard.ok) return guard.response;
    // guardAdminApi returns the verified session — bind it for the audit calls below.
    const session = guard.session;

    const json = await req.json().catch(() => ({}));
    const parsed = PostSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "invalid_request", details: parsed.error.flatten() },
        { status: 400 },
      );
    }
    const { action, reembed, batchSize } = parsed.data;

    const log: string[] = [];

    // ---- Step 1: migrate (if requested) ----
    if (action === "migrate" || action === "migrate_and_seed") {
      log.push("→ Running idempotent ALTER TABLE migration…");
      try {
        // 1a. Create the LegalCorpusStatus enum if it doesn't exist.
        const enumExistsRows = await withTimeout(prisma.$queryRawUnsafe<Array<{ exists: boolean }>>(
          `SELECT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'LegalCorpusStatus') AS exists`,
        ));
        if (!enumExistsRows[0]?.exists) {
          await withTimeout(prisma.$executeRawUnsafe(
            `CREATE TYPE "LegalCorpusStatus" AS ENUM ('in_force', 'amended', 'repealed', 'superseded')`,
          ));
          log.push("  ✓ Created LegalCorpusStatus enum");
        } else {
          log.push("  • LegalCorpusStatus enum already exists");
        }

        // 1b. Add the status column (depends on the enum).
        await withTimeout(prisma.$executeRawUnsafe(ADD_STATUS_COLUMN_SQL));
        log.push("  ✓ status column asserted");

        // 1c. Run each remaining migration statement individually with
        // per-statement logging so we can see exactly where it hangs if
        // it hangs. Each statement is idempotent (IF NOT EXISTS).
        for (let i = 0; i < MIGRATION_STATEMENTS.length; i++) {
          const stmt = MIGRATION_STATEMENTS[i];
          const preview = stmt.replace(/\s+/g, " ").slice(0, 70);
          try {
            await withTimeout(prisma.$executeRawUnsafe(stmt));
            log.push(`  ✓ [${i + 1}/${MIGRATION_STATEMENTS.length}] ${preview}…`);
          } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            log.push(`  • [${i + 1}/${MIGRATION_STATEMENTS.length}] ${preview}… → ${msg.slice(0, 80)}`);
            // Non-fatal — continue with the rest
          }
        }

        // 1d. Ensure the pgvector infrastructure (embedding column + HNSW index).
        log.push("→ Asserting pgvector infrastructure…");
        await ensureVectorInfrastructure(log);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        log.push(`  ✗ Migration failed: ${msg}`);
        await audit("migrate.fail", "LegalCorpus", "", { actorId: session.id, action, reason: msg }, false);
        return NextResponse.json(
          { error: "migration_failed", reason: msg, log },
          { status: 500 },
        );
      }
    }

    // ---- Step 2: seed (full seed, only if action === "seed") ----
    // NOTE: migrate_and_seed no longer does the seed — it only does schema +
    // pgvector. The seed is done via the separate seed_batch action (resumable,
    // 15 articles per click) to stay within Vercel's function timeout.
    if (action === "seed") {
      log.push("→ Asserting pgvector infrastructure (seed-only path)…");
      try {
        await ensureVectorInfrastructure(log);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        log.push(`  • vector infrastructure check failed: ${msg.slice(0, 120)}`);
      }

      log.push("→ Re-seeding ALL corpus text (this may be slow)…");
      try {
        const { CORPUS, withCorpusDefaults } = await import("../../../../../data/uae-corpus");

        let upserted = 0;
        let failed = 0;
        for (const raw of CORPUS) {
          const a = withCorpusDefaults(raw);
          try {
            await withTimeout(prisma.legalCorpus.upsert({
              where: { id: a.id },
              update: {
                lawName: a.lawName,
                lawNameEn: a.lawNameEn ?? null,
                lawNumber: a.lawNumber ?? null,
                lawType: a.lawType,
                articleNumber: a.articleNumber,
                title: a.title,
                content: a.content,
                metadata: a.metadata ?? { source: "manual-curation" } as object,
                status: a.status,
                effectiveFrom: a.effectiveFrom ? new Date(a.effectiveFrom) : null,
                effectiveTo: a.effectiveTo ? new Date(a.effectiveTo) : null,
                amendedBy: a.amendedBy ?? null,
                supersededBy: a.supersededBy ?? null,
                sourceUrl: a.sourceUrl ?? null,
                lastCheckedAt: a.lastCheckedAt ? new Date(a.lastCheckedAt) : new Date(),
              },
              create: {
                id: a.id,
                lawName: a.lawName,
                lawNameEn: a.lawNameEn ?? null,
                lawNumber: a.lawNumber ?? null,
                lawType: a.lawType,
                articleNumber: a.articleNumber,
                title: a.title,
                content: a.content,
                metadata: a.metadata ?? { source: "manual-curation" } as object,
                status: a.status,
                effectiveFrom: a.effectiveFrom ? new Date(a.effectiveFrom) : null,
                effectiveTo: a.effectiveTo ? new Date(a.effectiveTo) : null,
                amendedBy: a.amendedBy ?? null,
                supersededBy: a.supersededBy ?? null,
                sourceUrl: a.sourceUrl ?? null,
                lastCheckedAt: a.lastCheckedAt ? new Date(a.lastCheckedAt) : new Date(),
              },
            }));
            upserted++;
          } catch (e) {
            failed++;
            const msg = e instanceof Error ? e.message : String(e);
            log.push(`  • Failed ${a.id}: ${msg.slice(0, 80)}`);
          }
        }
        log.push(`  ✓ Upserted ${upserted}/${CORPUS.length} articles (${failed} failed)`);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        log.push(`  ✗ Seed failed: ${msg}`);
        await audit("seed.fail", "LegalCorpus", "", { actorId: session.id, action, reason: msg }, false);
        return NextResponse.json(
          { error: "seed_failed", reason: msg, log },
          { status: 500 },
        );
      }
    }

    // ---- Step 2b: seed_batch (resumable, 15 articles per click) ----
    // This is the recommended way to seed — each click processes a small
    // batch and stays well within Vercel's function timeout. Click until
    // "remaining" hits 0.
    if (action === "seed_batch") {
      log.push(`→ Seeding corpus text (batch size: ${batchSize})…`);
      try {
        const { CORPUS, withCorpusDefaults } = await import("../../../../../data/uae-corpus");

        // Find which articles need seeding: check which IDs are missing
        // from the DB, or whose content differs from the seed file.
        const existingRows = await withTimeout(prisma.$queryRawUnsafe<Array<{ id: string; content: string | null }>>(
          `SELECT id, content FROM "LegalCorpus"`,
        ));
        const existingMap = new Map(existingRows.map((r) => [r.id, r.content]));

        const needsSeed: string[] = [];
        for (const a of CORPUS) {
          const dbContent = existingMap.get(a.id);
          if (dbContent === undefined || dbContent !== a.content) {
            needsSeed.push(a.id);
          }
        }

        const toProcess = needsSeed.slice(0, batchSize);
        const remaining = needsSeed.length - toProcess.length;
        let upserted = 0;
        let failed = 0;

        for (const id of toProcess) {
          const raw = CORPUS.find((c) => c.id === id);
          if (!raw) {
            failed++;
            continue;
          }
          const a = withCorpusDefaults(raw);
          try {
            await withTimeout(prisma.legalCorpus.upsert({
              where: { id: a.id },
              update: {
                lawName: a.lawName,
                lawNameEn: a.lawNameEn ?? null,
                lawNumber: a.lawNumber ?? null,
                lawType: a.lawType,
                articleNumber: a.articleNumber,
                title: a.title,
                content: a.content,
                metadata: a.metadata ?? { source: "manual-curation" } as object,
                status: a.status,
                effectiveFrom: a.effectiveFrom ? new Date(a.effectiveFrom) : null,
                effectiveTo: a.effectiveTo ? new Date(a.effectiveTo) : null,
                amendedBy: a.amendedBy ?? null,
                supersededBy: a.supersededBy ?? null,
                sourceUrl: a.sourceUrl ?? null,
                lastCheckedAt: a.lastCheckedAt ? new Date(a.lastCheckedAt) : new Date(),
              },
              create: {
                id: a.id,
                lawName: a.lawName,
                lawNameEn: a.lawNameEn ?? null,
                lawNumber: a.lawNumber ?? null,
                lawType: a.lawType,
                articleNumber: a.articleNumber,
                title: a.title,
                content: a.content,
                metadata: a.metadata ?? { source: "manual-curation" } as object,
                status: a.status,
                effectiveFrom: a.effectiveFrom ? new Date(a.effectiveFrom) : null,
                effectiveTo: a.effectiveTo ? new Date(a.effectiveTo) : null,
                amendedBy: a.amendedBy ?? null,
                supersededBy: a.supersededBy ?? null,
                sourceUrl: a.sourceUrl ?? null,
                lastCheckedAt: a.lastCheckedAt ? new Date(a.lastCheckedAt) : new Date(),
              },
            }));
            upserted++;
          } catch (e) {
            failed++;
            const msg = e instanceof Error ? e.message : String(e);
            log.push(`  • Failed ${a.id}: ${msg.slice(0, 80)}`);
          }
        }

        log.push(`  ✓ Seeded ${upserted} articles this batch (${failed} failed)`);
        log.push(`  ℹ ${remaining} articles still need seeding — click again to continue`);

        await audit("seed_batch", "LegalCorpus", "", { actorId: session.id, upserted, failed, remaining }, true);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        log.push(`  ✗ Seed batch failed: ${msg}`);
        await audit("seed_batch.fail", "LegalCorpus", "", { actorId: session.id, reason: msg }, false);
        return NextResponse.json(
          { error: "seed_failed", reason: msg, log },
          { status: 500 },
        );
      }
    }

    if (action === "migrate_and_seed") {
      log.push("  ℹ Seed skipped — use the 'Seed text' button next to seed articles in batches");
    }

    // ---- Step 3: embed_batch (if requested) ----
    // Processes up to `batchSize` articles that lack embeddings (or all if
    // reembed=true). Resumable: click repeatedly until "remaining" hits 0.
    if (action === "embed_batch") {
      log.push(`→ Generating embeddings (batch size: ${batchSize})…`);
      try {
        const { CORPUS, withCorpusDefaults } = await import("../../../../../data/uae-corpus");
        const { generateEmbeddingDetailed } = await import("@/lib/ai-gemini");

        if (!process.env.GEMINI_API_KEY) {
          throw new Error("GEMINI_API_KEY is not set in the environment. Add it to Vercel → Settings → Environment Variables, redeploy, then try again.");
        }

        // Find ALL articles that need embeddings (no LIMIT — we need the
        // true remaining count). Either reembed=true (all articles) or
        // just those where embedding IS NULL.
        const needsEmbedIds: string[] = [];
        if (reembed) {
          for (const a of CORPUS) needsEmbedIds.push(a.id);
        } else {
          try {
            const rows = await withTimeout(prisma.$queryRawUnsafe<Array<{ id: string }>>(
              `SELECT id FROM "LegalCorpus" WHERE embedding IS NULL ORDER BY id`,
            ));
            for (const r of rows) needsEmbedIds.push(r.id);
          } catch {
            // Column missing → all articles need embedding
            for (const a of CORPUS) needsEmbedIds.push(a.id);
          }
        }

        const toProcess = needsEmbedIds.slice(0, batchSize);
        const remaining = needsEmbedIds.length - toProcess.length;
        let embedded = 0;
        let failed = 0;
        let firstError = "";

        for (const id of toProcess) {
          const raw = CORPUS.find((c) => c.id === id);
          if (!raw) {
            failed++;
            continue;
          }
          const a = withCorpusDefaults(raw);
          const embeddingText = `${a.lawName} ${a.articleNumber ?? ""} ${a.title}. ${a.content}`;
          try {
            const result = await generateEmbeddingDetailed(embeddingText);
            if (result.ok && result.vector.length > 0) {
              const vecLit = "[" + result.vector.join(",") + "]";
              await withTimeout(prisma.$executeRawUnsafe(
                `UPDATE "LegalCorpus" SET embedding = $1::vector WHERE id = $2`,
                vecLit,
                a.id,
              ));
              embedded++;
            } else if (!result.ok) {
              failed++;
              if (!firstError) firstError = `${a.id}: ${result.error}`;
            } else {
              failed++;
              if (!firstError) firstError = `${a.id}: empty vector returned`;
            }
          } catch (e) {
            failed++;
            const msg = e instanceof Error ? e.message : String(e);
            if (!firstError) firstError = `${a.id}: ${msg.slice(0, 200)}`;
          }
        }

        log.push(`  ✓ Embedded ${embedded} articles this batch (${failed} failed)`);
        log.push(`  ℹ ${remaining} articles still need embeddings — click again to continue`);
        if (firstError) {
          log.push(`  ⚠ First error: ${firstError}`);
        }

        await audit("embed_batch", "LegalCorpus", "", { actorId: session.id, embedded, failed, remaining, firstError }, true);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        log.push(`  ✗ Embed batch failed: ${msg}`);
        await audit("embed_batch.fail", "LegalCorpus", "", { actorId: session.id, reason: msg }, false);
        return NextResponse.json(
          { error: "embed_failed", reason: msg, log },
          { status: 500 },
        );
      }
    }

    // ---- Final status (best-effort, with timeout) ----
    let summary: Awaited<ReturnType<typeof detectMigrationStatus>> | null = null;
    try {
      summary = await withTimeout(detectMigrationStatus(), 5_000);
    } catch {
      summary = null;
    }
    const summaryValue = summary?.ok ? summary.value : null;

    await audit("migrate.success", "LegalCorpus", "", { actorId: session.id, action, reembed }, true);

    return NextResponse.json({
      ok: true,
      action,
      log,
      status: summaryValue,
      nextStep:
        "Set RAG_SEED_ENABLED back to 0 to lock further migrations. Verify with GET /api/mcp/uae-law and GET /api/mcp/uae-law?action=list.",
    });
  } catch (e) {
    return handleApiError("mcp/migrate:POST", e);
  }
}
