// src/lib/pgvector-setup-sql.ts
// F10 — SINGLE SOURCE OF TRUTH for the pgvector/RAG infrastructure SQL that
// lives OUTSIDE the Prisma schema (pgvector types aren't natively modelled
// by Prisma 5).
//
// Parity contract (enforced by tests/pgvector-sql-parity.test.ts, which runs
// in CI): every statement exported here MUST appear verbatim in
// prisma/migrations/20261221000000_baseline_uae/migration.sql.
// Editing one without the other fails the build — no more three-way drift
// between setup.sql, this route code, and the migrations.
//
// Rules for statements in this array:
//   - IDEMPOTENT (safe to run any number of times, on any environment state).
//   - NON-DESTRUCTIVE: no DROP COLUMN / DROP TABLE / TRUNCATE. (The old
//     prisma/setup.sql used DROP COLUMN embedding for re-dimensioning — that
//     must never run automatically; embeddings are expensive to rebuild.)
//   - Each entry is ONE statement (Prisma $executeRawUnsafe refuses
//     multi-statement strings).

export const PGVECTOR_SETUP_STATEMENTS: string[] = [
  // Extensions (Neon supports all three out of the box).
  `CREATE EXTENSION IF NOT EXISTS vector`,
  `CREATE EXTENSION IF NOT EXISTS btree_gist`,
  `CREATE EXTENSION IF NOT EXISTS pgcrypto`,

  // Embedding column — 768 dims, matching Google gemini-embedding-001.
  // ADD COLUMN IF NOT EXISTS keeps this idempotent WITHOUT dropping data.
  `ALTER TABLE "LegalCorpus" ADD COLUMN IF NOT EXISTS embedding vector(768)`,

  // HNSW index for fast cosine similarity search.
  `CREATE INDEX IF NOT EXISTS "LegalCorpus_embedding_idx"
     ON "LegalCorpus" USING hnsw (embedding vector_cosine_ops)`,

  // Unique (lawName, articleNumber) — prevents duplicate corpus ingest.
  `CREATE UNIQUE INDEX IF NOT EXISTS "LegalCorpus_law_article_uniq"
     ON "LegalCorpus" ("lawName", "articleNumber")`,

  // Appointment overlap exclusion constraint (requires btree_gist).
  // Wrapped so a missing table (fresh DB before baseline migration) doesn't
  // abort the whole sequence.
  `DO $$ BEGIN
  ALTER TABLE "Appointment" ADD CONSTRAINT "no_overlapping_appointments"
    EXCLUDE USING gist (
      "lawyerProfileId" WITH =,
      tsrange("startAt", "endAt") WITH &&
    ) WHERE ("status" IN ('PENDING_PAYMENT', 'PAID', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED'));
EXCEPTION WHEN duplicate_table THEN NULL; WHEN duplicate_object THEN NULL; WHEN undefined_table THEN NULL; END $$`,

  // QuestionVote.value must be in {-1, +1}.
  `DO $$ BEGIN
  ALTER TABLE "QuestionVote" ADD CONSTRAINT "QuestionVote_value_valid"
    CHECK (value IN (-1, 1));
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_table THEN NULL; END $$`,
];
