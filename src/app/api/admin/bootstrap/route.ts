import { NextResponse, NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { generateEmbeddingDetailed, isGeminiConfigured } from "@/lib/ai-gemini";
import { requireFreshRole } from "@/lib/session-server";
import { enforceRateLimit, clientIpFrom } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";
export const maxDuration = 300; // 5 min — corpus ingest takes ~2 min with Gemini API calls.
export const dynamic = "force-dynamic";

// Sprint 4 (audit H4): validated body — malformed JSON or wrong types are
// treated as an absent body (dry-run default), never as a confirmation.
const BootstrapSchema = z.object({
  dryRun: z.boolean().optional(),
  confirm: z.string().max(100).optional(),
});

/**
 * F4 — POST /api/admin/bootstrap
 *
 * One-time endpoint that ingests the UAE legal Corpus into the database
 * with Gemini-generated embeddings. For non-technical operators who cannot run
 * `npm run db:seed` from a terminal.
 *
 * SECURITY MODEL (changed from the old GET design):
 *  - POST-only. GET returns 405. The old GET could be triggered by a mere
 *    top-level navigation (SameSite=Lax allows those) and re-ingest/overwrite
 *    the legal corpus — a link sent to an admin was a corpus-overwrite weapon.
 *  - The token is accepted ONLY in the `Authorization: Bearer` header — never
 *    in the query string (query strings end up in Vercel logs, browser
 *    history, and referrers).
 *  - Writes require an explicit `{ "confirm": "OVERWRITE_CORPUS" }` JSON body.
 *    Without it the endpoint behaves as a DRY RUN: it returns a diff report
 *    (create / update / identical counts) and performs NO writes and NO paid
 *    Gemini calls.
 *  - Session path still exists (fresh ADMIN session re-read from the DB), but
 *    POST + JSON content-type means a cross-site top-level navigation cannot
 *    trigger it (fetch() with JSON from another origin requires a successful
 *    CORS preflight).
 *  - Rate limited (per-IP / per-session) and audit-logged.
 *
 * After the corpus is seeded, DELETE the BOOTSTRAP_TOKEN env var. The route
 * itself can be removed in a later release once the corpus is stable —
 * tracked in OPS_CHECKLIST.md.
 */

async function timingSafeTokenCompare(a: string, b: string): Promise<boolean> {
  if (!a || !b || a.length !== b.length) return false;
  const { timingSafeEqual: tse } = await import("node:crypto");
  try {
    return tse(Buffer.from(a, "utf-8"), Buffer.from(b, "utf-8"));
  } catch {
    return false;
  }
}

interface ProgressEntry {
  step: string;
  status: "ok" | "warn" | "error";
  detail: string;
  count?: number;
}

interface CorpusDiff {
  create: number;
  update: number;
  identical: number;
  samples: string[];
}

async function diffCorpusAgainstDb(): Promise<CorpusDiff> {
  const { CORPUS, withCorpusDefaults } = await import("../../../../../data/uae-corpus");
  const existing = await prisma.legalCorpus.findMany({
    select: { id: true, content: true },
  });
  const byId = new Map(existing.map((r) => [r.id, r.content]));

  const diff: CorpusDiff = { create: 0, update: 0, identical: 0, samples: [] };
  for (const raw of CORPUS) {
    const a = withCorpusDefaults(raw);
    const current = byId.get(a.id);
    if (current === undefined) {
      diff.create++;
      if (diff.samples.length < 10) diff.samples.push(`create: ${a.id} (${a.lawName} ${a.articleNumber ?? ""})`);
    } else if (current !== a.content) {
      diff.update++;
      if (diff.samples.length < 10) diff.samples.push(`update: ${a.id} (${a.lawName} ${a.articleNumber ?? ""}) — content differs`);
    } else {
      diff.identical++;
    }
  }
  return diff;
}

export async function GET(): Promise<NextResponse> {
  // F4: GET must never mutate. Explicit 405 so cron/links/crawlers can't
  // trigger the ingest (the old route was GET-triggered).
  return NextResponse.json(
    {
      ok: false,
      error: "method_not_allowed",
      detail:
        "This endpoint is POST-only. Call it with: POST /api/admin/bootstrap, Authorization: Bearer <BOOTSTRAP_TOKEN> (or an ADMIN session), and a JSON body: {\"dryRun\":true} for a diff report or {\"confirm\":\"OVERWRITE_CORPUS\"} to ingest.",
    },
    { status: 405, headers: { Allow: "POST" } },
  );
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const log: ProgressEntry[] = [];
  const startTime = Date.now();

  // ── 0. Rate limit (auth endpoints fail closed) ───────────────────────
  // Identity is refined after auth below; the pre-auth IP limit stops
  // unauthenticated brute-forcing of the token endpoint itself.
  const denied = await enforceRateLimit(req, {
    bucket: "admin-bootstrap:pre",
    perMinute: 4,
    perHour: 20,
  });
  if (denied) return denied;

  // ── 1. Authorization — Bearer token OR fresh admin session ──────────
  const authHeader = req.headers.get("authorization") ?? "";
  const bearer = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const expectedToken = process.env.BOOTSTRAP_TOKEN ?? "";

  let session: { id: string } | null = null;
  if (!bearer) {
    try {
      const r = await requireFreshRole("ADMIN");
      session = { id: r.session.id };
    } catch {
      // redirect() throw = not authenticated; fall through to token check.
    }
  }

  if (!session && !bearer) {
    log.push({
      step: "auth",
      status: "error",
      detail: "Authorization required. Either call this endpoint from an ADMIN session, or set BOOTSTRAP_TOKEN in Vercel env vars and pass it as an Authorization: Bearer header.",
    });
    return NextResponse.json({ ok: false, log }, { status: 403 });
  }

  if (!session && bearer) {
    if (!expectedToken) {
      log.push({
        step: "auth",
        status: "error",
        detail: "BOOTSTRAP_TOKEN is not configured on the server — bearer auth unavailable. Log in as ADMIN instead.",
      });
      return NextResponse.json({ ok: false, log }, { status: 403 });
    }
    if (!(await timingSafeTokenCompare(bearer, expectedToken))) {
      log.push({ step: "auth", status: "error", detail: "Invalid bearer token." });
      await audit("bootstrap.auth_failed", "system", "bootstrap", {
        ip: clientIpFrom(req),
        reasonCode: "invalid_bootstrap_token",
      }, false);
      return NextResponse.json({ ok: false, log }, { status: 401 });
    }
    log.push({ step: "auth", status: "ok", detail: "Bearer token verified." });
  } else if (session) {
    log.push({ step: "auth", status: "ok", detail: "Authorized via fresh admin session." });
  }

  // Post-auth rate limit keyed to the actual identity (stricter).
  const identityDenied = await enforceRateLimit(req, {
    bucket: "admin-bootstrap",
    identity: session?.id ?? undefined,
    perMinute: 2,
    perHour: 10,
  });
  if (identityDenied) return identityDenied;

  // ── 2. Parse body — dry-run vs. explicit confirm ─────────────────────
  let body: { dryRun?: boolean; confirm?: string } = {};
  const contentType = req.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const parsed = BootstrapSchema.safeParse(await req.json().catch(() => ({})));
    if (parsed.success) body = parsed.data;
  }
  const wantsDryRun = body.dryRun === true;
  const confirmed = body.confirm === "OVERWRITE_CORPUS";

  if (!wantsDryRun && !confirmed) {
    // Default = dry-run report. Nothing is written until the operator
    // consciously sends the confirmation string.
    const diff = await diffCorpusAgainstDb();
    log.push({
      step: "dry_run",
      status: "ok",
      detail: `DRY RUN — nothing written. Diff: ${diff.create} to create, ${diff.update} to update (content differs), ${diff.identical} identical. Send {"confirm":"OVERWRITE_CORPUS"} to apply.`,
    });
    await audit("bootstrap.dry_run", "system", "bootstrap", {
      actorId: session?.id,
      ip: clientIpFrom(req),
      after: { create: diff.create, update: diff.update, identical: diff.identical },
    });
    return NextResponse.json({ ok: true, dryRun: true, diff, log });
  }

  if (wantsDryRun && !confirmed) {
    const diff = await diffCorpusAgainstDb();
    log.push({ step: "dry_run", status: "ok", detail: "DRY RUN — nothing written." });
    await audit("bootstrap.dry_run", "system", "bootstrap", {
      actorId: session?.id,
      ip: clientIpFrom(req),
      after: { create: diff.create, update: diff.update, identical: diff.identical },
    });
    return NextResponse.json({ ok: true, dryRun: true, diff, log });
  }

  // ── 3. Confirmed run — Gemini check ──────────────────────────────────
  if (!isGeminiConfigured()) {
    log.push({
      step: "gemini_check",
      status: "error",
      detail: "GEMINI_API_KEY is not set. Set it in Vercel env vars, re-deploy, then retry.",
    });
    return NextResponse.json({ ok: false, log }, { status: 500 });
  }
  log.push({ step: "gemini_check", status: "ok", detail: "Gemini API key detected." });

  // ── 4. Verify the embedding column exists ────────────────────────────
  try {
    await prisma.$queryRaw`SELECT 1 FROM pg_attribute WHERE attrelid = '"LegalCorpus"'::regclass AND attname = 'embedding' LIMIT 1`;
    log.push({ step: "embedding_column_check", status: "ok", detail: "Embedding column exists." });
  } catch (e) {
    log.push({
      step: "embedding_column_check",
      status: "error",
      detail: `Could not verify embedding column. Make sure the pgvector setup SQL ran in the Neon SQL Editor first. Error: ${e instanceof Error ? e.message : String(e)}`,
    });
    return NextResponse.json({ ok: false, log }, { status: 500 });
  }

  // Show the operator what this run will change (same diff as dry-run).
  const diff = await diffCorpusAgainstDb();
  log.push({
    step: "diff_report",
    status: "ok",
    detail: `Confirmed ingest — will create ${diff.create}, update ${diff.update}, skip ${diff.identical} identical.`,
  });

  // ── 5. Ingest corpus ────────────────────────────────────────────────
  const { CORPUS, withCorpusDefaults } = await import("../../../../../data/uae-corpus");
  log.push({ step: "corpus_ingest", status: "ok", detail: `Starting ingest of ${CORPUS.length} articles...` });

  let success = 0;
  let failed = 0;
  let embedded = 0;

  for (let i = 0; i < CORPUS.length; i++) {
    const raw = CORPUS[i];
    const a = withCorpusDefaults(raw);
    try {
      // Upsert the article row (without embedding — embedding is written via raw SQL below).
      await prisma.legalCorpus.upsert({
        where: { id: a.id },
        update: {
          lawName: a.lawName,
          lawNameEn: a.lawNameEn ?? null,
          lawNumber: a.lawNumber ?? null,
          lawType: a.lawType,
          articleNumber: a.articleNumber,
          title: a.title,
          content: a.content,
          metadata: (a.metadata ?? { source: "manual-curation" }) as object,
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
          metadata: (a.metadata ?? { source: "manual-curation" }) as object,
          status: a.status,
          effectiveFrom: a.effectiveFrom ? new Date(a.effectiveFrom) : null,
          effectiveTo: a.effectiveTo ? new Date(a.effectiveTo) : null,
          amendedBy: a.amendedBy ?? null,
          supersededBy: a.supersededBy ?? null,
          sourceUrl: a.sourceUrl ?? null,
          lastCheckedAt: a.lastCheckedAt ? new Date(a.lastCheckedAt) : new Date(),
        },
      });

      // Generate embedding via Gemini and write it via raw SQL (the embedding
      // column is added by setup.sql, not in the Prisma schema, so we can't
      // use prisma.legalCorpus.update for it).
      const text = `${a.lawName} ${a.articleNumber ?? ""} ${a.title}. ${a.content}`;
      const embedResult = await generateEmbeddingDetailed(text);

      if (embedResult.ok && embedResult.vector.length === 768) {
        const vecString = "[" + embedResult.vector.join(",") + "]";
        await prisma.$executeRawUnsafe(
          `UPDATE "LegalCorpus" SET embedding = $1::vector WHERE id = $2`,
          vecString,
          a.id,
        );
        embedded++;
      } else if (!embedResult.ok) {
        log.push({
          step: `corpus[${i}]`,
          status: "warn",
          detail: `Embedding failed for "${a.lawName} ${a.articleNumber ?? ""}": ${embedResult.error}. Article inserted WITHOUT embedding (RAG won't match this article).`,
        });
      }

      success++;
    } catch (e) {
      failed++;
      log.push({
        step: `corpus[${i}]`,
        status: "error",
        detail: `Failed to upsert "${a.lawName} ${a.articleNumber ?? ""}": ${e instanceof Error ? e.message : String(e)}`,
      });
    }

    // Sleep between Gemini calls to stay under free-tier rate limit (15 RPM).
    // Tunable via env (tests set 0); not a security control — just politeness.
    const embedDelayMs = Number(process.env.BOOTSTRAP_EMBED_DELAY_MS ?? 200);
    if (embedDelayMs > 0) await new Promise((r) => setTimeout(r, embedDelayMs));
  }

  log.push({
    step: "corpus_ingest_complete",
    status: failed > 0 ? "warn" : "ok",
    detail: `Ingest complete: ${success} articles upserted, ${embedded} with embeddings, ${failed} failed (out of ${CORPUS.length} total).`,
    count: success,
  });

  // ── 6. Verify + audit ────────────────────────────────────────────────
  try {
    const count = await prisma.legalCorpus.count();
    const withEmbeddings = await prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*)::bigint AS count FROM "LegalCorpus" WHERE embedding IS NOT NULL
    `;
    const embeddedCount = Number(withEmbeddings[0]?.count ?? 0);
    log.push({
      step: "verify",
      status: "ok",
      detail: `Database now contains ${count} corpus articles. ${embeddedCount} have embeddings.`,
    });
  } catch (e) {
    log.push({
      step: "verify",
      status: "warn",
      detail: `Verification query failed: ${e instanceof Error ? e.message : String(e)}`,
    });
  }

  await audit("bootstrap.ingest", "system", "bootstrap", {
    actorId: session?.id,
    ip: clientIpFrom(req),
    reasonCode: "corpus_overwrite_confirmed",
    after: { success, failed, embedded, diffCreate: diff.create, diffUpdate: diff.update },
  }, failed === 0);

  // ── 7. Done ──────────────────────────────────────────────────────────
  const elapsedSec = ((Date.now() - startTime) / 1000).toFixed(1);
  log.push({
    step: "complete",
    status: failed > 0 ? "warn" : "ok",
    detail: `Bootstrap finished in ${elapsedSec}s. Now DELETE the BOOTSTRAP_TOKEN env var from Vercel to disable token access to this endpoint.`,
  });

  return NextResponse.json({
    ok: failed === 0,
    elapsedSec,
    log,
  });
}
