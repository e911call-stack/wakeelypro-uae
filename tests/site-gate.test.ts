// tests/site-gate.test.ts
// Site-gate regression tests: every page/API sits behind a verified-email
// session (JWT claim isVerified===true, issued only after email-OTP proof).
// Unauthenticated page requests redirect to /gate; API requests get 401
// JSON — never content. Allowlisted paths (auth, gate, health, cron,
// static assets) pass through.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { SignJWT } from "jose";

const REAL_SECRET = "real-production-secret-value-32-chars-min!!";
const savedEnv = { ...process.env };

beforeEach(() => {
  vi.resetModules();
  (process.env as Record<string, string | undefined>).NODE_ENV = "production";
  process.env.JWT_SECRET = REAL_SECRET;
  delete process.env.NEXT_PHASE;
  delete process.env.VERCEL_ENV;
});

afterEach(() => {
  process.env = { ...savedEnv };
});

async function loadMiddleware() {
  vi.resetModules();
  return import("@/middleware");
}

async function token(claims: Record<string, unknown>): Promise<string> {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(REAL_SECRET));
}

async function req(url: string, cookieValue?: string) {
  const { NextRequest } = await import("next/server");
  const r = new NextRequest(url);
  if (cookieValue) r.cookies.set("lnp.session", cookieValue);
  return r;
}

describe("site gate — pages", () => {
  it("unauthenticated visitors can read the home page", async () => {
    const { middleware } = await loadMiddleware();
    const res = await middleware(await req("https://wakeelypro.ae/"));
    expect(res.status).toBe(200);
  });

  it("unauthenticated tool page redirects to /gate", async () => {
    const { middleware } = await loadMiddleware();
    const res = await middleware(await req("https://wakeelypro.ae/intake"));
    expect(res.status).toBe(307);
    const loc = res.headers.get("location") ?? "";
    expect(loc).toContain("/gate");
    expect(loc).toContain("callbackUrl=%2Fintake");
  });

  it("unauthenticated deep page preserves the full path+query as callbackUrl", async () => {
    const { middleware } = await loadMiddleware();
    const res = await middleware(await req("https://wakeelypro.ae/contracts/rental?x=1"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("callbackUrl=%2Fcontracts%2Frental%3Fx%3D1");
  });

  it("signed token WITHOUT isVerified claim is treated as unverified → /gate", async () => {
    const { middleware } = await loadMiddleware();
    const legacy = await token({ id: "u1", role: "CITIZEN" });
    const res = await middleware(await req("https://wakeelypro.ae/intake", legacy));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("/gate");
  });

  it("verified token passes", async () => {
    const { middleware } = await loadMiddleware();
    const good = await token({ id: "u1", role: "CITIZEN", isVerified: true });
    const res = await middleware(await req("https://wakeelypro.ae/", good));
    expect(res.headers.get("location")).toBeNull();
  });

  it("verified CITIZEN hitting /admin still bounces to /", async () => {
    const { middleware } = await loadMiddleware();
    const good = await token({ id: "u1", role: "CITIZEN", isVerified: true });
    const res = await middleware(await req("https://wakeelypro.ae/admin", good));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://wakeelypro.ae/");
  });
});

describe("site gate — APIs return 401 JSON, never content", () => {
  it("unauthenticated API → 401 registration_required", async () => {
    const { middleware } = await loadMiddleware();
    const res = await middleware(await req("https://wakeelypro.ae/api/legal/questions"));
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe("registration_required");
  });

  it("unverified-claim token on API → 401", async () => {
    const { middleware } = await loadMiddleware();
    const legacy = await token({ id: "u1", role: "CITIZEN" });
    const res = await middleware(await req("https://wakeelypro.ae/api/legal/questions", legacy));
    expect(res.status).toBe(401);
  });

  it("verified token on API passes through to the route handler", async () => {
    const { middleware } = await loadMiddleware();
    const good = await token({ id: "u1", role: "CITIZEN", isVerified: true });
    const res = await middleware(await req("https://wakeelypro.ae/api/legal/questions", good));
    expect(res.headers.get("location")).toBeNull();
    expect(res.status).toBe(200);
  });
});

describe("site gate — allowlist passes without a session", () => {
  it.each([
    "https://wakeelypro.ae/gate",
    "https://wakeelypro.ae/auth/login",
    "https://wakeelypro.ae/auth/register",
    "https://wakeelypro.ae/maintenance",
    "https://wakeelypro.ae/api/health",
    "https://wakeelypro.ae/api/auth/email-otp/request",
    "https://wakeelypro.ae/api/auth/email-otp/verify",
    "https://wakeelypro.ae/api/auth/register",
    "https://wakeelypro.ae/api/admin/cleanup",
    "https://wakeelypro.ae/api/test/login",
    "https://wakeelypro.ae/_next/static/chunks/app/page-abc123.js",
    "https://wakeelypro.ae/favicon.ico",
    "https://wakeelypro.ae/logo.png",
  ])("%s passes through", async (url) => {
    const { middleware } = await loadMiddleware();
    const res = await middleware(await req(url));
    expect(res.headers.get("location")).toBeNull();
    expect(res.status).toBe(200);
  });
});
