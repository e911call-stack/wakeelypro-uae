import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * PayTabs UAE Hosted Payment Page helpers (pure — no env reads, no DB).
 *
 * Reference (official):
 *  - Initiating payment: POST https://secure.paytabs.com/payment/request
 *    (UAE endpoint) with profile_id / tran_type / tran_class / cart_id …
 *  - Callback/IPN signature: PayTabs sends a custom `Signature` header =
 *    HMAC-SHA256 hex of the ENTIRE raw callback body, keyed with the
 *    Profile ServerKey. Verified per PayTabs support article
 *    "How to verify the response received from PayTabs? (Signature Verification)".
 */

export const PAYTABS_DEFAULT_ENDPOINT =
  "https://secure.paytabs.com/payment/request";

export interface PayTabsConfig {
  profileId: string;
  serverKey: string;
  endpointUrl: string;
}

export function payTabsConfigFromEnv(
  env: Record<string, string | undefined> = process.env,
): PayTabsConfig | null {
  const profileId = env.PAYTABS_PROFILE_ID?.trim();
  const serverKey = env.PAYTABS_SERVER_KEY?.trim();
  if (!profileId || !serverKey) return null;
  return {
    profileId,
    serverKey,
    endpointUrl: env.PAYTABS_ENDPOINT_URL?.trim() || PAYTABS_DEFAULT_ENDPOINT,
  };
}

export interface CheckoutRequest {
  paymentRef: string;
  /** Amount in AED (major unit, e.g. 300 or 29.99). */
  amountAed: number;
  description: string;
  customer?: { name?: string; email?: string; phone?: string };
  callbackUrl: string;
  returnUrl: string;
}

/** Build the JSON body for POST /payment/request. Pure — unit-testable. */
export function buildPayTabsPaymentRequest(
  cfg: PayTabsConfig,
  req: CheckoutRequest,
): Record<string, unknown> {
  const profileAsNumber = /^\d+$/.test(cfg.profileId)
    ? Number(cfg.profileId)
    : cfg.profileId;
  return {
    profile_id: profileAsNumber,
    tran_type: "sale",
    tran_class: "ecom",
    cart_id: req.paymentRef,
    cart_currency: "AED",
    cart_amount: Number(req.amountAed.toFixed(2)),
    cart_description: req.description.slice(0, 255),
    callback: req.callbackUrl,
    return: req.returnUrl,
    customer_details: {
      name: req.customer?.name ?? "Customer",
      email: req.customer?.email ?? "customer@example.com",
      phone: req.customer?.phone ?? "",
    },
    hide_shipping: true,
  };
}

/**
 * Verify a PayTabs callback/IPN.
 * @param rawBody  exact raw request body string (do NOT re-serialize JSON)
 * @param signatureHeader  value of the `Signature` header, if present
 * @param serverKey  Profile ServerKey
 */
export function verifyPayTabsCallbackSignature(
  rawBody: string,
  signatureHeader: string | null | undefined,
  serverKey: string,
): boolean {
  if (!signatureHeader || !serverKey) return false;
  const expected = createHmac("sha256", serverKey)
    .update(rawBody, "utf8")
    .digest("hex");
  const a = Buffer.from(expected.toLowerCase(), "utf8");
  const b = Buffer.from(signatureHeader.trim().toLowerCase(), "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export interface ParsedPayTabsCallback {
  paymentRef: string | null;
  tranRef: string | null;
  /** PayTabs response_status: "A" = authorised, "P" = pending, others = declined/failed. */
  responseStatus: string | null;
  amountAed: number | null;
  currency: string | null;
}

function asRecord(v: unknown): Record<string, unknown> {
  return v != null && typeof v === "object" ? (v as Record<string, unknown>) : {};
}
function asString(v: unknown): string | null {
  return typeof v === "string" && v ? v : null;
}

export function parsePayTabsCallback(body: unknown): ParsedPayTabsCallback {
  const b = asRecord(body);
  const paymentResult = asRecord(b.payment_result);
  const amountRaw = b.cart_amount ?? b.cartAmount;
  return {
    paymentRef: asString(b.cart_id) ?? asString(b.cartId),
    tranRef: asString(b.tran_ref) ?? asString(b.tranRef),
    responseStatus: asString(paymentResult.response_status),
    amountAed:
      amountRaw != null && Number.isFinite(Number(amountRaw))
        ? Number(amountRaw)
        : null,
    currency: asString(b.cart_currency) ?? asString(b.cartCurrency),
  };
}

export function isPayTabsAuthorised(
  parsed: ParsedPayTabsCallback,
): boolean {
  return parsed.responseStatus === "A";
}
