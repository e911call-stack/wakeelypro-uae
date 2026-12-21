import type { CheckoutRequest } from "./paytabs";

/**
 * Telr Hosted Payment Page helpers (pure — no env reads, no DB).
 *
 * Flow: POST form-encoded ivp_method=create to the Telr gateway (link.json)
 * → response carries order.ref + order.url (the hosted checkout page).
 * Confirmation does NOT trust the browser/callback payload: the callback
 * handler re-queries Telr with ivp_method=check for our cart reference and
 * only marks the payment PAID when Telr reports status code "A"
 * (authorised). Verify parameter names against your Telr merchant
 * documentation before go-live (see DEPLOYMENT.md § Payments).
 */

export const TELR_DEFAULT_ENDPOINT = "https://secure.telr.com/gateway/link.json";

export interface TelrConfig {
  storeId: string;
  authKey: string;
  endpointUrl: string;
  testMode: boolean;
}

export function telrConfigFromEnv(
  env: Record<string, string | undefined> = process.env,
): TelrConfig | null {
  const storeId = env.TELR_STORE_ID?.trim();
  const authKey = env.TELR_AUTH_KEY?.trim();
  if (!storeId || !authKey) return null;
  return {
    storeId,
    authKey,
    endpointUrl: env.TELR_ENDPOINT_URL?.trim() || TELR_DEFAULT_ENDPOINT,
    testMode: env.TELR_TEST_MODE === "1",
  };
}

/** Form fields for ivp_method=create. Pure — unit-testable. */
export function buildTelrCreateParams(
  cfg: TelrConfig,
  req: CheckoutRequest,
): URLSearchParams {
  const p = new URLSearchParams();
  p.set("ivp_method", "create");
  p.set("ivp_store", cfg.storeId);
  p.set("ivp_authkey", cfg.authKey);
  p.set("ivp_cart", req.paymentRef);
  p.set("ivp_amount", req.amountAed.toFixed(2));
  p.set("ivp_currency", "AED");
  p.set("ivp_desc", req.description.slice(0, 255));
  p.set("ivp_test", cfg.testMode ? "1" : "0");
  p.set("return_url", req.returnUrl);
  p.set("callback_url", req.callbackUrl);
  if (req.customer?.name) p.set("bill_name", req.customer.name);
  if (req.customer?.email) p.set("bill_email", req.customer.email);
  if (req.customer?.phone) p.set("bill_phone", req.customer.phone);
  return p;
}

/** Form fields for ivp_method=check (server-to-server order verification). */
export function buildTelrCheckParams(
  cfg: TelrConfig,
  paymentRef: string,
): URLSearchParams {
  const p = new URLSearchParams();
  p.set("ivp_method", "check");
  p.set("ivp_store", cfg.storeId);
  p.set("ivp_authkey", cfg.authKey);
  p.set("ivp_cart", paymentRef);
  return p;
}

export interface ParsedTelrOrder {
  ref: string | null;
  url: string | null;
  /** Telr order.status.code — "A" authorised, "C" cancelled, "P" pending. */
  statusCode: string | null;
  amountAed: number | null;
  currency: string | null;
}

function asRecord(v: unknown): Record<string, unknown> {
  return v != null && typeof v === "object" ? (v as Record<string, unknown>) : {};
}
function asString(v: unknown): string | null {
  return typeof v === "string" && v ? v : null;
}

export function parseTelrOrder(body: unknown): ParsedTelrOrder {
  const b = asRecord(body);
  const order = asRecord(b.order);
  const status = asRecord(order.status);
  const amountRaw = order.amount ?? b.amount;
  return {
    ref: asString(order.ref),
    url: asString(order.url),
    statusCode: asString(status.code),
    amountAed:
      amountRaw != null && Number.isFinite(Number(amountRaw))
        ? Number(amountRaw)
        : null,
    currency: asString(order.currency),
  };
}

export function isTelrAuthorised(parsed: ParsedTelrOrder): boolean {
  return parsed.statusCode === "A";
}
