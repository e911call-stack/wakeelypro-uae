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

export const runtime = "nodejs";

const Schema = z.object({
  analysisId: z.string(),
  question: z.string().min(5).optional(),
  roundNumber: z.number().min(1).default(1),
});

export async function POST(req: Request) {
  try {
    // Feature flag — admin can disable paid consultations platform-wide.
    if (!(await isFeatureEnabled("consultations"))) {
      return NextResponse.json(
        { error: "feature_disabled", feature: "consultations" },
        { status: 503 },
      );
    }

    const session = await verifySessionStrict();
    if (!session) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    // Sprint 5: async limiter (shared across instances); in_memory on backend
    // outage — conversion path (paid consultation), no AI burn.
    const rl = await checkRateLimitAsync(`consultation:${session.id}`, { perMinute: 3, perHour: 10 }, { onBackendError: "in_memory" });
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

    const { analysisId, question, roundNumber } = parsed.data;

    // Verify the analysis belongs to this user
    const analysis = await prisma.analysis.findUnique({
      where: { id: analysisId },
      select: { userId: true },
    });
    if (!analysis || analysis.userId !== session.id) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    // Generate a unique local payment reference
    const paymentRef = generatePaymentRef();

    // H5 (audit Sprint 3): create the payment + consultation in ONE atomic
    // transaction. Previously these were two separate inserts — if the
    // consultation insert failed (validation, FK, crash), the PENDING
    // payment row was left orphaned: an invisible Payment reference the user
    // could still pay into, with no consultation ever created for it.
    const { paymentId, consultationId } = await prisma.$transaction(async (tx) => {
      // Create the payment record
      const payment = await tx.payment.create({
        data: {
          userId: session.id,
          // Canonical scale: fils (1 AED = 100 fils) — see src/lib/money.ts.
          amount: toFils(CONSULTATION_PRICE),
          currency: "AED",
          status: "PENDING",
          kind: "consultation",
          paymentRef,
        },
      });

      // Create the consultation record
      const consultation = await tx.consultation.create({
        data: {
          analysisId,
          userId: session.id,
          question,
          roundNumber,
          status: "REQUESTED",
          paymentId: payment.id,
        },
      });

      return { paymentId: payment.id, consultationId: consultation.id };
    });

    // Hosted checkout at the configured UAE gateway (PayTabs/Telr).
    // When no gateway is configured this returns configured:false and the
    // client falls back to manual UAE bank-transfer instructions.
    const checkout = await createGatewayCheckout({
      paymentRef,
      amountAed: CONSULTATION_PRICE,
      description: "WakeelyPro legal consultation",
      callbackUrl: paymentCallbackUrl(),
      returnUrl: paymentReturnUrl(),
    });
    if (checkout.configured) {
      await prisma.payment
        .update({
          where: { id: paymentId },
          data: {
            provider: checkout.provider,
            externalId: checkout.externalRef,
            invoiceUrl: checkout.checkoutUrl,
          },
        })
        .catch(() => null);
    }

    return NextResponse.json({
      consultationId,
      paymentId,
      paymentRef,
      amount: CONSULTATION_PRICE,
      currency: "AED",
      checkoutUrl: checkout.configured ? checkout.checkoutUrl : null,
      provider: checkout.configured ? checkout.provider : null,
      bankIban: checkout.configured ? null : (process.env.PAYMENT_BANK_IBAN ?? null),
      merchantName: MERCHANT_NAME,
    });
  } catch (e: unknown) {
    return handleApiError("consultation:request", e);
  }
}
