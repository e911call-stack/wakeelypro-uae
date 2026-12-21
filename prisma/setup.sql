-- =====================================================
-- WakeelyPro — Neon / Postgres manual setup
-- Run this in the Neon SQL Editor after `prisma migrate deploy`
-- (or after `prisma db push` on a fresh branch).
-- Adds pgvector extension + embedding column + similarity function
-- for the legal-corpus RAG layer.
--
-- F10 — ROLE OF THIS FILE: MANUAL REPAIR/SETUP TOOL ONLY.
-- The CANONICAL source of this SQL is now the migration
--   prisma/migrations/20261221000000_baseline_uae/migration.sql
-- (parity-guarded against src/lib/pgvector-setup-sql.ts in CI). Prefer
-- `prisma migrate deploy` — it applies the same objects idempotently and
-- records them in _prisma_migrations. This file additionally contains
-- DROP COLUMN statements used only when manually RE-DIMENSIONING the
-- embedding column — those must never run automatically.
-- =====================================================

-- 1. Enable extensions. Neon supports all three out of the box.
--    - pgvector  : vector similarity search (LegalCorpus RAG)
--    - btree_gist: required for the appointment overlap exclusion constraint
--    - pgcrypto  : gen_random_uuid() in some seed paths
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 2. Recreate embedding column at 768-dim (matches Google gemini-embedding-001).
--    Drop the old column (and any old index) first to allow re-adding with new dim.
DROP INDEX IF EXISTS "LegalCorpus_embedding_idx";
ALTER TABLE "LegalCorpus" DROP COLUMN IF EXISTS embedding;
ALTER TABLE "LegalCorpus" ADD COLUMN embedding vector(768);

-- 3. HNSW index for fast cosine similarity search.
CREATE INDEX IF NOT EXISTS "LegalCorpus_embedding_idx"
  ON "LegalCorpus"
  USING hnsw (embedding vector_cosine_ops);

-- 3b. Unique index on (lawName, articleNumber) to prevent duplicate ingest.
-- NULL articleNumber is treated as a distinct value (Postgres standard behaviour).
CREATE UNIQUE INDEX IF NOT EXISTS "LegalCorpus_law_article_uniq"
  ON "LegalCorpus" ("lawName", "articleNumber");

-- 3c. Official law number ("number/year", e.g. '33/2021') — the column is
-- created by the baseline migration; mirrored here for manual Neon setups.
-- Backfill keys off the stored Arabic law names (UAE Legislation Portal,
-- verified 2026-12-21 — see data/uae-corpus.ts LAW_NUMBERS).
ALTER TABLE "LegalCorpus" ADD COLUMN IF NOT EXISTS "lawNumber" TEXT;
CREATE INDEX IF NOT EXISTS "LegalCorpus_lawNumber_idx"
  ON "LegalCorpus" ("lawNumber");
UPDATE "LegalCorpus" SET "lawNumber" = '33/2021' WHERE "lawName" = 'قانون تنظيم علاقات العمل الاتحادي';
UPDATE "LegalCorpus" SET "lawNumber" = '25/2025' WHERE "lawName" = 'قانون المعاملات المدنية الاتحادي';
UPDATE "LegalCorpus" SET "lawNumber" = '32/2021' WHERE "lawName" = 'قانون الشركات التجارية الاتحادي';
UPDATE "LegalCorpus" SET "lawNumber" = '35/2022' WHERE "lawName" = 'قانون الإثبات في المعاملات المدنية والتجارية الاتحادي';
UPDATE "LegalCorpus" SET "lawNumber" = '42/2022' WHERE "lawName" = 'قانون الإجراءات المدنية الاتحادي';
UPDATE "LegalCorpus" SET "lawNumber" = '15/2020' WHERE "lawName" = 'قانون حماية المستهلك الاتحادي';
UPDATE "LegalCorpus" SET "lawNumber" = '14/2024' WHERE "lawName" = 'قانون تنظيم السير والمرور الاتحادي';

