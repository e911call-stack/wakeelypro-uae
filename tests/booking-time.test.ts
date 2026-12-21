import { describe, it, expect } from "vitest";
import {
  zonedTimeToUtc,
  zonedDateStr,
  weekdayOfDateStr,
  addDaysToDateStr,
  validateBookingWindow,
  hasAppointmentStarted,
} from "@/lib/booking-time";
import { isAllowedStepTransition } from "@/lib/matter-steps";

/**
 * Regression tests for the confirmed booking bugs:
 *  - slots were built with the server (UTC) clock, shifting Dubai hours by 4h;
 *  - bookings accepted any end/start pair, any duration, outside lawyer hours;
 *  - complete/no-show were allowed before the appointment start;
 *  - matter steps could jump to any status.
 */

const DUBAI = "Asia/Dubai"; // UTC+4 year-round

describe("zonedTimeToUtc — lawyer-local wall clock → UTC instant", () => {
  it("09:00 in Dubai is 05:00 UTC (not 09:00 UTC)", () => {
    const d = zonedTimeToUtc("2026-09-01", 9 * 60, DUBAI);
    expect(d.toISOString()).toBe("2026-09-01T05:00:00.000Z");
  });

  it("midnight at day end (1440 minutes) rolls to next day 00:00 local", () => {
    const d = zonedTimeToUtc("2026-09-01", 1440, DUBAI);
    expect(d.toISOString()).toBe("2026-09-01T20:00:00.000Z");
  });

  it("round-trips: zonedDateStr of the result is the input date", () => {
    const d = zonedTimeToUtc("2026-09-01", 540, DUBAI);
    expect(zonedDateStr(d, DUBAI)).toBe("2026-09-01");
  });

  it("zonedDateStr uses the lawyer's calendar day, not the UTC day", () => {
    // 21:30 UTC on Sep 1 is already 01:30 on Sep 2 in Dubai (UTC+4).
    expect(zonedDateStr(new Date("2026-09-01T21:30:00.000Z"), DUBAI)).toBe("2026-09-02");
    expect(zonedDateStr(new Date("2026-09-01T19:30:00.000Z"), DUBAI)).toBe("2026-09-01");
  });

  it("weekdayOfDateStr is timezone-free", () => {
    // 2026-09-01 is a Tuesday.
    expect(weekdayOfDateStr("2026-09-01")).toBe(2);
    expect(addDaysToDateStr("2026-09-01", -1)).toBe("2026-08-31");
    expect(addDaysToDateStr("2026-12-31", 1)).toBe("2027-01-01");
  });
});

// A Monday window 09:00–11:00 Dubai. 2026-09-07 is a Monday.
const MONDAY = "2026-09-07";
const mondayWindow = {
  dayOfWeek: weekdayOfDateStr(MONDAY),
  startMinutes: 9 * 60,
  endMinutes: 11 * 60,
  timezone: DUBAI,
  isActive: true,
};
const at = (dateStr: string, minutes: number) => zonedTimeToUtc(dateStr, minutes, DUBAI);

