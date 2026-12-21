import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";

/**
 * Smoke-test the rate-limit module.
 * Verifies the test-login key bypass, basic in-memory counting, and the
 * backend-error policy (fail-closed default vs fail-open opt-in).
 */

// We import the real module. It uses `import "server-only"` which is a no-op
// in Vitest (it just re-exports an empty module).
// Sprint 5: the deprecated sync checkRateLimit was REMOVED — all counting
// tests below go through the async entry point (in dev/no-Upstash it uses
// the same in-memory store, so the assertions are unchanged).
import { checkRateLimitAsync, __resetUpstashConfigForTests } from "../src/lib/rate-limit";

describe("rate-limit", () => {
  it("allows the first request within window", async () => {
    const r = await checkRateLimitAsync("test-key-1", { perMinute: 5, perHour: 20 });
    expect(r.allowed).toBe(true);
    expect(r.remaining.minute).toBe(4);
  });

  it("blocks after exceeding perMinute", async () => {
    const key = `test-key-2-${Date.now()}`;
    for (let i = 0; i < 5; i++) {
      await checkRateLimitAsync(key, { perMinute: 5, perHour: 20 });
    }
    const r = await checkRateLimitAsync(key, { perMinute: 5, perHour: 20 });
    expect(r.allowed).toBe(false);
    expect(r.retryAfter).toBeGreaterThan(0);
  });

  it("bypasses for test-login keys when ENABLE_TEST_LOGIN=true", async () => {
    process.env.ENABLE_TEST_LOGIN = "true";
    try {
      const r = await checkRateLimitAsync("test-login:1.2.3.4", { perMinute: 1, perHour: 1 });
      expect(r.allowed).toBe(true);
      // Should bypass even after many calls.
      for (let i = 0; i < 100; i++) {
        await checkRateLimitAsync("test-login:1.2.3.4", { perMinute: 1, perHour: 1 });
      }
      const r2 = await checkRateLimitAsync("test-login:1.2.3.4", { perMinute: 1, perHour: 1 });
      expect(r2.allowed).toBe(true);
    } finally {
      delete process.env.ENABLE_TEST_LOGIN;
    }
  });

  it("does NOT bypass non-test-login keys when ENABLE_TEST_LOGIN=true", async () => {
    process.env.ENABLE_TEST_LOGIN = "true";
    try {
      // otp_verify keys should still be rate-limited.
      const key = `otp_verify:test-${Date.now()}`;
      for (let i = 0; i < 10; i++) {
        await checkRateLimitAsync(key, { perMinute: 5, perHour: 20 });
      }
      const r = await checkRateLimitAsync(key, { perMinute: 5, perHour: 20 });
      expect(r.allowed).toBe(false);
    } finally {
      delete process.env.ENABLE_TEST_LOGIN;
    }
  });
});

describe("rate-limit backend-error policy", () => {
  const savedEnv = { ...process.env };
  beforeEach(() => {
    // Each test decides its own backend from env; never inherit a cached one.
    __resetUpstashConfigForTests();
  });
  // process.env.NODE_ENV is typed read-only by Next's types; tests mutate it.
  const setNodeEnv = (v: string) => {
    (process.env as unknown as { NODE_ENV: string }).NODE_ENV = v;
  };

  afterEach(() => {
    // Restore NODE_ENV / Upstash vars mutated by these tests.
    setNodeEnv(savedEnv.NODE_ENV ?? "test");
    if (savedEnv.UPSTASH_REDIS_REST_URL === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL = savedEnv.UPSTASH_REDIS_REST_URL;
    if (savedEnv.UPSTASH_REDIS_REST_TOKEN === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
    else process.env.UPSTASH_REDIS_REST_TOKEN = savedEnv.UPSTASH_REDIS_REST_TOKEN;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    __resetUpstashConfigForTests();
  });

  it("fails CLOSED by default in production when no working backend exists", async () => {
    setNodeEnv("production");
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    const r = await checkRateLimitAsync(`t-closed-${Date.now()}`, { perMinute: 2, perHour: 5 });
    expect(r.allowed).toBe(false);
  });

  it("falls back to in-memory when onBackendError='in_memory' (fail-open opt-in)", async () => {
    setNodeEnv("production");
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    const key = `t-open-${Date.now()}`;
    const r1 = await checkRateLimitAsync(key, { perMinute: 2, perHour: 5 }, { onBackendError: "in_memory" });
    expect(r1.allowed).toBe(true);
    const r2 = await checkRateLimitAsync(key, { perMinute: 2, perHour: 5 }, { onBackendError: "in_memory" });
    expect(r2.allowed).toBe(true);
    const r3 = await checkRateLimitAsync(key, { perMinute: 2, perHour: 5 }, { onBackendError: "in_memory" });
    expect(r3.allowed).toBe(false); // in-memory budget actually enforced
  });

  it("falls back to in-memory when Upstash errors and fail-open was requested", async () => {
    setNodeEnv("production");
    process.env.UPSTASH_REDIS_REST_URL = "https://upstash-down.example.com";
    process.env.UPSTASH_REDIS_REST_TOKEN = "tok";
    // Simulate Upstash being down without touching the network: every call fails.
    const fetchSpy = vi.fn().mockRejectedValue(new Error("upstash unreachable"));
    vi.stubGlobal("fetch", fetchSpy);
    const key = `t-upstash-err-${Date.now()}`;
    const closed = await checkRateLimitAsync(key, { perMinute: 2, perHour: 5 });
    expect(closed.allowed).toBe(false); // default stays fail-closed
    const open = await checkRateLimitAsync(`${key}-b`, { perMinute: 2, perHour: 5 }, { onBackendError: "in_memory" });
    expect(open.allowed).toBe(true); // opt-in degrades gracefully
    expect(fetchSpy).toHaveBeenCalled(); // the Upstash path really was exercised
  });

  it("never calls the network when Upstash env is unset, even if a previous test set it", async () => {
    setNodeEnv("production");
    // Simulate CI, where Upstash env is present in the process environment.
    process.env.UPSTASH_REDIS_REST_URL = "https://upstash-down.example.com";
    process.env.UPSTASH_REDIS_REST_TOKEN = "tok";
    const fetchSpy = vi.fn().mockRejectedValue(new Error("must not be called"));
    vi.stubGlobal("fetch", fetchSpy);
    __resetUpstashConfigForTests();
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    const r = await checkRateLimitAsync(`t-nonet-${Date.now()}`, { perMinute: 2, perHour: 5 });
    expect(r.allowed).toBe(false); // fail-closed, no backend
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
