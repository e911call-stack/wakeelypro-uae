import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { verifySessionStrict } from "@/lib/session-server";
import { checkRateLimitAsync } from "@/lib/rate-limit";
import { isFeatureEnabled } from "@/lib/admin/settings";
import { handleApiError } from "@/lib/api-error";
import { CONSULTATION_PRICE, MERCHANT_NAME } from "@/lib/payments/shared";
import { createGatewayCheckout, generatePaymentRef, paymentCallbackUrl, paymentReturnUrl } from "@/lib/payments/server";
import { toFils } from "@/lib/money";
import { validateBookingWindow } from "@/lib/booking-time";
import { expireStaleUnpaidAppointments } from "@/lib/appointment-expiry";

export const runtime = "nodejs";

class SlotTakenError extends Error {
  constructor() {
    super("slot_taken");
    this.name = "SlotTakenError";
  }
}

const Schema = z.object({
  lawyerProfileId: z.string(),
  startAt: z.string().datetime(),
  endAt: z.string().datetime(),
  matterType: z.string().optional(),
  city: z.string().optional(),
  urgency: z.string().optional(),
  budget: z.number().optional(),
  description: z.string().optional(),
  analysisId: z.string().optional(),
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

    // Sprint 5: async limiter (shared across instances via Upstash). Backend-down
    // policy: in_memory — conversion path (paid booking), no AI burn per request;
    // same rationale as the pre-auth OTP endpoints. Check = 1 Upstash command.
    const rl = await checkRateLimitAsync(`appointment:create:${session.id}`, { perMinute: 3, perHour: 10 }, { onBackendError: "in_memory" });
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

    const { lawyerProfileId, startAt, endAt, matterType, city, urgency, budget, description, analysisId } = parsed.data;
    const start = new Date(startAt);
    const end = new Date(endAt);

    if (start <= new Date()) {
      return NextResponse.json({ error: "past_slot" }, { status: 400 });
    }

    const lawyer = await prisma.lawyerProfile.findUnique({ where: { id: lawyerProfileId } });
    if (!lawyer) {
      return NextResponse.json({ error: "lawyer_not_found" }, { status: 404 });
    }
    // Clients can only book lawyers an admin has verified.
    if (!lawyer.verified) {
      return NextResponse.json({ error: "lawyer_not_verified" }, { status: 403 });
    }

    // Reject nonsense intervals: end <= start, a duration other than the
    // single 30-minute consultation slot, a start off the slot grid, or a
    // time outside the lawyer's hours (in the lawyer's timezone) / on a
    // blocked date. Previously any future end/start pair was accepted.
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

    if (analysisId) {
      const analysis = await prisma.analysis.findUnique({ where: { id: analysisId }, select: { userId: true } });
      if (!analysis || analysis.userId !== session.id) {
        return NextResponse.json({ error: "analysis_not_found" }, { status: 404 });
      }
    }

    // Free the slot if an earlier, never-paid booking is still holding it.
    await expireStaleUnpaidAppointments(lawyerProfileId).catch(() => 0);

    const paymentRef = generatePaymentRef();

    // Wrap the conflict check + inserts in a single transaction. Previously
    // the conflict check was a `findFirst` OUTSIDE the transaction → classic
    // TOCTOU race where two concurrent requests both passed and both inserted.
    // Even inside the transaction, READ COMMITTED doesn't prevent two writers
    // from both succeeding. The real backstop is the EXCLUSION constraint
    // added in prisma/setup.sql (Appointment_no_overlap_idx) — if it fires,
    // we catch the Prisma P2002-like error and return 409 to the client.
    let appointment;
    try {
      appointment = await prisma.$transaction(async (tx) => {
        // Re-check inside the transaction for defense in depth. The exclusion
        // constraint is the real guarantee, but this gives a cleaner error.
        const conflict = await tx.appointment.findFirst({
          where: {
            lawyerProfileId,
            status: { in: ["PENDING_PAYMENT", "PAID", "CONFIRMED", "IN_PROGRESS"] },
            startAt: { lt: end },
            endAt: { gt: start },
          },
          select: { id: true },
        });
        if (conflict) {
          throw new SlotTakenError();
        }

        const payment = await tx.payment.create({
          data: {
            userId: session.id,
            // Canonical scale: fils (1 AED = 100 fils) — see src/lib/money.ts.
            amount: toFils(CONSULTATION_PRICE),
            currency: "AED",
            status: "PENDING",
            kind: "appointment_booking",
            paymentRef,
          },
        });

        return tx.appointment.create({
          data: {
            clientUserId: session.id,
            lawyerProfileId,
            startAt: start,
            endAt: end,
            status: "PENDING_PAYMENT",
            matterType: matterType ?? null,
            city: city ?? null,
            urgency: urgency ?? null,
            budget: budget ?? null,
            description: description ?? null,
            analysisId: analysisId ?? null,
            paymentRef,
            paymentId: payment.id,
          },
        });
      });
    } catch (e) {
      if (e instanceof SlotTakenError) {
        return NextResponse.json({ error: "slot_taken" }, { status: 409 });
      }
      // Prisma's P2002 (unique constraint violation) or Postgres exclusion
      // violation → treat as a conflict, not a server error.
      const code = (e as { code?: string })?.code;
      if (code === "P2002" || String(e).includes("exclusion")) {
        return NextResponse.json({ error: "slot_taken" }, { status: 409 });
      }
      throw e;
    }

    const checkout = await createGatewayCheckout({
      paymentRef,
      amountAed: CONSULTATION_PRICE,
      description: "WakeelyPro appointment booking",
      callbackUrl: paymentCallbackUrl(),
      returnUrl: paymentReturnUrl(),
    });
    if (checkout.configured && appointment.paymentId) {
      await prisma.payment
        .update({
          where: { id: appointment.paymentId },
          data: {
            provider: checkout.provider,
            externalId: checkout.externalRef,
            invoiceUrl: checkout.checkoutUrl,
          },
        })
        .catch(() => null);
    }

    return NextResponse.json({
      appointmentId: appointment.id,
      paymentId: appointment.paymentId,
      paymentRef,
      amount: CONSULTATION_PRICE,
      currency: "AED",
      checkoutUrl: checkout.configured ? checkout.checkoutUrl : null,
      provider: checkout.configured ? checkout.provider : null,
      bankIban: checkout.configured ? null : (process.env.PAYMENT_BANK_IBAN ?? null),
      merchantName: MERCHANT_NAME,
      status: appointment.status,
    });
  } catch (e: unknown) {
    return handleApiError("appointment:create", e);
  }
}
