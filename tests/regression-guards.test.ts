// tests/regression-guards.test.ts
// Regression tests for the Dec-2026 review fixes, plus invariant checks for the
// "do not touch" items in AI_CONTEXT.md. Each block names the bug it pins.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";
import { NextResponse } from "next/server";

const read = (p: string) => readFileSync(resolve(process.cwd(), p), "utf-8");

// ---------------------------------------------------------------------------
// Fix 1 — GET /api/mcp/migrate must not disclose schema/corpus internals to
// anonymous callers.
// ---------------------------------------------------------------------------
describe("regression: /api/mcp/migrate GET discloses only a boolean to anonymous callers", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  const okStatus = {
    ok: true,
    value: {
      migrationNeeded: true,
      reasons: ["missing embedding column"],
      columnsPresent: { embedding: false },
      totalArticles: 1234,
      inForceArticles: 1200,
      withEmbeddings: 0,
    },
  };

  async function loadGet(isAdmin: boolean) {
    vi.doMock("@/lib/legal-corpus", () => ({ detectMigrationStatus: async () => okStatus }));
    vi.doMock("@/lib/session-server", () => ({
      guardAdminApi: async () =>
        isAdmin
          ? { ok: true, session: { id: "admin" } }
          : { ok: false, response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) },
    }));
    vi.doMock("@/lib/db", () => ({ prisma: {} }));
    vi.doMock("@/lib/audit", () => ({ audit: async () => {} }));
    vi.doMock("@/lib/api-error", () => ({ handleApiError: () => NextResponse.json({}, { status: 500 }) }));
    vi.doMock("@/lib/pgvector-setup-sql", () => ({ PGVECTOR_SETUP_STATEMENTS: [] }));
    const mod = await import("@/app/api/mcp/migrate/route");
    return mod.GET;
  }

  it("anonymous caller gets only migrationNeeded (no columns, counts, or reasons)", async () => {
    const GET = await loadGet(false);
    const res = await GET();
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json).toEqual({ migrationNeeded: true });
  });

  it("admin caller still gets the full diagnostic payload", async () => {
    const GET = await loadGet(true);
    const json = await (await GET()).json();
    expect(json.totalArticles).toBe(1234);
    expect(json.columnsPresent).toEqual({ embedding: false });
  });

  it("source keeps the admin gate on the GET path (static guard)", () => {
    const src = read("src/app/api/mcp/migrate/route.ts");
    expect(src).toContain("guardAdminApi()");
    expect(src).toMatch(/if \(!isAdmin\) \{\s*return NextResponse\.json\(\{ migrationNeeded: r\.value\.migrationNeeded \}\)/);
  });
});

// ---------------------------------------------------------------------------
// Fix 2 — attorney message send must answer malformed JSON with 400, not 500.
// ---------------------------------------------------------------------------
describe("regression: /api/attorney/messages rejects malformed JSON with 400", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  async function loadPost() {
    vi.doMock("@/lib/db", () => ({ prisma: { conversation: {}, message: {} } }));
    vi.doMock("@/lib/session-server", () => ({
      requireLawyer: async () => ({ session: { id: "u1" }, lawyerId: "l1" }),
      requireVerifiedLawyer: async () => ({ session: { id: "u1" }, lawyerId: "l1" }),
    }));
    vi.doMock("@/lib/audit", () => ({ audit: async () => {} }));
    vi.doMock("@/lib/api-error", () => ({ handleApiError: () => NextResponse.json({ error: "server" }, { status: 500 }) }));
    vi.doMock("@/lib/rate-limit", () => ({ checkRateLimitAsync: async () => ({ allowed: true }) }));
    const mod = await import("@/app/api/attorney/messages/route");
    return mod.POST;
  }

  it("returns 400 invalid_request for a body that is not JSON", async () => {
    const POST = await loadPost();
    const req = new Request("http://localhost/api/attorney/messages", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{not json",
    }) as unknown as import("next/server").NextRequest;
    const res = await POST(req);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid_request" });
  });
});

