import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";
import {
  SLOT_DURATION_MINUTES,
  DEFAULT_LAWYER_TIMEZONE,
  zonedDateStr,
  weekdayOfDateStr,
  addDaysToDateStr,
  zonedTimeToUtc,
} from "@/lib/booking-time";

export const runtime = "nodejs";

// Hard cap on the generation range so a bogus `to` far in the future can't
// turn this into a very long loop. The booking wizard asks for 14 days.
const MAX_RANGE_DAYS = 92;

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { searchParams } = req.nextUrl;
    const from = searchParams.get("from");
    const to = searchParams.get("to");

    const lawyer = await prisma.lawyerProfile.findUnique({ where: { id } });
    // Unverified lawyers are not offered to clients, so they have no public availability.
    if (!lawyer || !lawyer.verified) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    const now = new Date();
    const parsedFrom = from ? new Date(from) : now;
    const fromDate = Number.isNaN(parsedFrom.getTime()) ? now : parsedFrom;

    let toDate: Date;
    if (to) {
      const parsedTo = new Date(to);
      toDate = Number.isNaN(parsedTo.getTime()) ? new Date(fromDate) : parsedTo;
    } else {
      toDate = new Date(fromDate);
    }
    // Default window is 14 days out when `to` is absent; when present, `to`
    // is honoured as the end bound (the old code silently added another 14
    // days on top of a caller-supplied `to`).
    if (!to && toDate.getTime() === fromDate.getTime()) {
      toDate.setDate(toDate.getDate() + 14);
    }
    // Cap absurd ranges instead of looping over years of slots.
    const maxTo = fromDate.getTime() + MAX_RANGE_DAYS * 24 * 60 * 60 * 1000;
    if (toDate.getTime() > maxTo) toDate = new Date(maxTo);

    // Never offer slots in the past, whatever `from` the client sent.
    const effectiveFrom = fromDate < now ? now : fromDate;
    if (toDate <= effectiveFrom) {
      return NextResponse.json({ lawyerId: id, durationMinutes: SLOT_DURATION_MINUTES, slots: [] });
    }

    const blockedDates = await prisma.lawyerBlockedDate.findMany({
      where: { lawyerProfileId: id },
    });

    const allAvailability = await prisma.lawyerAvailability.findMany({
      where: { lawyerProfileId: id, isActive: true },
    });
    if (allAvailability.length === 0) {
      return NextResponse.json({ lawyerId: id, durationMinutes: SLOT_DURATION_MINUTES, slots: [] });
    }

    // Widen the conflict query by a day either side: the range is expressed
    // in lawyer-local dates below, whose UTC instants can sit just outside
    // [from, to). Overlap filtering is instant-based, so extra rows are safe.
    const queryFrom = new Date(effectiveFrom.getTime() - 24 * 60 * 60 * 1000);
    const queryTo = new Date(toDate.getTime() + 24 * 60 * 60 * 1000);
    const existingAppointments = await prisma.appointment.findMany({
      where: {
        lawyerProfileId: id,
        status: { in: ["PENDING_PAYMENT", "PAID", "CONFIRMED", "IN_PROGRESS"] },
        startAt: { gte: queryFrom, lt: queryTo },
      },
      select: { startAt: true, endAt: true },
    });

    const bookedSlots: { start: number; end: number }[] = existingAppointments.map((a) => ({
      start: a.startAt.getTime(),
      end: a.endAt.getTime(),
    }));

    // Group availability by timezone — every window's minutes/weekday are
    // wall-clock values *in that zone*, not in the server's (UTC) zone.
    const byTimezone = new Map<string, typeof allAvailability>();
    for (const avail of allAvailability) {
      const tz = avail.timezone || DEFAULT_LAWYER_TIMEZONE;
      const list = byTimezone.get(tz) ?? [];
      list.push(avail);
      byTimezone.set(tz, list);
    }

    const slots: { start: string; end: string }[] = [];
    const seenStarts = new Set<number>();
    const slotMs = SLOT_DURATION_MINUTES * 60 * 1000;

    for (const [tz, avails] of byTimezone) {
      // Blocked days are compared as lawyer-local calendar dates.
      const blockedSet = new Set(blockedDates.map((b) => zonedDateStr(b.date, tz)));

      // Start one local day early so a window that began (locally) before
      // `effectiveFrom` in UTC terms still gets its later slots considered;
      // the per-slot `>= effectiveFrom` filter below keeps output exact.
      let dateStr = addDaysToDateStr(zonedDateStr(effectiveFrom, tz), -1);
      const lastDateStr = addDaysToDateStr(zonedDateStr(toDate, tz), 1);

      while (dateStr <= lastDateStr) {
        if (!blockedSet.has(dateStr)) {
          const dayOfWeek = weekdayOfDateStr(dateStr);
          for (const avail of avails) {
            if (avail.dayOfWeek !== dayOfWeek) continue;

            const windowStart = zonedTimeToUtc(dateStr, avail.startMinutes, tz).getTime();
            const windowEnd = zonedTimeToUtc(dateStr, avail.endMinutes, tz).getTime();

            for (let slotStart = windowStart; slotStart + slotMs <= windowEnd; slotStart += slotMs) {
              const slotEnd = slotStart + slotMs;
              if (slotStart < effectiveFrom.getTime()) continue;
              if (slotStart >= toDate.getTime()) continue;
              if (slotEnd <= now.getTime()) continue;
              if (seenStarts.has(slotStart)) continue;

              const conflict = bookedSlots.some(
                (b) => slotStart < b.end && slotEnd > b.start,
              );
              if (conflict) continue;

              seenStarts.add(slotStart);
              slots.push({
                start: new Date(slotStart).toISOString(),
                end: new Date(slotEnd).toISOString(),
              });
            }
          }
        }
        dateStr = addDaysToDateStr(dateStr, 1);
      }
    }

    slots.sort((a, b) => a.start.localeCompare(b.start));

    return NextResponse.json({
      lawyerId: id,
      durationMinutes: SLOT_DURATION_MINUTES,
      slots,
    });
  } catch (e: unknown) {
    return handleApiError("lawyer:availability", e);
  }
}
