/**
 * HTTP-level contract tests for /api/mcp/uae-law and /api/mcp/migrate.
 *
 * These are designed to run against a deployed (or local `next dev`) server.
 * They DO NOT exercise database state — they verify the HTTP contract:
 * status codes, JSON shape, disclaimer presence, tool dispatch routing.
 *
 * Usage:
 *   BASE_URL=http://localhost:3000 npx tsx tests/legal-corpus/api-contract.test.ts
 *
 * Skips automatically if BASE_URL is not set.
 */

import assert from "node:assert";

const BASE = process.env.BASE_URL;

if (!BASE) {
  console.log("⚠ BASE_URL not set — skipping API contract tests.");
  console.log("  Set BASE_URL=http://localhost:3000 to run them.");
  process.exit(0);
}

let pass = 0;
let fail = 0;

async function test(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    pass++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    fail++;
    console.error(`  ✗ ${name}`);
    console.error("    ", e instanceof Error ? e.message : String(e));
  }
}

async function getJson(path: string) {
  const r = await fetch(`${BASE}${path}`);
  const json = await r.json().catch(() => null);
  return { status: r.status, json };
}

async function postJson(path: string, body: unknown) {
  const r = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await r.json().catch(() => null);
  return { status: r.status, json };
}

async function main() {
  console.log(`\n═══ API contract tests (BASE_URL=${BASE}) ═══\n`);

  // ---------- GET /api/mcp/uae-law (health) ----------
  await test("GET /api/mcp/uae-law returns operational health", async () => {
    const { status, json } = await getJson("/api/mcp/uae-law");
    assert.equal(status, 200);
    assert.ok(json?.selfHosted === true);
    assert.ok(json?.noExternalDependency === true);
    assert.ok(json?.articleCount >= 0);
    assert.ok(json?.statusBreakdown);
    assert.ok(json?.disclaimer?.ar);
    assert.ok(json?.disclaimer?.en);
    assert.ok(Array.isArray(json?.tools) && json.tools.length === 5);
  });

  // ---------- GET ?action=list ----------
  await test("GET ?action=list returns total + articles array", async () => {
    const { status, json } = await getJson("/api/mcp/uae-law?action=list");
    assert.equal(status, 200);
    assert.ok(typeof json?.total === "number");
    assert.ok(Array.isArray(json?.articles));
  });

  // ---------- GET ?action=exists ----------
  await test("GET ?action=exists&law=...&article=... returns exists + status flags", async () => {
    const url = "/api/mcp/uae-law?action=exists&law=" +
      encodeURIComponent("قانون العمل الإماراتي") +
      "&article=" + encodeURIComponent("المادة 32");
    const { status, json } = await getJson(url);
    assert.equal(status, 200);
    assert.ok(json?.exists === true);
    assert.ok(typeof json?.status === "string");
    assert.ok(typeof json?.amended === "boolean");
    assert.ok(typeof json?.repealed === "boolean");
    assert.ok(typeof json?.superseded === "boolean");
  });

  await test("GET ?action=exists returns exists=false for unknown law", async () => {
    const url = "/api/mcp/uae-law?action=exists&law=" + encodeURIComponent("Nonexistent Law");
    const { status, json } = await getJson(url);
    assert.equal(status, 200);
    assert.equal(json?.exists, false);
  });

  // ---------- GET ?action=unknown ----------
  await test("GET ?action=unknown returns 400 with hint", async () => {
    const { status, json } = await getJson("/api/mcp/uae-law?action=unknown");
    assert.equal(status, 400);
    assert.ok(json?.error);
    assert.ok(json?.hint);
  });

  // ---------- POST tool execution ----------
  await test("POST search_uae_legislation returns results array", async () => {
    const { status, json } = await postJson("/api/mcp/uae-law", {
      tool: "search_uae_legislation",
      args: { query: "إجازة الأمومة", limit: 3 },
    });
    assert.equal(status, 200);
    assert.ok(json?.result);
    assert.ok(json?.result?.tool === "search_uae_legislation");
    assert.ok(Array.isArray(json?.result?.results));
  });

  await test("POST validate_uae_citation returns validation object", async () => {
    const { status, json } = await postJson("/api/mcp/uae-law", {
      tool: "validate_uae_citation",
      args: { citation: "المادة 32 من قانون العمل الإماراتي" },
    });
    assert.equal(status, 200);
    assert.ok(json?.result?.validation);
    assert.ok(typeof json?.result?.validation?.exists === "boolean");
  });

  await test("POST with unknown tool returns 400", async () => {
    const { status } = await postJson("/api/mcp/uae-law", {
      tool: "nonexistent_tool",
      args: {},
    });
    assert.equal(status, 400);
  });

  await test("POST with missing args field still works (defaults to {})", async () => {
    const { status } = await postJson("/api/mcp/uae-law", {
      tool: "search_uae_legislation",
    });
    // Should be 503 (since query is empty -> invalid_input) but not crash.
    assert.ok(status === 400 || status === 503);
  });

  // ---------- GET /api/mcp/migrate (public status) ----------
  await test("GET /api/mcp/migrate returns only migrationNeeded to anonymous callers", async () => {
    const { status, json } = await getJson("/api/mcp/migrate");
    assert.equal(status, 200);
    assert.ok(typeof json?.migrationNeeded === "boolean");
    // Schema/corpus internals are admin-only (see route GET comment).
    assert.equal(json?.columnsPresent, undefined);
    assert.equal(json?.totalArticles, undefined);
  });

  await test("POST /api/mcp/migrate without RAG_SEED_ENABLED returns 403", async () => {
    const { status, json } = await postJson("/api/mcp/migrate", {
      action: "migrate_and_seed",
    });
    // Either 403 (env flag off) or 401 (no session). Both prove the guard works.
    assert.ok(status === 401 || status === 403, `expected 401/403, got ${status}`);
    assert.ok(json?.error);
  });

  console.log(`\n${pass} passed, ${fail} failed.`);
  if (fail > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
