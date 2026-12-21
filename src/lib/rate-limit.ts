import "server-only";
import { NextResponse } from "next/server";

type Window = { perMinute: number; perHour: number };

/** What to do when the rate-limit BACKEND itself is unavailable.
 *  - "fail_closed" (default, matches the repo-wide security posture):
 *    deny the request. Used by paid-AI (analyze/voice/intake/questions),
 *    auth-credential (2FA) and admin endpoints.
 *  - "in_memory": fall back to per-instance in-memory counting and ALLOW
 *    under-budget requests. Used by conversion/UX paths (login OTP,
 *    booking/consultation creation, reviews, votes, contracts) where a
 *    broken limiter backend must not take the funnel down — the same
 *    policy as the 2026-11-08 auth-outage fix (a35b92f).
 */
type BackendErrorPolicy = "fail_closed" | "in_memory";

type State = {
  minute: { count: number; resetAt: number };
  hour: { count: number; resetAt: number };
};

// In-memory store. Works per serverless instance. For multi-instance accuracy,
// set UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN in production — when
// both are present, every check runs as ONE Upstash EVAL command (see
// upstashEvalTwoWindows below). In production WITHOUT Upstash configured,
// checkRateLimitAsync FAILS CLOSED (returns allowed: false).
const store = new Map<string, State>();

const GC_INTERVAL = 60_000;
let lastGc = Date.now();
function gc() {
  const now = Date.now();
  if (now - lastGc < GC_INTERVAL) return;
  lastGc = now;
  for (const [k, s] of store.entries()) {
    if (s.minute.resetAt < now && s.hour.resetAt < now) store.delete(k);
  }
}

export type RateLimitResult = {
  allowed: boolean;
  remaining: { minute: number; hour: number };
  retryAfter: number | null;
};

// ── Optional Upstash adapter ─────────────────────────────────────────────
// When configured, rate-limit counters live in Upstash Redis so they're shared
// across all serverless instances. This is a sliding-window approximation.
let upstashClient: { url: string; token: string } | null | undefined;
function getUpstash(): { url: string; token: string } | null {
  if (upstashClient !== undefined) return upstashClient;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  upstashClient = url && token ? { url, token } : null;
  return upstashClient;
}

/** Test-only: forget the cached Upstash config so the next call re-reads env.
 *  Without this, whichever env the first call saw decides every later call in
 *  the same process (order-dependent tests; network calls in CI). */
export function __resetUpstashConfigForTests(): void {
  upstashClient = undefined;
}

/** F2: single source of truth for which limiter backend is live.
 *  - "upstash"    — Redis-backed, shared across all serverless instances (the
 *                   only production-valid state).
 *  - "MISSING"    — production without Upstash: every enforceRateLimit call
 *                   FAILS CLOSED (429). This is a full-outage mode for
 *                   rate-limited endpoints; /api/health reports it and
 *                   /admin/system surfaces it so it can never go unnoticed.
 *  - "in_memory"  — dev only: per-instance counting, acceptable locally.
 */
export type RateLimiterBackend = "upstash" | "in_memory" | "MISSING";

export function getRateLimiterBackend(): RateLimiterBackend {
  if (getUpstash()) return "upstash";
  if (process.env.NODE_ENV === "production") return "MISSING";
  return "in_memory";
}

// Sprint 5 (quota resilience): ONE EVAL handles BOTH windows in ONE Redis
// command. The previous implementation sent two pipelines of INCR+EXPIRE
// (4 billed commands per check) — and rate-limit command volume was the
// root cause of the 2026-11-08 free-tier quota outage that took login
// down. EVAL is billed as a single command, so this is a 4x reduction in
// daily quota burn for every rate-limited endpoint.
// EXPIRE is now set only on the first INCR of a window bucket (the old code
// re-set it on every call); bucket keys rotate every minute/hour anyway, so
// window semantics are unchanged.
const TWO_WINDOW_LUA = `
local m = redis.call('INCR', KEYS[1])
if m == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
local h = redis.call('INCR', KEYS[2])
if h == 1 then redis.call('EXPIRE', KEYS[2], ARGV[2]) end
return {m, redis.call('TTL', KEYS[1]), h, redis.call('TTL', KEYS[2])}
`.trim();