// ---------------------------------------------------------------------------
// Invariants from AI_CONTEXT.md "Do not touch without understanding".
// If one of these fails, you probably reverted a production fix. Do not
// weaken the assertion; discuss with the owner first.
// ---------------------------------------------------------------------------
describe("invariant: production fixes that must not regress", () => {
  it("light-only color scheme is declared (Android Chrome force-dark bug, 881584d)", () => {
    expect(read("src/app/globals.css")).toMatch(/color-scheme:\s*only light/);
  });

  it("CSP allows blob: media and microphone is permitted for voice", () => {
    const cfg = read("next.config.mjs");
    expect(cfg).toMatch(/media-src[^;'"]*'self'[^;'"]*blob:/);
    expect(cfg).toMatch(/microphone=\(self\)/);
  });

  it("Gemini STT uses camelCase inlineData, not snake_case (16f0625)", () => {
    const src = read("src/lib/voice-server.ts");
    expect(src).toContain("inlineData");
    // Request bodies must never be built with a snake_case key. Reading a
    // snake_case fallback from responses (no colon) is allowed.
    expect(src).not.toMatch(/inline_data\s*:/);
  });

  it("EMAIL_DEV_BYPASS is ignored in production", () => {
    const src = read("src/lib/email-otp.ts");
    expect(src).toMatch(/EMAIL_DEV_BYPASS === "true" && process\.env\.NODE_ENV !== "production"/);
  });

  it("test-login stays disabled on any Vercel environment", () => {
    const src = read("src/app/api/test/login/route.ts");
    expect(src).toContain('process.env.VERCEL_ENV !== undefined');
    expect(src).toContain('process.env.NODE_ENV === "production"');
  });

  it("middleware never falls back to a hardcoded JWT secret", () => {
    const src = read("src/middleware.ts");
    expect(src).not.toMatch(/secret\s*=\s*["'][^"']{8,}["']/);
    expect(src).toContain("resolveJwtSecret");
  });
});

// ---------------------------------------------------------------------------
// Dependency advisories: transitive packages patched via npm overrides must
// stay pinned at or above the fixed versions (PR #25, npm audit gate).
// ---------------------------------------------------------------------------
describe("invariant: patched transitive dependencies stay overridden", () => {
  const pkg = JSON.parse(read("package.json"));

  it("cross-spawn is overridden to a patched 7.1.x release", () => {
    expect(pkg.overrides["cross-spawn"]).toBe("^7.1.1");
  });

  it("dompurify is overridden to a patched 3.5.x release", () => {
    expect(pkg.overrides["dompurify"]).toBe("^3.5.0");
  });
});


// ---------------------------------------------------------------------------
// Earnings: a refunded payment must still count in gross, so net = gross - refunded
// is never understated (finance.ts, attorney earnings).
// ---------------------------------------------------------------------------
describe("regression: attorney net earnings include refunded payments in gross", () => {
  const src = read("src/lib/attorney/finance.ts");

  it("gross aggregate includes REFUNDED payments", () => {
    expect(src).toMatch(/status: \{ in: \["PAID", "REFUNDED"\] \}/);
  });

  it("monthly gross includes REFUNDED rows (same rule as the total)", () => {
    expect(src).toMatch(/WHEN "Payment"\."status" IN \('PAID', 'REFUNDED'\)/);
  });

  it("net is still computed as gross minus refunded", () => {
    expect(src).toContain("netEarnedFils: grossEarnedFils - refundedFils");
  });
});

// ---------------------------------------------------------------------------
// Unverified lawyers must not perform business actions. Every lawyer action
// route must use requireVerifiedLawyer (which checks LawyerProfile.verified).
// ---------------------------------------------------------------------------
describe("regression: unverified lawyers cannot perform business actions", () => {
  const actionRoutes = [
    "src/app/api/attorney/inquiries/[id]/accept/route.ts",
    "src/app/api/attorney/inquiries/[id]/decline/route.ts",
    "src/app/api/attorney/appointments/[id]/cancel/route.ts",
    "src/app/api/attorney/appointments/[id]/complete/route.ts",
    "src/app/api/attorney/appointments/[id]/confirm/route.ts",
    "src/app/api/attorney/consultations/[id]/complete/route.ts",
    "src/app/api/attorney/messages/route.ts",
    "src/app/api/attorney/availability/route.ts",
  ];

  for (const f of actionRoutes) {
    it(`${f} uses requireVerifiedLawyer, not plain requireLawyer`, () => {
      const src = read(f);
      expect(src).toContain("requireVerifiedLawyer()");
      expect(src).not.toMatch(/await requireLawyer\(\)/);
    });
  }

  it("requireVerifiedLawyer checks the verified flag and answers 403", () => {
    const src = read("src/lib/session-server.ts");
    const fn = src.slice(src.indexOf("export async function requireVerifiedLawyer"));
    expect(fn).toContain("select: { verified: true }");
    expect(fn).toContain("!profile?.verified");
    expect(fn).toContain('"lawyer_not_verified"');
    expect(fn).toMatch(/status: 403/);
  });
});
