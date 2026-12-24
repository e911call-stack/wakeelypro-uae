// tests/corpus-import.test.ts
// Unit tests for the bulk LegalCorpus importer: pure CSV/JSON parsing +
// validation (import-parse.ts) and the import engine (importer.ts) driven
// by an in-memory fake DB/embedder. All fixture text is synthetic test
// content — the importer never ships legal text of its own.
import { describe, it, expect, vi } from "vitest";
import {
  parseCorpusImport,
  parseCsvRecords,
  corpusImportKey,
  MAX_IMPORT_ROWS,
} from "@/lib/legal-corpus/import-parse";
import {
  runCorpusImport,
  embedWithRetries,
  deterministicImportId,
  isCorpusRowIdentical,
  type CorpusImportDb,
  type ExistingCorpusRow,
} from "@/lib/legal-corpus/importer";
import type { CorpusImportRowData } from "@/lib/legal-corpus/import-parse";

const CONTENT = "Synthetic test content for bulk import validation purposes only, not legal text.";

function validRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    lawName: "Import Test Law Alpha",
    lawNameEn: "Import Test Law Alpha (English)",
    lawType: "civil",
    articleNumber: "1",
    title: "Synthetic title one",
    content: CONTENT,
    status: "in_force",
    effectiveFrom: "2020-01-01",
    sourceUrl: "https://example.com/test-law",
    ...overrides,
  };
}

function toData(overrides: Partial<CorpusImportRowData> = {}): CorpusImportRowData {
  return {
    lawName: "Import Test Law Alpha",
    lawNameEn: "Import Test Law Alpha (English)",
    lawNumber: null,
    lawType: "civil",
    articleNumber: "1",
    title: "Synthetic title one",
    content: CONTENT,
    status: "in_force",
    effectiveFrom: new Date("2020-01-01T00:00:00.000Z"),
    amendedBy: null,
    supersededBy: null,
    sourceUrl: "https://example.com/test-law",
    jurisdictionCode: "AE",
    verified: null,
    ...overrides,
  };
}