async function upstashEvalTwoWindows(
  minuteKey: string,
  hourKey: string,
): Promise<{ minute: number; minuteTtl: number; hour: number; hourTtl: number }> {
  const u = getUpstash()!;
  const r = await fetch(u.url, {
    method: "POST",
    headers: { authorization: `Bearer ${u.token}` },
    // Single-command EVAL: numkeys=2, the two keys, then the two TTL args.
    body: JSON.stringify(["EVAL", TWO_WINDOW_LUA, "2", minuteKey, hourKey, "120", "7200"]),
  });
  if (!r.ok) throw new Error(`upstash_eval_${r.status}`);
  const json = (await r.json()) as { result?: unknown[]; error?: string };
  if (json.error) throw new Error(`upstash_eval_error: ${json.error}`);
  const res = Array.isArray(json.result) ? json.result : [];
  return {
    minute: Number(res[0] ?? 0),
    minuteTtl: Number(res[1] ?? 60),
    hour: Number(res[2] ?? 0),
    hourTtl: Number(res[3] ?? 3600),
  };
}

async function upstashCheck(
  key: string,
  window: Window,
  onBackendError: BackendErrorPolicy = "fail_closed",
): Promise<RateLimitResult> {
  const minuteKey = `${key}:m:${Math.floor(Date.now() / 60_000)}`;
  const hourKey = `${key}:h:${Math.floor(Date.now() / 3_600_000)}`;
  try {
    const w = await upstashEvalTwoWindows(minuteKey, hourKey);
    if (w.minute > window.perMinute) {
      return {
        allowed: false,
        remaining: { minute: 0, hour: Math.max(0, window.perHour - w.hour) },
        retryAfter: 60,
      };
    }
    if (w.hour > window.perHour) {
      return { allowed: false, remaining: { minute: 0, hour: 0 }, retryAfter: w.hourTtl };
    }
    return {
      allowed: true,
      remaining: { minute: window.perMinute - w.minute, hour: window.perHour - w.hour },
      retryAfter: null,
    };
  } catch (e) {
    // Upstash failed. The default is fail CLOSED — better to deny a real
    // user than let an attacker bypass rate limits via a transient outage.
    // Callers that opted into onBackendError:"in_memory" (convenience
    // features) degrade to per-instance counting instead.
    if (onBackendError === "in_memory") {
      console.warn("[rate-limit] upstash failed — falling back to in-memory (fail-open requested):", e instanceof Error ? e.message : String(e));
      return inMemoryCheck(key, window);
    }
    if (process.env.NODE_ENV === "production") {
      console.error("[rate-limit] upstash failed in production — failing closed:", e instanceof Error ? e.message : String(e));
      return { allowed: false, remaining: { minute: 0, hour: 0 }, retryAfter: 60 };
    }
    console.warn("[rate-limit] upstash failed in dev — using in-memory:", e instanceof Error ? e.message : String(e));
    return inMemoryCheck(key, window);
  }
}

function inMemoryCheck(key: string, window: Window): RateLimitResult {
  gc();
  const now = Date.now();
  const minuteWindowMs = 60_000;
  const hourWindowMs = 60 * 60_000;

  let s = store.get(key);
  if (!s) {
    s = {
      minute: { count: 0, resetAt: now + minuteWindowMs },
      hour: { count: 0, resetAt: now + hourWindowMs },
    };
  }
  if (s.minute.resetAt < now) {
    s.minute = { count: 0, resetAt: now + minuteWindowMs };
  }
  if (s.hour.resetAt < now) {
    s.hour = { count: 0, resetAt: now + hourWindowMs };
  }

  s.minute.count += 1;
  s.hour.count += 1;
  store.set(key, s);

  if (s.minute.count > window.perMinute) {
    return {
      allowed: false,
      remaining: { minute: 0, hour: Math.max(0, window.perHour - s.hour.count) },
      retryAfter: Math.ceil((s.minute.resetAt - now) / 1000),
    };
  }
  if (s.hour.count > window.perHour) {
    return {
      allowed: false,
      remaining: { minute: 0, hour: 0 },
      retryAfter: Math.ceil((s.hour.resetAt - now) / 1000),
    };
  }
  return {
    allowed: true,
    remaining: {
      minute: window.perMinute - s.minute.count,
      hour: window.perHour - s.hour.count,
    },
    retryAfter: null,
  };
}

