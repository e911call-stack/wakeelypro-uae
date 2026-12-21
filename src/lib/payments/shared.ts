// Shared payment constants — safe to import from client components.
// DO NOT add `import "server-only"` or any node: imports here.

export const PAYMENT_CURRENCY = "AED" as const;

// Brand name shown on the payment screen. The env var still wins if set.
export const MERCHANT_NAME =
  process.env.PAYMENT_MERCHANT_NAME ?? "WakeelyPro";

// CONSULTATION_PRICE is in AED (dirhams). Stored in the DB as integer fils
// (× 100) because 1 AED = 100 fils.
// Precedence: NEXT_PUBLIC_CONSULTATION_PRICE wins so the SAME value is baked
// into client bundles (all price displays) AND used server-side (payment
// amounts). The plain CONSULTATION_PRICE is still honored. An invalid value
// falls back to the default rather than NaN-poisoning every screen.
//
// UAE note: there is no published statutory minimum consultation fee in the
// UAE equivalent to a bar-council tariff, so no floor is enforced here —
// the operator sets the price by env. Default: AED 300.
export const DEFAULT_CONSULTATION_PRICE_AED = 300;
const priceRaw =
  process.env.NEXT_PUBLIC_CONSULTATION_PRICE ??
  process.env.CONSULTATION_PRICE ??
  String(DEFAULT_CONSULTATION_PRICE_AED);
const priceParsed = parseInt(priceRaw, 10);
export const CONSULTATION_PRICE =
  Number.isFinite(priceParsed) && priceParsed > 0
    ? priceParsed
    : DEFAULT_CONSULTATION_PRICE_AED;

/** Prefix of every locally generated payment reference: PAY-XXXXXXXXXX */
export const PAYMENT_REF_PREFIX = "PAY-";

export interface PaymentInfo {
  paymentRef: string;
  amount: number;
  currency: typeof PAYMENT_CURRENCY;
  merchantName: string;
  /** Hosted-checkout URL when a gateway is configured; null = manual bank transfer. */
  checkoutUrl: string | null;
  /** "paytabs" | "telr" when checkoutUrl is set, otherwise null. */
  provider: string | null;
}

export function getPaymentInfo(
  paymentRef: string,
  merchantName: string = MERCHANT_NAME,
  checkout?: { checkoutUrl: string | null; provider: string | null } | null,
): PaymentInfo {
  return {
    paymentRef,
    amount: CONSULTATION_PRICE,
    currency: PAYMENT_CURRENCY,
    merchantName,
    checkoutUrl: checkout?.checkoutUrl ?? null,
    provider: checkout?.provider ?? null,
  };
}
