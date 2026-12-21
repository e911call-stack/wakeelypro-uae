// tests/pgvector-sql-parity.test.ts
// F10 drift guard: the runtime SQL module (src/lib/pgvector-setup-sql.ts) and
// the canonical migration file
// (prisma/migrations/20261221000000_baseline_uae/migration.sql)
// must never diverge. Three copies of the pgvector SQL previously existed
// (setup.sql, mcp/migrate route strings, setup.sql again) and could silently
// drift apart.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PGVECTOR_SETUP_STATEMENTS } from "../src/lib/pgvector-setup-sql";

const MIGRATION_PATH = path.resolve(
  __dirname,
  "../prisma/migrations/20261221000000_baseline_uae/migration.sql",
);

function normalize(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

/** Strip `--` comment lines so destructive-statement checks don't match prose. */
function stripSqlComments(s: string): string {
  return s
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n");
}

describe("pgvector SQL parity (F10)", () => {
  const migrationSql = readFileSync(MIGRATION_PATH, "utf-8");
  const normalizedMigration = normalize(migrationSql);

  it("every runtime statement appears in the canonical migration", () => {
    for (const stmt of PGVECTOR_SETUP_STATEMENTS) {
      expect(normalizedMigration).toContain(normalize(stmt));
    }
  });

  it("the migration is non-destructive (no DROP COLUMN/TABLE, no TRUNCATE)", () => {
    const codeOnly = stripSqlComments(migrationSql);
    expect(codeOnly).not.toMatch(/DROP COLUMN/i);
    expect(codeOnly).not.toMatch(/DROP TABLE/i);
    expect(codeOnly).not.toMatch(/TRUNCATE/i);
  });

  it("every runtime statement is idempotent-safe", () => {
    for (const stmt of PGVECTOR_SETUP_STATEMENTS) {
      const s = normalize(stmt);
      const isIdempotent =
        /IF NOT EXISTS/i.test(s) ||
        s.startsWith("DO $$"); // guarded constraint block
      expect(isIdempotent).toBe(true);
    }
  });

  it("the match_legal_corpus function exists in the migration (768-dim)", () => {
    expect(normalizedMigration).toContain("CREATE OR REPLACE FUNCTION match_legal_corpus");
    expect(normalizedMigration).toContain("vector(768)");
  });
});
