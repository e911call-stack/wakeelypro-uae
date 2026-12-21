// tests/bootstrap-route.test.ts
// F4 regression tests: /api/admin/bootstrap is POST-only, bearer-token-only
// (never ?token=), requires an explicit confirm body for writes, and defaults
// to a non-destructive dry-run diff report.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const prismaMock = vi.hoisted(() => ({
  legalCorpus: {
    findMany: vi.fn(),
    upsert: vi.fn(),
    count: vi.fn(),
  },
  $queryRaw: vi.fn(),
  $executeRawUnsafe: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ prisma: prismaMock }));

vi.mock("@/lib/ai-gemini", () => ({
  isGeminiConfigured: vi.fn(() => true),
  generateEmbeddingDetailed: vi.fn(async () => ({
    ok: true,
    vector: new Array(768).fill(0.01),
    error: null,
  })),
}));

vi.mock("@/lib/session-server", () => ({
  requireFreshRole: vi.fn(async () => {
    // Simulate "not signed in": redirect() throws inside route handlers.
    throw new Error("NEXT_REDIRECT:/auth/login");
  }),
}));

vi.mock("@/lib/audit", () => ({ audit: vi.fn(async () => {}) }));

import { GET, POST } from "@/app/api/admin/bootstrap/route";
import { NextRequest } from "next/server";
import { CORPUS } from "../data/uae-corpus";

const TOKEN = "test-bootstrap-token-123";
const savedEnv = { ...process.env };

beforeEach(() => {
  vi.clearAllMocks();
  process.env.BOOTSTRAP_TOKEN = TOKEN;
  // Keep the rate limiter happy across test runs (in-memory store).
  process.env.DISABLE_RATE_LIMITS = "true";
  // Strip the per-article Gemini politeness delay in tests only.
  process.env.BOOTSTRAP_EMBED_DELAY_MS = "0";
});

afterEach(() => {
  process.env = { ...savedEnv };
});

function postReq(body?: object, headers: Record<string, string> = {}) {
  return new NextRequest("http://localhost:3000/api/admin/bootstrap", {
    method: "POST",
    headers: {
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      authorization: `Bearer ${TOKEN}`,
      ...(body !== undefined ? { "x-mock-body": JSON.stringify(body) } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe("GET /api/admin/bootstrap (F4)", () => {
  it("returns 405 with Allow: POST", async () => {
    const res = await GET();
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("POST");
    const json = await res.json();
    expect(json.error).toBe("method_not_allowed");
  });
});

describe("POST auth (F4)", () => {
  it("403 when no bearer and no admin session", async () => {
    const req = new NextRequest("http://localhost:3000/api/admin/bootstrap", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ confirm: "OVERWRITE_CORPUS" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
  });

  it("401 on an invalid bearer token (and never ?token=)", async () => {
    const req = new NextRequest("http://localhost:3000/api/admin/bootstrap", {
      method: "POST",
      headers: { authorization: "Bearer wrong-token" },
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });
});

describe("POST dry-run (F4)", () => {
  it("no confirm body → dry-run diff, NOTHING written", async () => {
    // Use a REAL corpus id with mutated content so it registers as an update.
    const realId = CORPUS[0].id as string;
    prismaMock.legalCorpus.findMany.mockResolvedValue([
      { id: realId, content: "old content that differs" },
    ]);
    const res = await POST(postReq());
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.dryRun).toBe(true);
    expect(json.ok).toBe(true);
    expect(json.diff.create).toBeGreaterThanOrEqual(0);
    expect(json.diff.update).toBeGreaterThanOrEqual(1); // art-1 differs
    // No writes, no paid Gemini calls.
    expect(prismaMock.legalCorpus.upsert).not.toHaveBeenCalled();
    expect(prismaMock.$executeRawUnsafe).not.toHaveBeenCalled();
  });

  it("explicit dryRun:true → diff report, nothing written", async () => {
    prismaMock.legalCorpus.findMany.mockResolvedValue([]);
    const res = await POST(postReq({ dryRun: true }));
    const json = await res.json();
    expect(json.dryRun).toBe(true);
    expect(prismaMock.legalCorpus.upsert).not.toHaveBeenCalled();
  });

  it("POST without JSON body defaults to dry-run (not ingest)", async () => {
    const req = new NextRequest("http://localhost:3000/api/admin/bootstrap", {
      method: "POST",
      headers: { authorization: `Bearer ${TOKEN}` },
    });
    prismaMock.legalCorpus.findMany.mockResolvedValue([]);
    const res = await POST(req);
    const json = await res.json();
    expect(json.dryRun).toBe(true);
    expect(prismaMock.legalCorpus.upsert).not.toHaveBeenCalled();
  });
});

describe("POST confirmed ingest (F4)", () => {
  it("confirm body performs the upsert + embedding write", async () => {
    prismaMock.legalCorpus.findMany.mockResolvedValue([]);
    prismaMock.legalCorpus.upsert.mockResolvedValue({});
    prismaMock.legalCorpus.count.mockResolvedValue(67);
    prismaMock.$queryRaw.mockResolvedValue([{ count: 67n }]);
    prismaMock.$executeRawUnsafe.mockResolvedValue(1);

    const res = await POST(postReq({ confirm: "OVERWRITE_CORPUS" }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.dryRun).toBeUndefined();
    expect(prismaMock.legalCorpus.upsert).toHaveBeenCalled();
    expect(prismaMock.$executeRawUnsafe).toHaveBeenCalled();
  });

  it("a wrong confirm string does NOT ingest (falls back to dry-run)", async () => {
    prismaMock.legalCorpus.findMany.mockResolvedValue([]);
    const res = await POST(postReq({ confirm: "yes-please" }));
    const json = await res.json();
    expect(json.dryRun).toBe(true);
    expect(prismaMock.legalCorpus.upsert).not.toHaveBeenCalled();
  });
});
