import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import {
  recordQuotaExhaustion,
  count,
  getQuotaSnapshot,
  __resetQuotaMonitorForTests,
} from "../src/lib/quota-monitor";

/**
 * Quota-exhaustion visibility (P1, 2026-10): every Gemini 429 / all-models-
 * exhausted event must be recorded and surfaced via the snapshot that
 * /api/voice/status exposes.
 */
describe("quota monitor", () => {
  beforeEach(() => {
    __resetQuotaMonitorForTests();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("starts empty", () => {
    expect(count()).toBe(0);
    expect(getQuotaSnapshot()).toEqual({
      exhaustedLastHour: 0,
      lastEvent: null,
      lastEventAt: null,
    });
  });

  it("records events and reports the last one", () => {
    recordQuotaExhaustion("voice:stt(gemini) model=gemini-2.5-flash upstream 429");
    recordQuotaExhaustion("voice:tts(gemini) upstream 429");
    expect(count()).toBe(2);
    const snap = getQuotaSnapshot();
    expect(snap.exhaustedLastHour).toBe(2);
    expect(snap.lastEvent).toBe("voice:tts(gemini) upstream 429");
    expect(snap.lastEventAt).not.toBeNull();
    expect(new Date(snap.lastEventAt!).getTime()).toBeGreaterThan(0);
  });

  it("caps the ring buffer (no unbounded growth)", () => {
    for (let i = 0; i < 300; i++) recordQuotaExhaustion(`event-${i}`);
    expect(count()).toBe(100); // RING_SIZE
    // last event is the most recent
    expect(getQuotaSnapshot().lastEvent).toBe("event-299");
  });

  it("events older than the 1-hour window expire from the count", () => {
    recordQuotaExhaustion("old-event");
    expect(count()).toBe(1);
    // Simulate the event aging out of the window by advancing Date.now.
    const realNow = Date.now;
    const anHourLater = realNow() + 61 * 60 * 1000;
    vi.spyOn(Date, "now").mockImplementation(() => anHourLater);
    expect(count()).toBe(0);
    expect(getQuotaSnapshot().exhaustedLastHour).toBe(0);
    expect(getQuotaSnapshot().lastEvent).toBeNull();
    vi.spyOn(Date, "now").mockImplementation(realNow);
  });
});