describe("validateBookingWindow", () => {
  it("accepts a 30-minute slot inside the lawyer's hours", () => {
    const r = validateBookingWindow({
      start: at(MONDAY, 9 * 60),
      end: at(MONDAY, 9 * 60 + 30),
      availability: [mondayWindow],
    });
    expect(r.ok).toBe(true);
  });

  it("rejects end <= start", () => {
    const r = validateBookingWindow({
      start: at(MONDAY, 9 * 60 + 30),
      end: at(MONDAY, 9 * 60),
      availability: [mondayWindow],
    });
    expect(r).toEqual({ ok: false, error: "invalid_time_range" });
  });

  it("rejects a duration other than one 30-minute slot", () => {
    const oneHour = validateBookingWindow({
      start: at(MONDAY, 9 * 60),
      end: at(MONDAY, 10 * 60),
      availability: [mondayWindow],
    });
    expect(oneHour).toEqual({ ok: false, error: "invalid_duration" });

    const fiveMin = validateBookingWindow({
      start: at(MONDAY, 9 * 60),
      end: at(MONDAY, 9 * 60 + 5),
      availability: [mondayWindow],
    });
    expect(fiveMin).toEqual({ ok: false, error: "invalid_duration" });
  });

  it("rejects times outside the lawyer's hours (incl. the old UTC-shifted 12:00)", () => {
    // 12:00 Dubai is outside a 09:00–11:00 window — this is exactly the slot
    // the old server-clock bug used to offer for a 09:00 lawyer.
    const r = validateBookingWindow({
      start: at(MONDAY, 12 * 60),
      end: at(MONDAY, 12 * 60 + 30),
      availability: [mondayWindow],
    });
    expect(r).toEqual({ ok: false, error: "outside_availability" });
  });

  it("rejects the right time on the wrong weekday", () => {
    const tuesday = addDaysToDateStr(MONDAY, 1);
    const r = validateBookingWindow({
      start: at(tuesday, 9 * 60),
      end: at(tuesday, 9 * 60 + 30),
      availability: [mondayWindow],
    });
    expect(r).toEqual({ ok: false, error: "outside_availability" });
  });

  it("rejects a start off the 30-minute slot grid", () => {
    const r = validateBookingWindow({
      start: at(MONDAY, 9 * 60 + 7),
      end: at(MONDAY, 9 * 60 + 37),
      availability: [mondayWindow],
    });
    expect(r).toEqual({ ok: false, error: "slot_misaligned" });
  });

  it("rejects bookings on blocked dates (compared in lawyer-local time)", () => {
    const r = validateBookingWindow({
      start: at(MONDAY, 9 * 60),
      end: at(MONDAY, 9 * 60 + 30),
      availability: [mondayWindow],
      // Stored as midnight UTC on the Monday — still Monday in Dubai.
      blockedDates: [new Date(`${MONDAY}T00:00:00.000Z`)],
    });
    expect(r).toEqual({ ok: false, error: "blocked_date" });
  });

  it("rejects everything when the lawyer has no availability", () => {
    const r = validateBookingWindow({
      start: at(MONDAY, 9 * 60),
      end: at(MONDAY, 9 * 60 + 30),
      availability: [],
    });
    expect(r).toEqual({ ok: false, error: "outside_availability" });
  });
});

describe("hasAppointmentStarted — complete/no-show gate", () => {
  const now = new Date("2026-09-01T12:00:00.000Z");
  it("future appointment has not started", () => {
    expect(hasAppointmentStarted(new Date("2026-09-02T09:00:00.000Z"), now)).toBe(false);
  });
  it("started appointment has started (incl. exactly at start)", () => {
    expect(hasAppointmentStarted(new Date("2026-09-01T11:30:00.000Z"), now)).toBe(true);
    expect(hasAppointmentStarted(new Date("2026-09-01T12:00:00.000Z"), now)).toBe(true);
  });
});

describe("matter step transitions", () => {
  it("allows normal forward progress", () => {
    expect(isAllowedStepTransition("pending", "in_progress")).toBe(true);
    expect(isAllowedStepTransition("in_progress", "completed")).toBe(true);
    expect(isAllowedStepTransition("in_progress", "blocked")).toBe(true);
    expect(isAllowedStepTransition("blocked", "in_progress")).toBe(true);
  });

  it("rejects jumping straight to completed from pending/blocked", () => {
    expect(isAllowedStepTransition("pending", "completed")).toBe(false);
    expect(isAllowedStepTransition("blocked", "completed")).toBe(false);
  });

  it("rejects erasing a finished step into another terminal state", () => {
    expect(isAllowedStepTransition("completed", "skipped")).toBe(false);
    expect(isAllowedStepTransition("completed", "failed")).toBe(false);
    expect(isAllowedStepTransition("completed", "blocked")).toBe(false);
    expect(isAllowedStepTransition("skipped", "completed")).toBe(false);
    expect(isAllowedStepTransition("failed", "completed")).toBe(false);
  });

  it("still allows reopening / retrying finished steps back to work", () => {
    expect(isAllowedStepTransition("completed", "in_progress")).toBe(true);
    expect(isAllowedStepTransition("failed", "pending")).toBe(true);
    expect(isAllowedStepTransition("skipped", "in_progress")).toBe(true);
  });

  it("allows same-status (notes-only) updates", () => {
    expect(isAllowedStepTransition("in_progress", "in_progress")).toBe(true);
    expect(isAllowedStepTransition("completed", "completed")).toBe(true);
  });
});