-- 4. Helper function: similarity search for legal articles.
--    Cast parameters to int explicitly so Prisma $queryRaw works (it sends bigint for int).
--    Filter `status = 'in_force'` so repealed/superseded laws are NOT cited.
--
--    IMPORTANT — output column aliasing:
--    The function's RETURNS TABLE clause declares columns named `id`, `lawName`,
--    `lawType`, `articleNumber`, `title`, `content`, `similarity`. The SELECT
--    inside the function body pulls those same names from the `LegalCorpus`
--    table. Postgres 12+ treats this as ambiguous (the PL/pgSQL output
--    columns shadow the table columns), which causes:
--       ERROR: column reference "id" is ambiguous
--    when called via Prisma's $queryRaw / $queryRawUnsafe.
--    Fix: alias every column with `lc.` prefix in the inner SELECT so it's
--    unambiguously the table column, not the function's output parameter.
CREATE OR REPLACE FUNCTION match_legal_corpus(
  query_embedding vector(768),
  match_threshold float DEFAULT 0.5,
  match_count int DEFAULT 8
)
RETURNS TABLE (
  id text,
  "lawName" text,
  "lawType" text,
  "articleNumber" text,
  title text,
  content text,
  similarity float
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    lc.id           AS id,
    lc."lawName"    AS "lawName",
    lc."lawType"    AS "lawType",
    lc."articleNumber" AS "articleNumber",
    lc.title        AS title,
    lc.content      AS content,
    1 - (lc.embedding <=> query_embedding) AS similarity
  FROM "LegalCorpus" lc
  WHERE lc.embedding <=> query_embedding < 1 - match_threshold
    AND lc.status = 'in_force'
  ORDER BY lc.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

-- 5. Appointment overlap exclusion constraint (btree_gist required).
--    Mirrors the constraint in the baseline migration; recreated here in case
--    the operator only ran prisma db push (which skips constraint creation).
--
--    NOTE: the Appointment table uses timestamp columns `startAt` + `endAt`
--    (not a single `date` column). We use tsrange() because Prisma stores these as timestamp WITHOUT time zone
--    (tstzrange() is rejected in an index for that column type). The rule must
--    never be dropped by a script: it is the real double-booking protection.
DO $$ BEGIN
  ALTER TABLE "Appointment" ADD CONSTRAINT "no_overlapping_appointments"
    EXCLUDE USING gist (
      "lawyerProfileId" WITH =,
      tsrange("startAt", "endAt") WITH &&
    ) WHERE ("status" IN ('PENDING_PAYMENT', 'PAID', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED'));
EXCEPTION WHEN duplicate_table THEN NULL; WHEN duplicate_object THEN NULL; WHEN undefined_table THEN NULL; END $$;

-- QuestionVote.value must be in {-1, +1}.
ALTER TABLE "QuestionVote" DROP CONSTRAINT IF EXISTS "QuestionVote_value_valid";
ALTER TABLE "QuestionVote" ADD CONSTRAINT "QuestionVote_value_valid"
  CHECK (value IN (-1, 1));

-- 6. (Optional) Retention cleanup via pg_cron.
--    Neon does not ship pg_cron by default — the app uses Vercel Cron instead
--    (see vercel.json → /api/admin/cleanup). If you prefer pg_cron (or want
--    both), enable the cron extension in Neon project settings first, then:
--      CREATE EXTENSION IF NOT EXISTS pg_cron;
--      SELECT cron.schedule('cleanup_otp_challenges',  '0 3 * * *', $$DELETE FROM "OtpChallenge" WHERE "expiresAt" < NOW() - INTERVAL '7 days'$$);
--      SELECT cron.schedule('cleanup_old_notifications','0 3 * * *', $$DELETE FROM "Notification" WHERE "createdAt" < NOW() - INTERVAL '90 days'$$);
--    (Daily at 03:00 UTC — matches the Vercel cron schedule.)
--
--    Notes on authorization / RLS:
--    - This app uses custom JWT session cookies (via jose), NOT Postgres RLS
--      tied to a database user. All API queries run with the Neon connection
--      string's role (the database owner).
--    - Authorization is enforced at the APPLICATION layer: every Prisma query
--      includes an ownership filter (`where: { userId: session.id }` or
--      equivalent). Admin-only routes additionally re-read User.role from the
--      DB (see requireFreshRole in src/lib/session-server.ts).
--    - Do NOT enable RLS on these tables with permissive `auth.uid()` policies
--      — that pattern only makes sense when paired with an external Postgres-auth
--      provider, which this app does not use.
