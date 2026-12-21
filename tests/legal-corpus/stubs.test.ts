/**
 * Test stubs for the self-hosted UAE law tool layer.
 *
 * These are unit-level checks that do NOT require a database — they verify
 * the pure functions (citation parsing, status labeling, error types, the
 * shape of the tool declarations, etc.). The adapter functions that hit
 * Postgres are exercised by `scripts/test-legal-tools.ts` against a live DB.
 *
 * Run with: npx tsx tests/legal-corpus/stubs.test.ts
 *
 * Exit code 0 = all pass; 1 = at least one failure.
 */

import assert from "node:assert";
import { UAE_LAW_TOOL_DECLARATIONS } from "../../src/lib/legal-corpus/tool-declarations";
import { parseArticleNumber } from "../../src/lib/legal-corpus/pure";
import {
  LegalToolError,
  okResult,
  errResult,
  errInvalidInput,
  errNotFound,
  errTimeout,
} from "../../src/lib/legal-corpus/errors";
import {
  CORPUS,
  withCorpusDefaults,
  LAW_NAME_TRANSLATIONS,
} from "../../data/uae-corpus";

let pass = 0;
let fail = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    pass++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    fail++;
    console.error(`  ✗ ${name}`);
    console.error("    ", e instanceof Error ? e.message : String(e));
  }
}

console.log("\n═══ UAE law tool stubs ═══");

// ---------------------------------------------------------------------------
// Tool declarations
// ---------------------------------------------------------------------------

test("5 tool declarations are exposed with stable names", () => {
  const names = UAE_LAW_TOOL_DECLARATIONS.map((d) => d.name);
  assert.deepEqual(names.sort(), [
    "build_uae_legal_stance",
    "check_uae_law_currency",
    "get_uae_provision",
    "search_uae_legislation",
    "validate_uae_citation",
  ]);
});

test("each tool declaration has a non-empty description + parameters object", () => {
  for (const d of UAE_LAW_TOOL_DECLARATIONS) {
    assert.ok(d.description && d.description.length > 10, `${d.name} missing description`);
    assert.ok(d.parameters && d.parameters.type === "object", `${d.name} parameters must be object`);
  }
});

// ---------------------------------------------------------------------------
// Citation parsing
// ---------------------------------------------------------------------------

test("parseArticleNumber extracts 'المادة 32' style", () => {
  assert.equal(parseArticleNumber("المادة 32 من قانون العمل"), "32");
  assert.equal(parseArticleNumber("المادة 67"), "67");
});

test("parseArticleNumber extracts 'Article N' / '§ N' style", () => {
  assert.equal(parseArticleNumber("Article 32 of the Labour Law"), "32");
  assert.equal(parseArticleNumber("§ 553"), "553");
  assert.equal(parseArticleNumber("Art. 14"), "14");
});

test("parseArticleNumber returns null for empty / non-citation strings", () => {
  assert.equal(parseArticleNumber(""), null);
  assert.equal(parseArticleNumber("hello world"), null);
});

// ---------------------------------------------------------------------------
// Error types
// ---------------------------------------------------------------------------

test("LegalToolError.toJSON() hides the cause", () => {
  const e = new LegalToolError("test_tool", "database_unavailable", "DB down", {
    cause: new Error("pg connection refused: password=SECRET"),
  });
  const j = e.toJSON();
  assert.equal(j.tool, "test_tool");
  assert.equal(j.kind, "database_unavailable");
  assert.ok(!JSON.stringify(j).includes("SECRET"), "cause payload leaked into JSON");
});

test("errInvalidInput / errNotFound / errTimeout have correct kinds + retryability", () => {
  assert.equal(errInvalidInput("t", "x").kind, "invalid_input");
  assert.equal(errInvalidInput("t", "x").retryable, false);
  assert.equal(errNotFound("t", "x").kind, "not_found");
  assert.equal(errNotFound("t", "x").retryable, false);
  assert.equal(errTimeout("t", "x").kind, "timeout");
  assert.equal(errTimeout("t", "x").retryable, true);
});

test("okResult / errResult discriminate correctly", () => {
  const ok = okResult(42);
  const er = errResult(errNotFound("t", "missing"));
  assert.equal(ok.ok, true);
  assert.equal(ok.value, 42);
  assert.equal(er.ok, false);
  if (er.error) {
    assert.equal(er.error.kind, "not_found");
  } else {
    throw new Error("er.error should be non-null when ok=false");
  }
});

// ---------------------------------------------------------------------------
// Corpus data integrity
// ---------------------------------------------------------------------------

test("withCorpusDefaults materialises lawNameEn + status + lastCheckedAt", () => {
  const a = withCorpusDefaults(CORPUS[0]);
  assert.ok(a.lawNameEn, "lawNameEn should be populated from the translation map");
  assert.equal(a.status, "in_force");
  assert.ok(a.lastCheckedAt, "lastCheckedAt should default to today");
});

test("every distinct lawName in CORPUS has a translation in LAW_NAME_TRANSLATIONS", () => {
  const distinct = new Set(CORPUS.map((c) => c.lawName));
  for (const name of distinct) {
    assert.ok(
      LAW_NAME_TRANSLATIONS[name],
      `Missing English translation for law: ${name}`,
    );
  }
});

test("CORPUS contains at least one amended/repealed example for tool testing", () => {
  const amended = CORPUS.filter((c) => c.status === "amended");
  const repealed = CORPUS.filter((c) => c.status === "repealed");
  assert.ok(amended.length >= 1, "Need at least one amended example");
  assert.ok(repealed.length >= 1, "Need at least one repealed example");
});

test("every amended/repealed entry sets amendedBy or effectiveTo for traceability", () => {
  for (const c of CORPUS) {
    if (c.status === "amended") {
      assert.ok(c.amendedBy, `Amended entry ${c.id} must set amendedBy`);
    }
    if (c.status === "repealed" || c.status === "superseded") {
      assert.ok(
        c.effectiveTo || c.supersededBy,
        `${c.status} entry ${c.id} must set effectiveTo or supersededBy`,
      );
    }
  }
});

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------

console.log(`\n${pass} passed, ${fail} failed.`);
if (fail > 0) process.exit(1);
