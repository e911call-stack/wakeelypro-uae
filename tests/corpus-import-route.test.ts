// tests/corpus-import-route.test.ts
// Route tests for POST /api/admin/law/import: admin-only guard, permission
// gate, dry-run-by-default preview, confirmed import with audit logging.
// Prisma / Gemini / session / audit are mocked (bootstrap-route.test.ts
// style); all fixture text is synthetic.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest, NextResponse } from "next/server";

const prismaMock = vi.hoisted(() => ({
  legalCorpus: {
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    groupBy: vi.fn(),
    count: vi.fn(),
  },
  $queryRawUnsafe: vi.fn(),
  $executeRawUnsafe: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ prisma: prismaMock }));

const embedMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/ai-gemini", () => ({
  isGeminiConfigured: vi.fn(() => true),
  generateEmbeddingDetailed: embedMock,
}));

const guardMock = vi.hoisted(() => vi.fn());
const permsMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/session-server", () => ({
  guardAdminApi: guardMock,
  getUserPermissions: permsMock,
}));

vi.mock("@/lib/audit", () => ({ audit: vi.fn(async () => {}) }));

import { POST } from "@/app/api/admin/law/import/route";
import { audit } from "@/lib/audit";

const CONTENT = "Synthetic test content for bulk import route tests only, not legal text.";

function existingRow(overrides: Record<string, unknown> = {}) {
  // Matches what csvBody() emits for the "identical" fixture rows below:
  // only lawName/lawType/articleNumber/title/content are populated.
  return {
    id: "seed-1",
    lawName: "Import Test Law Alpha",
    lawNameEn: null,
    lawNumber: null,
    lawType: "civil",
    articleNumber: "1",
    title: "Synthetic title one",
    content: CONTENT,
    status: "in_force",
    effectiveFrom: null,
    amendedBy: null,
    supersededBy: null,
    sourceUrl: null,
    metadata: { source: "manual-curation" },
    ...overrides,
  };
}

function csvBody(rows: Array<Record<string, string>>): string {
  const header = "lawName,lawNameEn,lawNumber,lawType,articleNumber,title,content,status,effectiveFrom,amendedBy,supersededBy,sourceUrl";
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const lines = rows.map((r) =>
    [r.lawName ?? "", r.lawNameEn ?? "", r.lawNumber ?? "", r.lawType ?? "", r.articleNumber ?? "", r.title ?? "", r.content ?? "", r.status ?? "", r.effectiveFrom ?? "", r.amendedBy ?? "", r.supersededBy ?? "", r.sourceUrl ?? ""]
      .map(esc)
      .join(","),
  );
  return [header, ...lines].join("\n");
}

const newRow = {
  lawName: "Import Test Law Alpha",
  lawType: "civil",
  articleNumber: "77",
  title: "Synthetic new article",
  content: CONTENT,
};

