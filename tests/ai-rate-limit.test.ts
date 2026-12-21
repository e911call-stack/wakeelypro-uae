// tests/ai-rate-limit.test.ts
// F7 regression tests: the paid-AI endpoints use the ASYNC fail-closed
// limiter, and enforceRateLimit actually returns a 429 response once the
// per-user budget is exhausted (finalize: 5/hour — the most expensive
// per-click endpoint in the app).
import { describe, it, expect } from "vitest";
import { enforceRateLimit, checkRateLimitAsync } from "../src/lib/rate-limit";

function fakeReq(ip: string): Request {
  return new Request("http://localhost:3000/api/test", {
    method: "POST",
    headers: { "x-forwarded-for": ip },
  });
}

describe("F7: enforceRateLimit returns 429 after the per-user budget", () => {
  it("finalize per-minute cap (2/min) denies the 3rd request", async () => {
    const identity = `finalize-min-${Date.now()}`;
    for (let i = 0; i < 2; i++) {
      const d = await enforceRateLimit(fakeReq("10.9.9.9"), {
        bucket: "intake-finalize",
        identity,
        perMinute: 2,
        perHour: 5,
      });
      expect(d).toBeNull();
    }
    const denied = await enforceRateLimit(fakeReq("10.9.9.9"), {
      bucket: "intake-finalize",
      identity,
      perMinute: 2,
      perHour: 5,
    });
    expect(denied).not.toBeNull();
    expect(denied!.status).toBe(429);
  });

  it("finalize hourly cap (5/hour) denies the 6th request", async () => {
    const identity = `finalize-hr-${Date.now()}`;
    for (let i = 0; i < 5; i++) {
      const d = await enforceRateLimit(fakeReq("10.9.9.11"), {
        bucket: "intake-finalize",
        identity,
        perMinute: 100, // isolate the HOUR window for this assertion
        perHour: 5,
      });
      expect(d).toBeNull(); // requests 1..5 pass
    }
    const denied = await enforceRateLimit(fakeReq("10.9.9.11"), {
      bucket: "intake-finalize",
      identity,
      perMinute: 100,
      perHour: 5,
    });
    expect(denied).not.toBeNull();
    expect(denied!.status).toBe(429);
    expect(denied!.headers.get("Retry-After")).toBeTruthy();
    const body = (await denied!.json()) as { error: string };
    expect(body.error).toBe("rate_limited");
  });

  it("analyze budget (10/min) denies the 11th request in the minute", async () => {
    const identity = `analyze-user-${Date.now()}`;
    for (let i = 0; i < 10; i++) {
      const d = await enforceRateLimit(fakeReq("10.9.9.10"), {
        bucket: "analyze",
        identity,
        perMinute: 10,
        perHour: 60,
      });
      expect(d).toBeNull();
    }
    const denied = await enforceRateLimit(fakeReq("10.9.9.10"), {
      bucket: "analyze",
      identity,
      perMinute: 10,
      perHour: 60,
    });
    expect(denied).not.toBeNull();
    expect(denied!.status).toBe(429);
  });

  it("counts the async limiter's decisions (dev/in-memory backend, shared state)", async () => {
    const key = `shared-counter-${Date.now()}`;
    // 3 explicit async checks at limit 3...
    for (let i = 0; i < 3; i++) {
      const r = await checkRateLimitAsync(key, { perMinute: 3, perHour: 100 });
      expect(r.allowed).toBe(true);
    }
    // ...a 4th is denied — this is the same code path the routes use.
    const r4 = await checkRateLimitAsync(key, { perMinute: 3, perHour: 100 });
    expect(r4.allowed).toBe(false);
  });
});
