// In-memory quota-exhaustion tracker (per server instance).
//
// PURPOSE (P1, 2026-10): Gemini quota exhaustion was invisible — the voice
// stack fell through to other models / failed silently, and the only trace
// was a console line. This module turns each 429/quota event into:
//   1. a searchable console line tagged [quota] (Vercel log drains),
//   2. an optional Sentry capture (when SENTRY_DSN is configured),
//   3. a rolling snapshot exposed via GET /api/voice/status (field "quota").
//
// SCOPE + LIMITATION (documented, deliberate): state is per serverless
// instance, kept in a small ring buffer. It does NOT aggregate across
// instances — it answers "is quota exhaustion happening right now on the
// instances serving traffic", which is exactly the early-warning signal
// that was missing. Cross-instance aggregation would need a datastore;
// revisit if voice traffic grows.

import "server-only";

export interface QuotaEvent {
  /** e.g. "voice:stt(gemini) model=gemini-2.5-flash" — subsystem + detail */
  source: string;
  at: number; // epoch ms
}

const RING_SIZE = 100;
const WINDOW_MS = 60 * 60 * 1000; // 1 hour

const ring: QuotaEvent[] = [];

function prune(): void {
  const cutoff = Date.now() - WINDOW_MS;
  while (ring.length > 0 && ring[0].at < cutoff) ring.shift();
  if (ring.length > RING_SIZE) ring.splice(0, ring.length - RING_SIZE);
}

/**
 * Record a quota/rate-limit exhaustion event. Never throws — monitoring
 * must not be able to break the request that triggered it.
 */
export function recordQuotaExhaustion(source: string): void {
  const event: QuotaEvent = { source, at: Date.now() };
  try {
    ring.push(event);
    prune();
  } catch {
    // ring bookkeeping must never break the caller
  }
  // console.error so the line is flagged as an error severity in log drains.
  console.error(`[quota] exhaustion: ${source} (total in window: ${count()})`);
  // Optional Sentry capture — mirrors the pattern in lib/api-error.ts.
  void import("@sentry/nextjs")
    .then((Sentry) => {
      Sentry.captureMessage(`[quota] ${source}`, "warning");
    })
    .catch(() => undefined);
}

/** Events currently inside the 1-hour window. */
export function count(): number {
  prune();
  return ring.length;
}

/** Shape returned by /api/voice/status under the "quota" key. */
export function getQuotaSnapshot(): {
  exhaustedLastHour: number;
  lastEvent: string | null;
  lastEventAt: string | null;
} {
  prune();
  const last = ring.length > 0 ? ring[ring.length - 1] : null;
  return {
    exhaustedLastHour: ring.length,
    lastEvent: last?.source ?? null,
    lastEventAt: last ? new Date(last.at).toISOString() : null,
  };
}

/** Test helper — reset all state between suites. */
export function __resetQuotaMonitorForTests(): void {
  ring.length = 0;
}
