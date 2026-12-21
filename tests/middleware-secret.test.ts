// tests/middleware-secret.test.ts
// F5 regression tests: JWT-secret resolution is shared (auth.ts + middleware)
// and a production environment without a valid secret NEVER verifies tokens.
//
// The old behaviour verified tokens against the hardcoded literal
// "__invalid_secret_production_block__" (in the public repo), which allowed
// anyone to mint role:"ADMIN" tokens and pass the middleware gate.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { SignJWT } from "jose";

// The poisoned literal that used to be middleware's production fallback.
const OLD_PUBLIC_LITERAL = "__invalid_secret_production_block__";
const REAL_SECRET = "real-production-secret-value-32-chars-min!!";

const savedEnv = { ...process.env };

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  process.env = { ...savedEnv };
});

function setEnv(env: Record<string, string | undefined>) {
  for (const [k, v] of Object.entries(env)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

describe("resolveJwtSecret (F5)", () => {
  it("production + missing JWT_SECRET → production_blocked, secret is null", async () => {
    setEnv({ NODE_ENV: "production", JWT_SECRET: undefined, NEXT_PHASE: undefined, VERCEL_ENV: undefined });
    const { resolveJwtSecret } = await import("@/lib/jwt-secret");
    const r = resolveJwtSecret();
    expect(r.status).toBe("production_blocked");
    expect(r.secret).toBeNull();
  });

  it("production + short JWT_SECRET (<32 chars) → production_blocked", async () => {
    setEnv({ NODE_ENV: "production", JWT_SECRET: "too-short", NEXT_PHASE: undefined });
    const { resolveJwtSecret } = await import("@/lib/jwt-secret");
    expect(resolveJwtSecret().status).toBe("production_blocked");
  });

  it("local dev + missing secret → dev_fallback", async () => {
    setEnv({ NODE_ENV: "development", JWT_SECRET: undefined, NEXT_PHASE: undefined, VERCEL_ENV: undefined });
    const { resolveJwtSecret } = await import("@/lib/jwt-secret");
    const r = resolveJwtSecret();
    expect(r.status).toBe("dev_fallback");
    if (r.status !== "dev_fallback") return; // narrow the union for TS
    // And the fallback is NOT the poisoned production literal.
    expect(new TextDecoder().decode(r.secret)).not.toContain("__invalid");
  });

  it("any environment on Vercel (VERCEL_ENV set) + missing secret → blocked, no fallback", async () => {
    setEnv({ NODE_ENV: "development", JWT_SECRET: undefined, VERCEL_ENV: "preview", NEXT_PHASE: undefined });
    const { resolveJwtSecret } = await import("@/lib/jwt-secret");
    expect(resolveJwtSecret().status).toBe("production_blocked");
  });

  it("valid 32+ char secret → ok", async () => {
    setEnv({ NODE_ENV: "production", JWT_SECRET: REAL_SECRET, NEXT_PHASE: undefined });
    const { resolveJwtSecret } = await import("@/lib/jwt-secret");
    const r = resolveJwtSecret();
    expect(r.status).toBe("ok");
    if (r.status !== "ok") return; // narrow the union for TS
    expect(new TextDecoder().decode(r.secret)).toBe(REAL_SECRET);
  });
});

describe("middleware in a blocked environment (F5)", () => {
  it("redirects /admin to /maintenance WITHOUT verifying any token", async () => {
    setEnv({ NODE_ENV: "production", JWT_SECRET: undefined, NEXT_PHASE: undefined, VERCEL_ENV: undefined });
    vi.resetModules();
    const { middleware } = await import("@/middleware");
    const { NextRequest } = await import("next/server");

    // Token signed with the OLD PUBLIC LITERAL — under the old code this
    // would have VERIFIED and (with role ADMIN) passed the gate.
    const poisoned = await new SignJWT({ id: "attacker", role: "ADMIN", twoFaDone: true })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode(OLD_PUBLIC_LITERAL));

    const req = new NextRequest("https://wakeelypro.ae/admin/system");
    req.cookies.set("lnp.session", poisoned);
    const res = await middleware(req);

    // Redirected to maintenance — the token was never verified.
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://wakeelypro.ae/maintenance");
  });

  it("redirects /dashboard to /maintenance in a blocked environment (all protected routes)", async () => {
    setEnv({ NODE_ENV: "production", JWT_SECRET: undefined, NEXT_PHASE: undefined, VERCEL_ENV: undefined });
    vi.resetModules();
    const { middleware } = await import("@/middleware");
    const { NextRequest } = await import("next/server");

    const req = new NextRequest("https://wakeelypro.ae/dashboard");
    const res = await middleware(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://wakeelypro.ae/maintenance");
  });
});

describe("middleware with a real secret (F5 sanity)", () => {
  it("verifies against the shared secret; old-literal tokens fail verification → login redirect", async () => {
    setEnv({ NODE_ENV: "production", JWT_SECRET: REAL_SECRET, NEXT_PHASE: undefined });
    vi.resetModules();
    const { middleware } = await import("@/middleware");
    const { NextRequest } = await import("next/server");

    // Poisoned token (signed with the old literal) must now fail signature
    // verification and be bounced to the site gate — never to /admin.
    const poisoned = await new SignJWT({ id: "attacker", role: "ADMIN", twoFaDone: true })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode(OLD_PUBLIC_LITERAL));

    const req = new NextRequest("https://wakeelypro.ae/admin/system");
    req.cookies.set("lnp.session", poisoned);
    const res = await middleware(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("/gate");
  });

  it("a legitimately signed ADMIN token still reaches /admin (no regression)", async () => {
    setEnv({ NODE_ENV: "production", JWT_SECRET: REAL_SECRET, NEXT_PHASE: undefined });
    vi.resetModules();
    const { middleware } = await import("@/middleware");
    const { NextRequest } = await import("next/server");

    const legit = await new SignJWT({ id: "admin-1", role: "ADMIN", twoFaDone: true, isVerified: true })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode(REAL_SECRET));

    const req = new NextRequest("https://wakeelypro.ae/admin/system");
    req.cookies.set("lnp.session", legit);
    const res = await middleware(req);
    // Reached the app (no redirect): verification against the shared secret
    // succeeded for a legitimate token. (Header injection is Next-internal
    // and not observable on the response in this environment.)
    expect([200, 307].includes(res.status)).toBe(true);
    expect(res.headers.get("location")).toBeNull();
  });
});
