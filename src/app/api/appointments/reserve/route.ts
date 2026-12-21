import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { verifySessionStrict } from "@/lib/session-server";
import { checkRateLimitAsync } from "@/lib/rate-limit";
import { isFeatureEnabled } from "@/lib/admin/settings";
import { handleApiError } from "@/lib/api-error";
import { validateBookingWindow } from "@/lib/booking-time";
import { expireStaleUnpaidAppointments } from "@/lib/appointment-expiry";

export const runtime = "nodejs";

const RESERVE_TIMEOUT_MS = 10 * 60 * 1000;

const Schema = z.object({
  lawyerProfileId: z.string(),
  startAt: z.string().datetime(),
  endAt: z.string().datetime(),
});

export async function POST(req: Request) {
  try {
    // Feature flag — admin can disable appointment booking platform-wide.
    if (!(await isFeatureEnabled("appointments"))) {
      return NextResponse.json(
        { error: "feature_disabled", feature: "appointments" },
        { status: 503 },
      );
    }

    const session = await verifySessionStrict();
    if (!session) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    // Sprint 5: async limiter (shared across instances); in_memory on backend
    // outage — conversion path, no AI burn (same policy as pre-auth OTP).
    const rl = await checkRateLimitAsync(`appointment:reserve:${session.id}`, { perMinute: 10, perHour: 30 }, { onBackendError: "in_memory" });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "rate_limited", retryAfter: rl.retryAfter },
        { status: 429, headers: { "Retry-After": String(rl.retryAfter ?? 60) } },
      );
    }

    const body = await req.json();
    const parsed = Schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_request", details: parsed.error.flatten() }, { status: 400 });
    }

    const { lawyerProfileId, startAt, endAt } = parsed.data;
    const start = new Date(startAt);
    const end = new Date(endAt);

    if (start <= new Date()) {
      return NextResponse.json({ error: "past_slot" }, { status: 400 });
    }

    const lawyer = await prisma.lawyerProfile.findUnique({
      where: { id: lawyerProfileId },
      select: { verified: true },
    });
    if (!lawyer) {
      return NextResponse.json({ error: "lawyer_not_found" }, { status: 404 });
    }
    if (!lawyer.verified) {
      return NextResponse.json({ error: "lawyer_not_verified" }, { status: 403 });
    }

    // Same interval rules as POST /api/appointments — a reserve check must
    // not bless a time the booking itself would reject (end <= start, wrong
    // duration, off-grid, outside the lawyer's hours, or a blocked date).
    const [availability, blockedDates] = await Promise.all([
      prisma.lawyerAvailability.findMany({
        where: { lawyerProfileId, isActive: true },
        select: { dayOfWeek: true, startMinutes: true, endMinutes: true, timezone: true, isActive: true },
      }),
      prisma.lawyerBlockedDate.findMany({
        where: { lawyerProfileId },
        select: { date: true },
      }),
    ]);
    const windowCheck = validateBookingWindow({
      start,
      end,
      availability,
      blockedDates: blockedDates.map((b) => b.date),
    });
    if (!windowCheck.ok) {
      return NextResponse.json({ error: windowCheck.error }, { status: 400 });
    }

    // Free the slot if an earlier, never-paid booking is still holding it.
    await expireStaleUnpaidAppointments(lawyerProfileId).catch(() => 0);
    const conflict = await prisma.appointment.findFirst({
      where: {
        lawyerProfileId,
        status: { in: ["PENDING_PAYMENT", "PAID", "CONFIRMED", "IN_PROGRESS"] },
        startAt: { lt: end },
        endAt: { gt: start },
      },
    });

    if (conflict) {
      return NextResponse.json({ error: "slot_taken" }, { status: 409 });
    }

    return NextResponse.json({ ok: true, reservedUntil: new Date(Date.now() + RESERVE_TIMEOUT_MS).toISOString() });
  } catch (e: unknown) {
    return handleApiError("appointment:reserve", e);
  }
}
