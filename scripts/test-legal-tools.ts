// scripts/test-legal-tools.ts
//
// Integration smoke test for the self-hosted UAE law tools.
// Hits the live HTTP API (so it tests the full stack: route → adapter → DB).
//
// Usage:
//   BASE_URL=http://localhost:3000 npx tsx scripts/test-legal-tools.ts
//
// Requires a running server (`npm run dev`) with a seeded DB.
// Exits 0 if all assertions pass; 1 otherwise.

const BASE = process.env.BASE_URL ?? "http://localhost:3000";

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
  console.log(`\n═══ Self-hosted UAE law tools — integration smoke (BASE_URL=${BASE}) ═══\n`);

  // ---------- health ----------
  await test("GET /api/mcp/uae-law returns operational with statusBreakdown", async () => {
    const { status, json } = await getJson("/api/mcp/uae-law");
    if (status !== 200) throw new Error(`HTTP ${status}`);
    if (json?.status !== "operational") {
      throw new Error(`expected operational, got ${json?.status}`);
    }
    if (json?.articleCount === 0) {
      throw new Error("corpus is empty — did you run `npm run db:seed`?");
    }
    const breakdown = (json?.statusBreakdown ?? {}) as Record<string, number>;
    const breakdownSum = Object.values(breakdown).reduce((a: number, b: number) => a + b, 0);
    if (breakdownSum !== json?.articleCount) {
      throw new Error(`breakdown sum ${breakdownSum} != articleCount ${json?.articleCount}`);
    }
    console.log(`     articleCount=${json?.articleCount}, breakdown=${JSON.stringify(json?.statusBreakdown)}`);
  });

  // ---------- list ----------
  await test("GET ?action=list returns total + articles array", async () => {
    const { status, json } = await getJson("/api/mcp/uae-law?action=list");
    if (status !== 200) throw new Error(`HTTP ${status}`);
    if (json?.total === 0) throw new Error("list is empty");
    const sample = json?.articles?.[0];
    if (!sample?.lawNameEn) console.warn("     ⚠ first article has no lawNameEn");
    console.log(`     total=${json?.total}, first=${sample?.lawName} ${sample?.articleNumber ?? ""}`);
  });

  // ---------- exists ----------
  await test("GET ?action=exists finds Labour Law — Article 29 (annual leave)", async () => {
    const url = "/api/mcp/uae-law?action=exists&law=" +
      encodeURIComponent("قانون تنظيم علاقات العمل الاتحادي") +
      "&article=" + encodeURIComponent("المادة 29");
    const { status, json } = await getJson(url);
    if (status !== 200) throw new Error(`HTTP ${status}`);
    if (!json?.exists) throw new Error("expected labor-art29 to exist");
    if (json?.status !== "in_force") throw new Error(`expected in_force, got ${json?.status}`);
  });

  await test("GET ?action=exists returns false for unknown law", async () => {
    const url = "/api/mcp/uae-law?action=exists&law=" + encodeURIComponent("قانون غير موجود");
    const { status, json } = await getJson(url);
    if (status !== 200) throw new Error(`HTTP ${status}`);
    if (json?.exists) throw new Error("expected not to exist");
  });

  await test("GET ?action=exists resolves by official law number 33/2021", async () => {
    const url = "/api/mcp/uae-law?action=exists&law=" +
      encodeURIComponent("33/2021") +
      "&article=" + encodeURIComponent("المادة 30");
    const { status, json } = await getJson(url);
    if (status !== 200) throw new Error(`HTTP ${status}`);
    if (!json?.exists) throw new Error("expected labor-art30 (maternity) to exist via law number");
  });

  // ---------- POST search ----------
  await test("POST search_uae_legislation finds maternity-leave articles", async () => {
    const { status, json } = await postJson("/api/mcp/uae-law", {
      tool: "search_uae_legislation",
      args: { query: "إجازة الأمومة", limit: 5 },
    });
    if (status !== 200) throw new Error(`HTTP ${status}`);
    const results = json?.result?.results ?? [];
    if (results.length === 0) throw new Error("expected at least 1 result");
    const top = results[0];
    console.log(`     top: ${top.lawName} ${top.articleNumber} (score=${top.score?.toFixed?.(3) ?? top.score})`);
  });

  // ---------- POST validateCitation ----------
  await test("POST validate_uae_citation accepts Article 29 of the Labour Law", async () => {
    const { status, json } = await postJson("/api/mcp/uae-law", {
      tool: "validate_uae_citation",
      args: { citation: "المادة 29 من قانون تنظيم علاقات العمل الاتحادي" },
    });
    if (status !== 200) throw new Error(`HTTP ${status}`);
    const v = json?.result?.validation;
    if (!v?.exists) throw new Error("expected to exist");
    if (!v?.isCurrent) throw new Error("expected current");
  });

  await test("POST validate_uae_citation rejects a non-existent article", async () => {
    const { status, json } = await postJson("/api/mcp/uae-law", {
      tool: "validate_uae_citation",
      args: { citation: "المادة 999 من قانون تنظيم علاقات العمل الاتحادي" },
    });
    if (status !== 200) throw new Error(`HTTP ${status}`);
    const v = json?.result?.validation;
    if (v?.exists) throw new Error("expected exists=false for Article 999");
  });

  await test("POST validate_uae_citation returns exists=false for nonsense", async () => {
    const { status, json } = await postJson("/api/mcp/uae-law", {
      tool: "validate_uae_citation",
      args: { citation: "xyzzy qwerty" },
    });
    if (status !== 200) throw new Error(`HTTP ${status}`);
    const v = json?.result?.validation;
    if (v?.exists) throw new Error("expected not to exist");
  });

  // ---------- POST checkCurrency ----------
  await test("POST check_uae_law_currency confirms Article 29 is in force", async () => {
    const { status, json } = await postJson("/api/mcp/uae-law", {
      tool: "check_uae_law_currency",
      args: { lawName: "قانون تنظيم علاقات العمل الاتحادي", articleNumber: "المادة 29" },
    });
    if (status !== 200) throw new Error(`HTTP ${status}`);
    const c = json?.result?.currency;
    if (!c?.isCurrent) throw new Error("expected current");
  });

  await test("POST check_uae_law_currency resolves Civil Code 25/2025 Article 685", async () => {
    const { status, json } = await postJson("/api/mcp/uae-law", {
      tool: "check_uae_law_currency",
      args: {
        lawName: "قانون المعاملات المدنية الاتحادي",
        articleNumber: "المادة 685",
      },
    });
    if (status !== 200) throw new Error(`HTTP ${status}`);
    const c = json?.result?.currency;
    if (!c?.isCurrent) throw new Error("expected current (in force)");
    console.log(`     messageAr: ${c?.messageAr}`);
  });

  // ---------- POST buildLegalStance ----------
  await test("POST build_uae_legal_stance produces a grounded answer", async () => {
    const { status, json } = await postJson("/api/mcp/uae-law", {
      tool: "build_uae_legal_stance",
      args: { question: "ما هي مدة إجازة الأمومة في الإمارات؟", limit: 5 },
    });
    if (status !== 200) throw new Error(`HTTP ${status}`);
    const s = json?.result?.stance;
    if (s?.grounding?.length === 0) throw new Error("expected grounding");
    if (s?.confidence === "low") throw new Error("expected medium/high confidence");
    console.log(`     confidence=${s?.confidence}, grounding=${s?.grounding?.length}, caveats=${s?.caveats?.length}`);
  });

  console.log(`\n${pass} passed, ${fail} failed.`);
  if (fail > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