function toExisting(overrides: Partial<ExistingCorpusRow> = {}): ExistingCorpusRow {
  const d = toData();
  return {
    id: "seed-existing-1",
    lawName: d.lawName,
    lawNameEn: d.lawNameEn,
    lawNumber: d.lawNumber,
    lawType: d.lawType,
    jurisdictionCode: d.jurisdictionCode,
    articleNumber: d.articleNumber,
    title: d.title,
    content: d.content,
    status: d.status,
    effectiveFrom: d.effectiveFrom,
    amendedBy: null,
    supersededBy: null,
    sourceUrl: d.sourceUrl,
    metadata: { source: "manual-curation" },
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Fake DB adapter over an in-memory store
// ---------------------------------------------------------------------------

function makeFakeDb(seed: ExistingCorpusRow[] = [], embeddedSeed: string[] = []) {
  const store = new Map<string, ExistingCorpusRow>();
  for (const r of seed) store.set(corpusImportKey({ lawName: r.lawName, articleNumber: r.articleNumber ?? "" }), r);
  const embedded = new Set<string>(embeddedSeed);
  const calls = { create: [] as string[], update: [] as string[], setEmbedding: [] as string[] };

  const db: CorpusImportDb = {
    async findExistingByKeys(keys) {
      const wanted = new Set(keys.map((k) => corpusImportKey(k)));
      return [...store.values()].filter((r) =>
        wanted.has(corpusImportKey({ lawName: r.lawName, articleNumber: r.articleNumber ?? "" })),
      );
    },
    async findEmbeddedIds(ids) {
      return new Set(ids.filter((id) => embedded.has(id)));
    },
    async create(data) {
      calls.create.push(data.id);
      const row: ExistingCorpusRow = {
        id: data.id,
        lawName: data.lawName,
        lawNameEn: data.lawNameEn,
        lawNumber: data.lawNumber,
        lawType: data.lawType,
        jurisdictionCode: data.jurisdictionCode,
        articleNumber: data.articleNumber,
        title: data.title,
        content: data.content,
        status: data.status,
        effectiveFrom: data.effectiveFrom,
        amendedBy: data.amendedBy,
        supersededBy: data.supersededBy,
        sourceUrl: data.sourceUrl,
        metadata: data.metadata,
      };
      store.set(corpusImportKey(data), row);
      return { id: data.id };
    },
    async update(id, data) {
      calls.update.push(id);
      const row = [...store.values()].find((r) => r.id === id);
      if (!row) throw new Error(`update: no such id ${id}`);
      Object.assign(row, {
        lawName: data.lawName,
        lawNameEn: data.lawNameEn,
        lawNumber: data.lawNumber,
        lawType: data.lawType,
        jurisdictionCode: data.jurisdictionCode,
        articleNumber: data.articleNumber,
        title: data.title,
        content: data.content,
        status: data.status,
        effectiveFrom: data.effectiveFrom,
        amendedBy: data.amendedBy,
        supersededBy: data.supersededBy,
        sourceUrl: data.sourceUrl,
        metadata: data.metadata,
      });
      store.set(corpusImportKey({ lawName: row.lawName, articleNumber: row.articleNumber ?? "" }), row);
    },
    async setEmbedding(id) {
      calls.setEmbedding.push(id);
      embedded.add(id);
    },
    async countByLaw(lawNames) {
      const wanted = new Set(lawNames.map((n) => n.trim().toLowerCase()));
      const counts = new Map<string, number>();
      for (const r of store.values()) {
        if (wanted.has(r.lawName.trim().toLowerCase())) {
          counts.set(r.lawName, (counts.get(r.lawName) ?? 0) + 1);
        }
      }
      return [...counts.entries()].map(([lawName, count]) => ({ lawName, count }));
    },
    async totalCount() {
      return store.size;
    },
  };
  return { db, store, embedded, calls };
}

const okEmbed = vi.fn(async () => ({ ok: true as const, vector: new Array(768).fill(0.01) }));
const noSleep = async () => {};

// ---------------------------------------------------------------------------
// CSV parsing
// ---------------------------------------------------------------------------

describe("parseCsvRecords", () => {
  it("handles quoted commas, embedded newlines and doubled quotes", () => {
    const csv = 'a,b\r\n"hello, world","line1\nline2 ""q"""\r\n3,4';
    const { records, error } = parseCsvRecords(csv);
    expect(error).toBeNull();
    expect(records).toEqual([
      ["a", "b"],
      ["hello, world", 'line1\nline2 "q"'],
      ["3", "4"],
    ]);
  });

  it("reports an unterminated quoted field", () => {
    const { error } = parseCsvRecords('a,b\n"oops,2');
    expect(error).toMatch(/unterminated/);
  });
});

describe("parseCorpusImport (CSV)", () => {
  it("parses a BOM-prefixed CSV and skips blank trailing lines", () => {
    const csv =
      "\uFEFFlawName,lawNameEn,lawType,articleNumber,title,content,status,effectiveFrom,amendedBy,supersededBy,sourceUrl\n" +
      `Import Test Law Alpha,Test EN,civil,1,Title One,"${CONTENT}",in_force,2020-01-01,, ,https://example.com/test-law\n\n`;
    const res = parseCorpusImport(csv, "csv");
    expect(res.fileErrors).toEqual([]);
    expect(res.rows).toHaveLength(1);
    expect(res.rows[0].errors).toEqual([]);
    expect(res.rows[0].data?.status).toBe("in_force");
    expect(res.rows[0].data?.effectiveFrom?.toISOString()).toBe("2020-01-01T00:00:00.000Z");
  });

  it("normalises lawType/status casing and defaults status to in_force", () => {
    const csv = "lawName,lawType,articleNumber,content\nImport Test Law Alpha,Labor,7,Some sufficiently long synthetic test content here.";
    const res = parseCorpusImport(csv, "csv");
    expect(res.rows[0].data?.lawType).toBe("labor");
    expect(res.rows[0].data?.status).toBe("in_force");
    expect(res.rows[0].data?.title).toBeNull();
  });

  it("fails the whole file when a required column is missing", () => {
    const res = parseCorpusImport("lawName,lawType,content\nX,labor,some long enough synthetic content", "csv");
    expect(res.fileErrors.join(" ")).toMatch(/missing required column.*articleNumber/);
    expect(res.rows).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// JSON parsing
// ---------------------------------------------------------------------------

describe("parseCorpusImport (JSON)", () => {
  it("accepts a top-level array and coerces numeric articleNumber", () => {
    const res = parseCorpusImport(JSON.stringify([validRow({ articleNumber: 32 })]), "json");
    expect(res.fileErrors).toEqual([]);
    expect(res.rows[0].data?.articleNumber).toBe("32");
  });

  it("accepts a { rows: [...] } wrapper and auto-detects JSON", () => {
    const res = parseCorpusImport(JSON.stringify({ rows: [validRow()] }));
    expect(res.format).toBe("json");
    expect(res.rows).toHaveLength(1);
    expect(res.rows[0].errors).toEqual([]);
  });

  it("reports invalid JSON and non-array payloads as file errors", () => {
    expect(parseCorpusImport("{not json", "json").fileErrors.join(" ")).toMatch(/invalid JSON/);
    expect(parseCorpusImport(JSON.stringify({ hello: 1 }), "json").fileErrors.join(" ")).toMatch(/array of row objects/);
    expect(parseCorpusImport("   ", "json").fileErrors.join(" ")).toMatch(/empty/);
  });
});

// ---------------------------------------------------------------------------
// Row validation
// ---------------------------------------------------------------------------

describe("validateCorpusImportRow via parseCorpusImport", () => {
  const parseOne = (overrides: Record<string, unknown>) =>
    parseCorpusImport(JSON.stringify([validRow(overrides)]), "json").rows[0];

  it("flags each missing required field", () => {
    const r = parseOne({ lawName: "", lawType: "", articleNumber: "", content: "" });
    expect(r.data).toBeNull();
    expect(r.errors.join(" ")).toMatch(/lawName: required/);
    expect(r.errors.join(" ")).toMatch(/lawType: required/);
    expect(r.errors.join(" ")).toMatch(/articleNumber: required/);
    expect(r.errors.join(" ")).toMatch(/content: required/);
  });

  it("normalises a valid lawNumber to canonical number/year and rejects malformed ones", () => {
    expect(parseOne({ lawNumber: "33/2021" }).data?.lawNumber).toBe("33/2021");
    expect(parseOne({ lawNumber: "law 33 of 2021" }).data?.lawNumber).toBe("33/2021");
    expect(parseOne({ lawNumber: "قانون رقم 33 لسنة 2021" }).data?.lawNumber).toBe("33/2021");
    expect(parseOne({}).data?.lawNumber).toBeNull();
    expect(parseOne({ lawNumber: "not-a-number" }).errors.join(" ")).toMatch(/lawNumber: must be in number\/year form/);
    expect(parseOne({ lawNumber: "1996" }).errors.join(" ")).toMatch(/lawNumber: must be in number\/year form/);
  });

  it("rejects disallowed lawType and status values", () => {
    expect(parseOne({ lawType: "space" }).errors.join(" ")).toMatch(/lawType: must be one of/);
    expect(parseOne({ status: "pending" }).errors.join(" ")).toMatch(/status: must be one of/);
  });

  it("rejects too-short content and impossible dates and non-http(s) source URLs", () => {
    expect(parseOne({ content: "short" }).errors.join(" ")).toMatch(/content: must be at least/);
    expect(parseOne({ effectiveFrom: "2024-02-31" }).errors.join(" ")).toMatch(/effectiveFrom: must be a valid date/);
    expect(parseOne({ effectiveFrom: "not-a-date" }).errors.join(" ")).toMatch(/effectiveFrom/);
    expect(parseOne({ sourceUrl: "ftp://example.com/x" }).errors.join(" ")).toMatch(/sourceUrl: must be an http/);
    expect(parseOne({ sourceUrl: "example.com/no-scheme" }).errors.join(" ")).toMatch(/sourceUrl: must be a valid URL/);
  });

  it("disambiguates a duplicated (lawName, articleNumber) key instead of dropping the row", () => {
    // Regression: gazette exports restart article numbering per instrument,
    // so duplicate keys are real, distinct provisions — dropping them lost
    // ~52% of the Abu Dhabi corpus. Later rows now get " #2"/" #3" + warning.
    const res = parseCorpusImport(
      JSON.stringify([validRow(), validRow({ title: "Other title" }), validRow({ title: "Third title" })]),
      "json",
    );
    expect(res.rows[0].errors).toEqual([]);
    expect(res.rows[0].data?.articleNumber).toBe("1");
    expect(res.rows[1].errors).toEqual([]);
    expect(res.rows[1].data?.articleNumber).toBe("1 #2");
    expect((res.rows[1].warnings ?? []).join(" ")).toMatch(/duplicate \(lawName, articleNumber\).*row 1/);
    expect(res.rows[2].data?.articleNumber).toBe("1 #3");
  });

  it("stamps jurisdictionCode from the row, then the file default, then AE; rejects bad codes", () => {
    expect(parseOne({}).data?.jurisdictionCode).toBe("AE");
    expect(parseOne({ jurisdictionCode: "AE-DU" }).data?.jurisdictionCode).toBe("AE-DU");
    expect(parseOne({ jurisdictionCode: "ae-az" }).data?.jurisdictionCode).toBe("AE-AZ");
    expect(parseOne({ jurisdictionCode: "XX" }).errors.join(" ")).toMatch(/jurisdictionCode: must be one of/);
    const withDefault = parseCorpusImport(JSON.stringify([validRow()]), "json", { defaultJurisdictionCode: "AE-DU" });
    expect(withDefault.rows[0].data?.jurisdictionCode).toBe("AE-DU");
    // Row value beats the file default.
    const rowWins = parseCorpusImport(JSON.stringify([validRow({ jurisdictionCode: "AE-AZ" })]), "json", {
      defaultJurisdictionCode: "AE-DU",
    });
    expect(rowWins.rows[0].data?.jurisdictionCode).toBe("AE-AZ");
    expect(parseCorpusImport(JSON.stringify([validRow()]), "json", { defaultJurisdictionCode: "XX" }).fileErrors.join(" ")).toMatch(
      /jurisdictionCode: must be one of/,
    );
  });

  it("parses the verified flag (boolean or string); empty means unknown", () => {
    expect(parseOne({ verified: true }).data?.verified).toBe(true);
    expect(parseOne({ verified: "false" }).data?.verified).toBe(false);
    expect(parseOne({}).data?.verified).toBeNull();
    expect(parseOne({ verified: "maybe" }).errors.join(" ")).toMatch(/verified: must be true or false/);
  });

  it("treats a jurisdiction or verified change as a row change (not identical)", () => {
    const existing = toExisting({ jurisdictionCode: "AE", metadata: { verified: true } });
    expect(isCorpusRowIdentical(existing, toData({ jurisdictionCode: "AE", verified: true }))).toBe(true);
    expect(isCorpusRowIdentical(existing, toData({ jurisdictionCode: "AE-DU", verified: true }))).toBe(false);
    expect(isCorpusRowIdentical(existing, toData({ jurisdictionCode: "AE", verified: false }))).toBe(false);
  });

  it("accepts a federal-sized file (12,566 rows) under the row cap", () => {
    // Regression: the committed federal.csv has 12,566 rows but the old
    // 10,000-row cap rejected the whole file before a single row imported.
    expect(MAX_IMPORT_ROWS).toBeGreaterThanOrEqual(12_566);
    const rows = Array.from({ length: 12_566 }, (_, i) => validRow({ articleNumber: String(i + 1) }));
    const res = parseCorpusImport(JSON.stringify(rows), "json");
    expect(res.fileErrors).toEqual([]);
    expect(res.rows).toHaveLength(12_566);
  });
});

// ---------------------------------------------------------------------------
// Engine: dry-run preview
// ---------------------------------------------------------------------------

describe("runCorpusImport dry-run", () => {
  it("plans create/update/skip + row errors and writes nothing", async () => {
    const existing = toExisting();
    const { db, calls } = makeFakeDb([existing], [existing.id]);
    const embedFn = vi.fn(okEmbed);
    const parsed = parseCorpusImport(
      JSON.stringify([
        validRow(), // identical to existing -> skip
        validRow({ articleNumber: "2", title: "Changed title" }), // update (existing is art.1... no, art.2 is new -> create)
        validRow({ articleNumber: "3", lawType: "bogus" }), // error
      ]),
      "json",
    );
    // Seed a changed row for article 2 so it plans as update, not create.
    const art2 = toExisting({ id: "seed-2", articleNumber: "2", title: "Old title", content: "Old synthetic content that differs from the import file content." });
    const fake = makeFakeDb([existing, art2], [existing.id, art2.id]);

    const result = await runCorpusImport(parsed, fake.db, { dryRun: true, embedFn, sleep: noSleep });

    expect(result.dryRun).toBe(true);
    expect(result.plannedSkip).toBe(1);
    expect(result.plannedUpdate).toBe(1);
    expect(result.plannedCreate).toBe(0);
    expect(result.errorRows).toBe(1);
    expect(result.totalArticles).toBe(2);
    expect(calls.create).toEqual([]);
    expect(fake.calls.create).toEqual([]);
    expect(fake.calls.update).toEqual([]);
    expect(fake.calls.setEmbedding).toEqual([]);
    expect(embedFn).not.toHaveBeenCalled();
    void db;
  });
});

// ---------------------------------------------------------------------------
// Engine: real import
// ---------------------------------------------------------------------------

describe("runCorpusImport (real)", () => {
  it("adds new rows with deterministic ids, updates changed rows, skips identical + invalid", async () => {
    const existing = toExisting();
    const { db, calls, store } = makeFakeDb([existing], [existing.id]);
    const embedFn = vi.fn(okEmbed);

    const parsed = parseCorpusImport(
      JSON.stringify([
        validRow(), // identical -> skip, no embed spend
        validRow({ articleNumber: "9", title: "Brand new synthetic article" }), // add
        validRow({ articleNumber: "10", lawType: "nope" }), // invalid -> skip
      ]),
      "json",
    );

    const result = await runCorpusImport(parsed, db, { embedFn, sleep: noSleep, embedDelayMs: 0 });

    expect(result.added).toBe(1);
    expect(result.updated).toBe(0);
    expect(result.skipped).toBe(2); // identical + invalid
    expect(result.failed).toBe(0);
    expect(result.embeddings.succeeded).toBe(1);
    expect(calls.create).toEqual([deterministicImportId(toData({ articleNumber: "9" }))]);
    expect(calls.update).toEqual([]);
    expect(store.size).toBe(2);
    expect(result.totalsByLaw).toEqual([{ lawName: "Import Test Law Alpha", count: 2 }]);
    expect(result.totalArticles).toBe(2);
  });

  it("updates a changed existing row in place (same id, no duplicate) and re-embeds", async () => {
    const existing = toExisting({ content: "Previous synthetic content, different from the imported text." });
    const { db, calls, store } = makeFakeDb([existing], [existing.id]);
    const embedFn = vi.fn(okEmbed);

    const parsed = parseCorpusImport(JSON.stringify([validRow()]), "json");
    const result = await runCorpusImport(parsed, db, { embedFn, sleep: noSleep, embedDelayMs: 0 });

    expect(result.updated).toBe(1);
    expect(result.added).toBe(0);
    expect(calls.update).toEqual(["seed-existing-1"]);
    expect(calls.create).toEqual([]);
    expect(store.size).toBe(1);
    expect(embedFn).toHaveBeenCalledTimes(1);
    expect(calls.setEmbedding).toEqual(["seed-existing-1"]);
  });

  it("is idempotent: a second identical import adds nothing and spends no embeddings", async () => {
    const { db, calls } = makeFakeDb([], []);
    const embedFn = vi.fn(okEmbed);
    const parsed = parseCorpusImport(
      JSON.stringify([validRow(), validRow({ articleNumber: "2", title: "Second synthetic article" })]),
      "json",
    );
    const opts = { embedFn, sleep: noSleep, embedDelayMs: 0 };

    const first = await runCorpusImport(parsed, db, opts);
    expect(first.added).toBe(2);
    expect(embedFn).toHaveBeenCalledTimes(2);

    embedFn.mockClear();
    const second = await runCorpusImport(parsed, db, opts);
    expect(second.added).toBe(0);
    expect(second.updated).toBe(0);
    expect(second.skipped).toBe(2);
    expect(embedFn).not.toHaveBeenCalled();
    expect(calls.create).toHaveLength(2); // only from the first run
  });

  it("fills a missing embedding for an otherwise identical row (counted as updated)", async () => {
    const existing = toExisting(); // identical fields, but not in embedded set
    const { db, calls } = makeFakeDb([existing], []);
    const embedFn = vi.fn(okEmbed);

    const parsed = parseCorpusImport(JSON.stringify([validRow()]), "json");
    const result = await runCorpusImport(parsed, db, { embedFn, sleep: noSleep, embedDelayMs: 0 });

    expect(result.updated).toBe(1);
    expect(embedFn).toHaveBeenCalledTimes(1);
    expect(calls.setEmbedding).toEqual([existing.id]);
  });

  it("treats a lawNumber-only change as an update without re-embedding", async () => {
    const existing = toExisting(); // lawNumber null, already embedded
    const { db, calls } = makeFakeDb([existing], [existing.id]);
    const embedFn = vi.fn(okEmbed);

    const parsed = parseCorpusImport(JSON.stringify([validRow({ lawNumber: "33/2021" })]), "json");
    const result = await runCorpusImport(parsed, db, { embedFn, sleep: noSleep, embedDelayMs: 0 });

    expect(result.updated).toBe(1);
    expect(result.skipped).toBe(0);
    expect(embedFn).not.toHaveBeenCalled();
    expect(calls.update).toEqual(["seed-existing-1"]);
  });

  it("does not re-embed when only non-embedding fields (status) change", async () => {
    const existing = toExisting();
    const { db } = makeFakeDb([existing], [existing.id]);
    const embedFn = vi.fn(okEmbed);

    const parsed = parseCorpusImport(JSON.stringify([validRow({ status: "amended", amendedBy: "Synthetic amendment ref" })]), "json");
    const result = await runCorpusImport(parsed, db, { embedFn, sleep: noSleep, embedDelayMs: 0 });

    expect(result.updated).toBe(1);
    expect(embedFn).not.toHaveBeenCalled();
    expect(result.embeddings.skipped).toBe(0);
  });

  it("counts a DB failure as failed without aborting the rest of the batch", async () => {
    const { db, store } = makeFakeDb([], []);
    const realCreate = db.create.bind(db);
    db.create = async (data) => {
      if (data.articleNumber === "bad") throw new Error("simulated DB failure");
      return realCreate(data);
    };
    const parsed = parseCorpusImport(
      JSON.stringify([validRow({ articleNumber: "bad" }), validRow({ articleNumber: "good" })]),
      "json",
    );
    const result = await runCorpusImport(parsed, db, { embedFn: vi.fn(okEmbed), sleep: noSleep, embedDelayMs: 0 });

    expect(result.failed).toBe(1);
    expect(result.added).toBe(1);
    expect(store.size).toBe(1);
    const failedRow = result.rows.find((r) => r.outcome === "failed");
    expect(failedRow?.detail).toMatch(/simulated DB failure/);
  });

  it("falls back to update when create loses a unique-constraint race (P2002)", async () => {
    const raced = toExisting({ id: "raced-1", content: "Raced synthetic content from a concurrent import." });
    let findCalls = 0;
    const updated: string[] = [];
    const db: CorpusImportDb = {
      findExistingByKeys: vi.fn(async () => {
        findCalls++;
        return findCalls === 1 ? [] : [raced];
      }),
      findEmbeddedIds: vi.fn(async () => new Set<string>()),
      create: vi.fn(async () => {
        throw Object.assign(new Error("Unique constraint failed"), { code: "P2002" });
      }),
      update: vi.fn(async (id) => {
        updated.push(id);
      }),
      setEmbedding: vi.fn(async () => {}),
      countByLaw: vi.fn(async () => [{ lawName: raced.lawName, count: 1 }]),
      totalCount: vi.fn(async () => 1),
    };
    const parsed = parseCorpusImport(JSON.stringify([validRow()]), "json");
    const result = await runCorpusImport(parsed, db, { embedFn: vi.fn(okEmbed), sleep: noSleep, embedDelayMs: 0 });

    expect(result.updated).toBe(1);
    expect(result.added).toBe(0);
    expect(updated).toEqual(["raced-1"]);
  });

  it("processes embedding calls in input order across batches", async () => {
    const { db } = makeFakeDb([], []);
    const seen: string[] = [];
    const embedFn = vi.fn(async (text: string) => {
      seen.push(text);
      return { ok: true as const, vector: new Array(768).fill(0.01) };
    });
    const rows = [1, 2, 3, 4, 5].map((n) => validRow({ articleNumber: String(n), title: `Synthetic ${n}` }));
    const parsed = parseCorpusImport(JSON.stringify(rows), "json");
    const result = await runCorpusImport(parsed, db, {
      embedFn,
      sleep: noSleep,
      embedDelayMs: 0,
      batchSize: 2,
    });
    expect(result.added).toBe(5);
    expect(seen).toHaveLength(5);
    expect(seen[0]).toContain("Synthetic 1");
    expect(seen[4]).toContain("Synthetic 5");
  });
});

// ---------------------------------------------------------------------------
// Embedding retries / helpers
// ---------------------------------------------------------------------------

describe("embedWithRetries", () => {
  it("retries transient failures with backoff and then succeeds", async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    let attempts = 0;
    const fn = vi.fn(async () => {
      attempts++;
      return attempts < 3
        ? { ok: false as const, error: "HTTP 429 quota" }
        : { ok: true as const, vector: new Array(768).fill(0.01) };
    });
    const res = await embedWithRetries(fn, "text", { maxAttempts: 3, backoffMs: 100, sleep });
    expect(res.ok).toBe(true);
    expect(fn).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200]);
  });

  it("gives up after maxAttempts and does not retry a missing API key", async () => {
    const sleep = vi.fn(async () => {});
    const always429 = vi.fn(async () => ({ ok: false as const, error: "HTTP 429 quota" }));
    const r1 = await embedWithRetries(always429, "t", { maxAttempts: 3, backoffMs: 1, sleep });
    expect(r1.ok).toBe(false);
    expect(always429).toHaveBeenCalledTimes(3);

    const noKey = vi.fn(async () => ({ ok: false as const, error: "GEMINI_API_KEY is not set in the environment" }));
    const r2 = await embedWithRetries(noKey, "t", { maxAttempts: 3, backoffMs: 1, sleep });
    expect(r2.ok).toBe(false);
    expect(noKey).toHaveBeenCalledTimes(1);
  });

  it("records embedding failures in the report while keeping the saved row", async () => {
    const { db, store } = makeFakeDb([], []);
    const embedFn = vi.fn(async () => ({ ok: false as const, error: "HTTP 503 unavailable" }));
    const parsed = parseCorpusImport(JSON.stringify([validRow()]), "json");
    const result = await runCorpusImport(parsed, db, {
      embedFn,
      sleep: noSleep,
      embedDelayMs: 0,
      embedMaxAttempts: 2,
    });
    expect(embedFn).toHaveBeenCalledTimes(2);
    expect(result.added).toBe(1);
    expect(result.embeddings.failed).toBe(1);
    expect(store.size).toBe(1);
    expect(result.rows[0].detail).toMatch(/saved without embedding/);
  });
});

describe("identity helpers", () => {
  it("deterministicImportId is stable and key-sensitive", () => {
    const a = deterministicImportId(toData());
    expect(a).toBe(deterministicImportId(toData()));
    expect(a).not.toBe(deterministicImportId(toData({ articleNumber: "2" })));
    expect(a.startsWith("import-")).toBe(true);
  });

  it("isCorpusRowIdentical compares dates by instant and all text fields", () => {
    const existing = toExisting();
    expect(isCorpusRowIdentical(existing, toData())).toBe(true);
    expect(isCorpusRowIdentical(existing, toData({ title: "Other" }))).toBe(false);
    expect(isCorpusRowIdentical(existing, toData({ effectiveFrom: new Date("2021-01-01T00:00:00.000Z") }))).toBe(false);
  });
});
