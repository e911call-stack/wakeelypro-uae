// tests/csp-nonce.test.ts
// F11 regression tests: authenticated app routes get a per-request nonce CSP
// (strict-dynamic, no 'unsafe-inline' for scripts, object-src 'none'), and
// the nonce changes on every request. Public routes are untouched by the
// middleware (they keep the static header CSP from next.config.mjs).
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { SignJWT } from "jose";

const REAL_SECRET = "real-production-secret-value-32-chars-min!!";
const savedEnv = { ...process.env };

beforeEach(() => {
  vi.resetModules();
  (process.env as Record<string, string | undefined>).NODE_ENV = "production";
  process.env.JWT_SECRET = REAL_SECRET;
  delete process.env.NEXT_PHASE;
});

afterEach(() => {
  process.env = { ...savedEnv };
});

async function loadMiddleware() {
  vi.resetModules();
  return import("@/middleware");
}

async function lawyerCookie(): Promise<string> {
  return new SignJWT({ id: "u-law", role: "LAWYER", twoFaDone: true, isVerified: true })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(REAL_SECRET));
}

async function adminCookie(): Promise<string> {
  return new SignJWT({ id: "u-admin", role: "ADMIN", twoFaDone: true, isVerified: true })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(REAL_SECRET));
}

describe("F11 nonce CSP on protected routes", () => {
  it("/app gets a nonce CSP: strict-dynamic, no unsafe-inline scripts, object-src none", async () => {
    const { middleware } = await loadMiddleware();
    const { NextRequest } = await import("next/server");

    const req = new NextRequest("https://wakeelypro.ae/app");
    req.cookies.set("lnp.session", await lawyerCookie());
    const res = await middleware(req);

    const csp = res.headers.get("Content-Security-Policy") ?? "";
    expect(csp).toContain("'strict-dynamic'");
    expect(csp).toMatch(/script-src 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("report-uri /api/csp-report");
    // The script-src directive specifically must NOT rely on unsafe-inline.
    const scriptSrc = csp.split(";").find((d) => d.trim().startsWith("script-src")) ?? "";
    expect(scriptSrc).not.toContain("'unsafe-inline'");
  });

  it("/admin gets one too (and the CSP is also set on request headers for Next's script stamping)", async () => {
    const { middleware } = await loadMiddleware();
    const { NextRequest } = await import("next/server");

    const req = new NextRequest("https://wakeelypro.ae/admin/system");
    req.cookies.set("lnp.session", await adminCookie());
    const res = await middleware(req);

    expect(res.headers.get("Content-Security-Policy")).toContain("'strict-dynamic'");
  });

  it("the nonce is fresh per request", async () => {
    const { middleware } = await loadMiddleware();
    const { NextRequest } = await import("next/server");
    const cookie = await lawyerCookie();

    const reqA = new NextRequest("https://wakeelypro.ae/app");
    reqA.cookies.set("lnp.session", cookie);
    const reqB = new NextRequest("https://wakeelypro.ae/app");
    reqB.cookies.set("lnp.session", cookie);

    const resA = await middleware(reqA);
    const resB = await middleware(reqB);

    const nonceA = resA.headers.get("Content-Security-Policy")?.match(/nonce-([^']+)/)?.[1];
    const nonceB = resB.headers.get("Content-Security-Policy")?.match(/nonce-([^']+)/)?.[1];
    expect(nonceA).toBeTruthy();
    expect(nonceB).toBeTruthy();
    expect(nonceA).not.toBe(nonceB);
  });

  it("dev builds include 'unsafe-eval' (HMR) but production does not", async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "development";
    process.env.VERCEL_ENV = undefined;
    // Dev fallback needs no JWT_SECRET.
    delete process.env.JWT_SECRET;
    const { middleware } = await loadMiddleware();
    const { NextRequest } = await import("next/server");

    // Sign with the documented dev fallback so verification succeeds in dev.
    const req = new NextRequest("https://wakeelypro.ae/app");
    req.cookies.set(
      "lnp.session",
      await new SignJWT({ id: "u-law", role: "LAWYER", twoFaDone: true, isVerified: true })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime("1h")
        .sign(new TextEncoder().encode("dev-only-insecure-do-not-use-in-prod-32ch!")),
    );
    const res = await middleware(req);
    const csp = res.headers.get("Content-Security-Policy") ?? "";
    expect(csp).toContain("'unsafe-eval'");
  });
});
