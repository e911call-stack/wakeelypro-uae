import "server-only";

import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";
import { toFils } from "@/lib/money";
import {
  buildPayTabsPaymentRequest,
  isPayTabsAuthorised,
  parsePayTabsCallback,
  payTabsConfigFromEnv,
  verifyPayTabsCallbackSignature,
  type CheckoutRequest,
  type ParsedPayTabsCallback,
} from "./paytabs";
import {
  buildTelrCheckParams,
  buildTelrCreateParams,
  isTelrAuthorised,
  parseTelrOrder,
  telrConfigFromEnv,
} from "./telr";

export {
  verifyPayTabsCallbackSignature,
  parsePayTabsCallback,
  isPayTabsAuthorised,
  type ParsedPayTabsCallback,
};
export { parseTelrOrder, isTelrAuthorised };

export type PaymentProviderId = "paytabs" | "telr";

export function getConfiguredProviderId(): PaymentProviderId {
  return process.env.PAYMENT_PROVIDER?.trim().toLowerCase() === "telr"
    ? "telr"
    : "paytabs";
}

export function siteOrigin(): string {
  return (
    process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "") ||
    "http://localhost:3000"
  );
}

export function paymentCallbackUrl(): string {
  return `${siteOrigin()}/api/payments/callback`;
}

export function paymentReturnUrl(): string {
  return `${siteOrigin()}/api/payments/return`;
}

/** Unique local payment reference: PAY-<base36 time>-<random hex> */
export function generatePaymentRef(): string {
  const rand = randomBytes(5).toString("hex").toUpperCase();
  return `PAY-${Date.now().toString(36).toUpperCase()}-${rand}`;
}

export type CheckoutResult =
  | {
      configured: true;
      provider: PaymentProviderId;
      checkoutUrl: string;
      externalRef: string | null;
    }
  | { configured: false; provider: PaymentProviderId; reason: string };

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
): Promise<Response> {
  return fetch(url, { ...init, signal: AbortSignal.timeout(15_000) });
}

/**
 * Create a hosted checkout at the configured UAE gateway (PayTabs by
 * default, Telr when PAYMENT_PROVIDER=telr).
 *
 * Returns { configured:false } when no gateway credentials are set or the
 * gateway call fails — callers then fall back to showing manual UAE
 * bank-transfer instructions, so the app still works on a free-tier
 * deployment before a merchant account exists. NEVER throws.
 */
export async function createGatewayCheckout(
  req: CheckoutRequest,
): Promise<CheckoutResult> {
  const provider = getConfiguredProviderId();
  try {
    if (provider === "paytabs") {
      const cfg = payTabsConfigFromEnv();
      if (!cfg) return { configured: false, provider, reason: "not_configured" };
      const res = await fetchWithTimeout(cfg.endpointUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          // PayTabs PT2 authenticates with the Profile ServerKey sent
          // as the raw Authorization header value.
          Authorization: cfg.serverKey,
          accept: "application/json",
        },
        body: JSON.stringify(buildPayTabsPaymentRequest(cfg, req)),
      });
      const data = (await res.json().catch(() => null)) as Record<
        string,
        unknown
      > | null;
      const url =
        typeof data?.payment_url === "string" ? data.payment_url : undefined;
      if (!res.ok || !url) {
        return { configured: false, provider, reason: `gateway_http_${res.status}` };
      }
      return {
        configured: true,
        provider,
        checkoutUrl: url,
        externalRef:
          typeof data?.tran_ref === "string" ? data.tran_ref : null,
      };
    }

    const cfg = telrConfigFromEnv();
    if (!cfg) return { configured: false, provider, reason: "not_configured" };
    const res = await fetchWithTimeout(cfg.endpointUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: buildTelrCreateParams(cfg, req).toString(),
    });
    const data = await res.json().catch(() => null);
    const order = parseTelrOrder(data);
    if (!res.ok || !order.url) {
      return { configured: false, provider, reason: `gateway_http_${res.status}` };
    }
    return {
      configured: true,
      provider,
      checkoutUrl: order.url,
      externalRef: order.ref,
    };
  } catch {
    return { configured: false, provider, reason: "gateway_unreachable" };
  }
}

/** Re-query Telr (server-to-server) — the callback payload alone is never trusted. */
export async function verifyTelrOrderAuthorised(
  paymentRef: string,
): Promise<boolean> {
  const cfg = telrConfigFromEnv();
  if (!cfg) return false;
  try {
    const res = await fetchWithTimeout(cfg.endpointUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: buildTelrCheckParams(cfg, paymentRef).toString(),
    });
    if (!res.ok) return false;
    return isTelrAuthorised(parseTelrOrder(await res.json().catch(() => null)));
  } catch {
    return false;
  }
}

export type ConfirmOutcome =
  | "paid"
  | "already_paid"
  | "not_found"
  | "amount_mismatch"
  | "status_changed";

/**
 * Mark a payment PAID from a VERIFIED gateway callback and atomically
 * advance its linked consultation/appointment — the same transition the
 * admin manual verify-payment routes perform, with the same
 * updateMany status preconditions. Idempotent: a duplicate callback for
 * an already-PAID payment returns "already_paid" without side effects.
 */
export async function confirmPaymentPaidByRef(args: {
  paymentRef: string;
  provider: PaymentProviderId;
  externalRef: string | null;
  /** Gateway-reported amount in AED major units; null = skip amount check. */
  amountAed: number | null;
}): Promise<ConfirmOutcome> {
  const payment = await prisma.payment.findUnique({
    where: { paymentRef: args.paymentRef },
    include: {
      consultation: { select: { id: true, status: true } },
      appointment: { select: { id: true, status: true } },
    },
  });
  if (!payment) return "not_found";

  if (
    args.amountAed != null &&
    toFils(args.amountAed) !== payment.amount
  ) {
    await prisma.auditLog.create({
      data: {
        actorId: `gateway:${args.provider}`,
        action: "payment.amount_mismatch",
        entity: "Payment",
        entityId: payment.id,
        metadata: {
          provider: args.provider,
          expectedFils: payment.amount,
          receivedAed: args.amountAed,
          externalRef: args.externalRef,
          gatewayWebhookReceived: true,
        },
      },
    });
    return "amount_mismatch";
  }

  if (payment.status === "PAID") return "already_paid";
  if (payment.status !== "PENDING") return "status_changed";

  try {
    await prisma.$transaction(async (tx) => {
      const updated = await tx.payment.updateMany({
        where: { id: payment.id, status: "PENDING" },
        data: {
          status: "PAID",
          provider: args.provider,
          externalId: args.externalRef ?? payment.externalId,
        },
      });
      if (updated.count === 0) throw new Error("payment status changed");

      if (payment.consultation) {
        await tx.consultation.updateMany({
          where: { id: payment.consultation.id, status: "REQUESTED" },
          data: { status: "PAID" },
        });
      }
      if (payment.appointment) {
        await tx.appointment.updateMany({
          where: { id: payment.appointment.id, status: "PENDING_PAYMENT" },
          data: { status: "PAID" },
        });
      }
      await tx.auditLog.create({
        data: {
          actorId: `gateway:${args.provider}`,
          action: "payment.gateway_confirmed",
          entity: "Payment",
          entityId: payment.id,
          metadata: {
            provider: args.provider,
            externalRef: args.externalRef,
            gatewayWebhookReceived: true,
            reconciliationMethod: "gateway_callback_verified",
          },
        },
      });
    });
  } catch {
    return "status_changed";
  }
  return "paid";
}
