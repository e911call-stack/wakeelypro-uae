/**
 * Lawyer-availability time math — timezone-correct.
 *
 * LawyerAvailability rows store `startMinutes`/`endMinutes` as minutes from
 * midnight *in the row's `timezone`* (default "Asia/Dubai", UTC+3) and a
 * `dayOfWeek` in that timezone. The API server (Vercel) runs in UTC, so
 * building slot instants with server-local `setHours()` shifted every slot
 * by the UTC offset (a 09:00 Dubai slot was emitted as 09:00 UTC = 12:00
 * Dubai). Everything here converts through Intl instead of the server clock.
 *
 * Pure functions (no DB / no server-only) so they are unit-testable and can
 * be reused by both the slot-generation route and the booking validators.
 */

export const SLOT_DURATION_MINUTES = 30;
export const DEFAULT_LAWYER_TIMEZONE = "Asia/Dubai";

const SLOT_MS = SLOT_DURATION_MINUTES * 60 * 1000;

/** "YYYY-MM-DD" calendar date of `date` as seen in `timeZone`. */
export function zonedDateStr(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Day of week (0=Sunday … 6=Saturday) of a "YYYY-MM-DD" calendar date. */
export function weekdayOfDateStr(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Add `days` (may be negative) to a "YYYY-MM-DD" date string. */
export function addDaysToDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

/** UTC offset (ms) of `timeZone` at instant `date`: wallClock − UTC. */
function tzOffsetMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const wallAsUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour") % 24,
    get("minute"),
    get("second"),
  );
  // Truncate to whole seconds — formatToParts drops any milliseconds.
  return wallAsUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/**
 * The UTC instant whose wall-clock reading in `timeZone` is `dateStr` at
 * `minutes` minutes after midnight (e.g. ("2026-09-01", 540, "Asia/Dubai")
 * → 2026-09-01T06:00:00.000Z). `minutes` may be 1440 (midnight at day end).
 * Iterating twice handles DST boundaries where the offset at the first
 * guess differs from the offset at the true instant.
 */
export function zonedTimeToUtc(dateStr: string, minutes: number, timeZone: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  const wallAsUtc = Date.UTC(y, m - 1, d, 0, minutes, 0, 0);
  let utc = wallAsUtc - tzOffsetMs(new Date(wallAsUtc), timeZone);
  utc = wallAsUtc - tzOffsetMs(new Date(utc), timeZone);
  return new Date(utc);
}

/**
 * True once the appointment's start time has been reached. Complete and
 * no-show actions are gated on this — a future appointment has not
 * happened yet, so it cannot be completed or marked no-show early.
 */
export function hasAppointmentStarted(startAt: Date, now: Date = new Date()): boolean {
  return startAt.getTime() <= now.getTime();
}

export interface AvailabilityWindow {
  dayOfWeek: number;
  startMinutes: number;
  endMinutes: number;
  timezone?: string | null;
  isActive?: boolean;
}

export type BookingWindowError =
  | "invalid_time_range"
  | "invalid_duration"
  | "outside_availability"
  | "slot_misaligned"
  | "blocked_date";

/**
 * Validate a requested booking interval against a lawyer's availability.
 *
 * Rules (slots are sold as fixed 30-minute consultations):
 *   - end must be strictly after start;
 *   - duration must be exactly one slot (30 minutes);
 *   - [start, end) must fall entirely inside ONE availability window on the
 *     matching weekday, computed in that window's timezone;
 *   - start must align to the 30-minute slot grid from the window start;
 *   - the local date must not be a blocked date.
 */
export function validateBookingWindow(input: {
  start: Date;
  end: Date;
  availability: AvailabilityWindow[];
  blockedDates?: Date[];
}): { ok: true } | { ok: false; error: BookingWindowError } {
  const { start, end, availability } = input;
  const blockedDates = input.blockedDates ?? [];

  if (!(end.getTime() > start.getTime())) {
    return { ok: false, error: "invalid_time_range" };
  }
  if (end.getTime() - start.getTime() !== SLOT_MS) {
    return { ok: false, error: "invalid_duration" };
  }

  let insideWindow = false;
  let alignedInsideWindow = false;

  for (const avail of availability) {
    if (avail.isActive === false) continue;
    const tz = avail.timezone || DEFAULT_LAWYER_TIMEZONE;
    const dateStr = zonedDateStr(start, tz);

    // Blocked dates are stored as date-times; the lawyer blocks a calendar
    // day, so compare in the lawyer's timezone.
    if (blockedDates.some((b) => zonedDateStr(b, tz) === dateStr)) {
      return { ok: false, error: "blocked_date" };
    }

    if (weekdayOfDateStr(dateStr) !== avail.dayOfWeek) continue;

    const windowStart = zonedTimeToUtc(dateStr, avail.startMinutes, tz);
    const windowEnd = zonedTimeToUtc(dateStr, avail.endMinutes, tz);
    if (start.getTime() < windowStart.getTime() || end.getTime() > windowEnd.getTime()) {
      continue;
    }
    insideWindow = true;
    if ((start.getTime() - windowStart.getTime()) % SLOT_MS === 0) {
      alignedInsideWindow = true;
    }
  }

  if (!insideWindow) return { ok: false, error: "outside_availability" };
  if (!alignedInsideWindow) return { ok: false, error: "slot_misaligned" };
  return { ok: true };
}