function postReq(body: unknown) {
  return new NextRequest("http://localhost:3000/api/admin/law/import", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const savedEnv = { ...process.env };

beforeEach(() => {
  vi.clearAllMocks();
  process.env.DISABLE_RATE_LIMITS = "true"; // in-memory limiter is fine in dev/test
  guardMock.mockResolvedValue({ ok: true, session: { id: "admin-1", role: "ADMIN" } });
  permsMock.mockResolvedValue({ permissions: new Set(["legal_content:write"]) });
  embedMock.mockResolvedValue({ ok: true, vector: new Array(768).fill(0.01) });
  prismaMock.legalCorpus.findMany.mockResolvedValue([]);
  prismaMock.legalCorpus.create.mockImplementation(async ({ data }: { data: { id: string } }) => ({ id: data.id }));
  prismaMock.legalCorpus.update.mockResolvedValue({});
  prismaMock.legalCorpus.groupBy.mockResolvedValue([{ lawName: "Import Test Law Alpha", _count: { _all: 1 } }]);
  prismaMock.legalCorpus.count.mockResolvedValue(1);
  prismaMock.$queryRawUnsafe.mockResolvedValue([]);
  prismaMock.$executeRawUnsafe.mockResolvedValue(1);
});

afterEach(() => {
  process.env = { ...savedEnv };
});

describe("POST /api/admin/law/import auth", () => {
  it("401 when the admin guard rejects (no writes, no audit import entry)", async () => {
    guardMock.mockResolvedValue({
      ok: false,
      response: NextResponse.json({ error: "unauthorized" }, { status: 401 }),
    });
    const res = await POST(postReq({ text: csvBody([newRow]) }));
    expect(res.status).toBe(401);
    expect(prismaMock.legalCorpus.create).not.toHaveBeenCalled();
    expect(audit).not.toHaveBeenCalled();
  });

  it("403 when the admin lacks the legal_content:write permission", async () => {
    permsMock.mockResolvedValue({ permissions: new Set<string>() });
    const res = await POST(postReq({ text: csvBody([newRow]) }));
    expect(res.status).toBe(403);
    expect(prismaMock.legalCorpus.create).not.toHaveBeenCalled();
  });
});

describe("POST /api/admin/law/import validation", () => {
  it("400 on a missing/invalid body", async () => {
    const res = await POST(postReq({ nope: true }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("invalid_request");
  });

  it("400 invalid_file when a required column is missing", async () => {
    const res = await POST(postReq({ text: "lawName,lawType,content\nX,civil,some long synthetic content here" }));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toBe("invalid_file");
    expect(json.detail).toMatch(/articleNumber/);
    expect(prismaMock.legalCorpus.create).not.toHaveBeenCalled();
  });
});

describe("POST /api/admin/law/import dry-run preview", () => {
  it("without confirm: previews create/skip/error counts and writes nothing", async () => {
    prismaMock.legalCorpus.findMany.mockResolvedValue([existingRow()]);
    prismaMock.$queryRawUnsafe.mockResolvedValue([{ id: "seed-1" }]); // already embedded

    const res = await POST(
      postReq({
        text: csvBody([
          { ...newRow, articleNumber: "1", title: "Synthetic title one" }, // identical -> skip
          newRow, // new -> create
          { ...newRow, articleNumber: "78", lawType: "bogus" }, // invalid -> error
        ]),
      }),
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.dryRun).toBe(true);
    expect(json.preview).toMatchObject({ totalRows: 3, plannedCreate: 1, plannedUpdate: 0, plannedSkip: 1, errorRows: 1 });
    expect(prismaMock.legalCorpus.create).not.toHaveBeenCalled();
    expect(prismaMock.legalCorpus.update).not.toHaveBeenCalled();
    expect(prismaMock.$executeRawUnsafe).not.toHaveBeenCalled();
    expect(embedMock).not.toHaveBeenCalled();
    expect(audit).toHaveBeenCalledWith(
      "corpus.import_preview",
      "LegalCorpus",
      "bulk-import",
      expect.objectContaining({ actorId: "admin-1", reasonCode: "corpus_bulk_import_dry_run" }),
      true,
    );
  });

  it("dryRun:true stays a preview even when confirm is sent", async () => {
    const res = await POST(postReq({ text: csvBody([newRow]), dryRun: true, confirm: "IMPORT_CORPUS" }));
    const json = await res.json();
    expect(json.dryRun).toBe(true);
    expect(prismaMock.legalCorpus.create).not.toHaveBeenCalled();
  });
});

describe("POST /api/admin/law/import confirmed import", () => {
  it("creates new rows, updates changed rows, embeds, reports totals and audits", async () => {
    prismaMock.legalCorpus.findMany.mockResolvedValue([
      existingRow({ content: "Previous synthetic content that will be replaced by the import." }),
    ]);
    prismaMock.$queryRawUnsafe.mockResolvedValue([{ id: "seed-1" }]);

    const res = await POST(
      postReq({
        text: csvBody([
          { ...newRow, articleNumber: "1", title: "Synthetic title one" }, // content differs -> update seed-1
          newRow, // new -> create
        ]),
        confirm: "IMPORT_CORPUS",
      }),
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.dryRun).toBe(false);
    expect(json.report).toMatchObject({ added: 1, updated: 1, skipped: 0, failed: 0 });
    expect(json.report.embeddings.succeeded).toBe(2);
    expect(json.totalsByLaw).toEqual([{ lawName: "Import Test Law Alpha", count: 1 }]);

    expect(prismaMock.legalCorpus.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "seed-1" } }),
    );
    expect(prismaMock.legalCorpus.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ lawName: "Import Test Law Alpha", articleNumber: "77" }),
      }),
    );
    expect(prismaMock.$executeRawUnsafe).toHaveBeenCalledTimes(2);
    expect(audit).toHaveBeenCalledWith(
      "corpus.imported",
      "LegalCorpus",
      "bulk-import",
      expect.objectContaining({
        actorId: "admin-1",
        reasonCode: "corpus_bulk_import",
        after: expect.objectContaining({ added: 1, updated: 1, failed: 0 }),
      }),
      true,
    );
  });

  it("an unchanged re-import reports skipped and spends no embedding calls", async () => {
    prismaMock.legalCorpus.findMany.mockResolvedValue([existingRow()]);
    prismaMock.$queryRawUnsafe.mockResolvedValue([{ id: "seed-1" }]);

    const res = await POST(
      postReq({
        text: csvBody([{ ...newRow, articleNumber: "1", title: "Synthetic title one" }]),
        confirm: "IMPORT_CORPUS",
      }),
    );
    const json = await res.json();
    expect(json.report).toMatchObject({ added: 0, updated: 0, skipped: 1, failed: 0 });
    expect(embedMock).not.toHaveBeenCalled();
    expect(prismaMock.legalCorpus.create).not.toHaveBeenCalled();
    expect(prismaMock.legalCorpus.update).not.toHaveBeenCalled();
  });
});
