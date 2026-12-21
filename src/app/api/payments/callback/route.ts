import { NextRequest, NextResponse } from "next/server";
import { payTabsConfigFromEnv } from "@/lib/payments/paytabs";
import {
  confirmPaymentPaidByRef,
  getConfiguredProviderId,
  isPayTabsAuthorised,
  parsePayTabsCallback,
  verifyPayTabsCallbackSignature,
  verifyTelrOrderAuthorised,
} from "@/lib/payments/server";

export const runtime = "nodejs";

// PUBLIC endpoint — by necessity: the payment gateway calls it
// server-to-server with no user session. It is safe because it trusts
// nothing blindly:
//  - PayTabs: the `Signature` header must be a valid HMAC-SHA256 of the
//    exact raw body keyed with our Profile ServerKey (official scheme).
//  - Telr: the callback payload is ignored; we re-query Telr
//    server-to-server (ivp_method=check) and only trust an "A" status.
// It returns no internal state (only { received: true }) and performs a
// single idempotent transition via confirmPaymentPaidByRef().
export async function POST(req: NextRequest) {
  const provider = getConfiguredProviderId();
  const rawBody = await req.text();

  if (provider === "paytabs") {
    const cfg = payTabsConfigFromEnv();
    if (!cfg) {
      return NextResponse.json({ ok: false }, { status: 503 });
    }
    const signature = req.headers.get("signature");
    if (!verifyPayTabsCallbackSignature(rawBody, signature, cfg.serverKey)) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }
    let json: unknown;
    try {
      json = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ received: true });
    }
    const parsed = parsePayTabsCallback(json);
    if (!parsed.paymentRef || !isPayTabsAuthorised(parsed)) {
      // Genuine but not a successful payment (declined/pending): ack so
      // the gateway stops retrying; no state changes on non-"A" statuses.
      return NextResponse.json({ received: true });
    }
    if (parsed.currency && parsed.currency !== "AED") {
      return NextResponse.json({ received: true });
    }
    await confirmPaymentPaidByRef({
      paymentRef: parsed.paymentRef,
      provider: "paytabs",
      externalRef: parsed.tranRef,
      amountAed: parsed.amountAed,
    });
    return NextResponse.json({ received: true });
  }

  // Telr: extract our cart reference from form- or JSON-encoded callback,
  // then verify authoritatively with Telr itself.
  const paymentRef = extractTelrCartRef(rawBody, req.headers.get("content-type"));
  if (!paymentRef) {
    return NextResponse.json({ received: true });
  }
  const authorised = await verifyTelrOrderAuthorised(paymentRef);
  if (authorised) {
    await confirmPaymentPaidByRef({
      paymentRef,
      provider: "telr",
      externalRef: null,
      amountAed: null,
    });
  }
  return NextResponse.json({ received: true });
}

function extractTelrCartRef(rawBody: string, contentType: string | null): string | null {
  try {
    if (contentType?.includes("application/json")) {
      const j = JSON.parse(rawBody) as Record<string, unknown>;
      const v = j.ivp_cart ?? j.cart_id ?? j.cartId;
      return typeof v === "string" && v ? v : null;
    }
  } catch {
    return null;
  }
  try {
    const params = new URLSearchParams(rawBody);
    return params.get("ivp_cart") || params.get("cart_id") || params.get("cartId");
  } catch {
    return null;
  }
}

export async function GET() {
  return NextResponse.json({ error: "method_not_allowed" }, { status: 405 });
}