/**
 * Sprint 5: the deprecated sync `checkRateLimit` has been REMOVED. It never
 * consulted Upstash in production (per-instance counting only — silently
 * bypassable across serverless instances), and every caller has been
 * migrated to `checkRateLimitAsync`. A build error now greets anyone who
 * tries to reintroduce a sync limiter.
 */
/**
 * The only rate-limit entry point. Prefers Upstash Redis when configured
 * (works across serverless instances). Falls back to the in-memory store in
 * dev only, or when a caller explicitly opted into `onBackendError:"in_memory"`.
 * In production WITHOUT Upstash configured, fails closed (allowed: false).
 */
export async function checkRateLimitAsync(
  key: string,
  window: Window,
  opts?: { onBackendError?: BackendErrorPolicy },
): Promise<RateLimitResult> {
  const onBackendError = opts?.onBackendError ?? "fail_closed";
  if (process.env.ENABLE_TEST_LOGIN === "true" && key.startsWith("test-login:")) {
    return { allowed: true, remaining: { minute: 999, hour: 999 }, retryAfter: null };
  }
  if (process.env.DISABLE_RATE_LIMITS === "true" && process.env.NODE_ENV !== "production") {
    return { allowed: true, remaining: { minute: 999, hour: 999 }, retryAfter: null };
  }
  if (process.env.DISABLE_RATE_LIMITS === "true" && process.env.NODE_ENV === "production") {
    console.error("[rate-limit] DISABLE_RATE_LIMITS=true in production — refusing to bypass. unset the env var.");
    return { allowed: false, remaining: { minute: 0, hour: 0 }, retryAfter: 60 };
  }
  if (getUpstash()) {
    return upstashCheck(key, window, onBackendError);
  }
  // No Upstash configured.
  if (onBackendError === "in_memory") {
    // Caller accepted per-instance counting as a degraded mode.
    return inMemoryCheck(key, window);
  }
  if (process.env.NODE_ENV === "production") {
    console.error("[rate-limit] checkRateLimitAsync called in production without Upstash — failing closed. Set UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN.");
    return { allowed: false, remaining: { minute: 0, hour: 0 }, retryAfter: 60 };
  }
  return inMemoryCheck(key, window);
}

// ── One-call guard for route handlers ───────────────────────────────────
//
// Extracts the caller IP (Vercel sets x-forwarded-for) or uses an explicit
// identity (session id when the route has already verified one), runs the
// async check, and returns a ready-to-return 429 NextResponse when the
// caller is over budget — or null when the request may proceed.
//
// Usage in a route handler:
//   const denied = await enforceRateLimit(req, { bucket: "documents", identity: session.id, perMinute: 10, perHour: 60 });
//   if (denied) return denied;

export function clientIpFrom(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "unknown-ip";
}

export async function enforceRateLimit(
  req: Request,
  opts: {
    bucket: string;
    identity?: string;
    perMinute: number;
    perHour: number;
    /** Convenience features only: when the limiter backend is down,
     *  degrade to per-instance in-memory counting instead of denying
     *  everyone. NEVER enable for security-critical endpoints. */
    failOpen?: boolean;
  },
): Promise<NextResponse | null> {
  const id = opts.identity ?? clientIpFrom(req);
  const rl = await checkRateLimitAsync(
    `${opts.bucket}:${id}`,
    { perMinute: opts.perMinute, perHour: opts.perHour },
    { onBackendError: opts.failOpen ? "in_memory" : "fail_closed" },
  );
  if (rl.allowed) return null;
  return NextResponse.json(
    { error: "rate_limited", retryAfter: rl.retryAfter },
    { status: 429, headers: { "Retry-After": String(rl.retryAfter ?? 60) } },
  );
}
