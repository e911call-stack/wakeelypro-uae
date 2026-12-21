import { describe, it, expect, vi } from "vitest";
import { createHmac } from "node:crypto";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ prisma: {} }));

import {
  buildPayTabsPaymentRequest,
  isPayTabsAuthorised,
  parsePayTabsCallback,
  payTabsConfigFromEnv,
  verifyPayTabsCallbackSignature,
} from "../src/lib/payments/paytabs";
import {
  buildTelrCreateParams,
  buildTelrCheckParams,
  isTelrAuthorised,
  parseTelrOrder,
  telrConfigFromEnv,
} from "../src/lib/payments/telr";
import { generatePaymentRef } from "../src/lib/payments/server";

/**
 * UAE gateway helpers.
 *
 * PayTabs callback security (official scheme): the `Signature` header is
 * HMAC-SHA256 hex of the ENTIRE raw callback body, keyed with the Profile
 * ServerKey. These tests pin that contract plus the request builders, so
 * a refactor cannot silently weaken callback verification.
 */
describe("PayTabs signature verification", () => {
  const serverKey = "unit-test-server-key";
  const body = JSON.stringify({
    cart_id: "PAY-TEST-1",
    tran_ref: "TST1700000000001",
    cart_amount: 300,
    cart_currency: "AED",
    payment_result: { response_status: "A", response_code: "100" },
  });
  const sign = (payload: string, key: string) =>
    createHmac("sha256", key).update(payload, "utf8").digest("hex");

  it("accepts a correctly signed callback (case-insensitive hex)", () => {
    const sig = sign(body, serverKey);
    expect(verifyPayTabsCallbackSignature(body, sig, serverKey)).toBe(true);
    expect(verifyPayTabsCallbackSignature(body, sig.toUpperCase(), serverKey)).toBe(true);
  });

  it("rejects tampered bodies, wrong keys and missing headers", () => {
    const sig = sign(body, serverKey);
    expect(verifyPayTabsCallbackSignature(body + " ", sig, serverKey)).toBe(false);
    expect(verifyPayTabsCallbackSignature(body, sign(body, "other-key"), serverKey)).toBe(false);
    expect(verifyPayTabsCallbackSignature(body, null, serverKey)).toBe(false);
    expect(verifyPayTabsCallbackSignature(body, "", serverKey)).toBe(false);
    expect(verifyPayTabsCallbackSignature(body, sig, "")).toBe(false);
  });

  it("parses authorised callbacks and rejects declined ones", () => {
    const parsed = parsePayTabsCallback(JSON.parse(body));
    expect(parsed.paymentRef).toBe("PAY-TEST-1");
    expect(parsed.tranRef).toBe("TST1700000000001");
    expect(parsed.amountAed).toBe(300);
    expect(parsed.currency).toBe("AED");
    expect(isPayTabsAuthorised(parsed)).toBe(true);

    const declined = parsePayTabsCallback({
      cart_id: "PAY-TEST-2",
      payment_result: { response_status: "D" },
    });
    expect(isPayTabsAuthorised(declined)).toBe(false);
    expect(parsePayTabsCallback(null).paymentRef).toBeNull();
  });

  it("builds a UAE hosted-payment request with a numeric profile id", () => {
    const cfg = payTabsConfigFromEnv({
      PAYTABS_PROFILE_ID: "123456",
      PAYTABS_SERVER_KEY: serverKey,
    });
    expect(cfg).not.toBeNull();
    const req = buildPayTabsPaymentRequest(cfg!, {
      paymentRef: "PAY-TEST-1",
      amountAed: 300,
      description: "WakeelyPro legal consultation",
      callbackUrl: "https://example.ae/api/payments/callback",
      returnUrl: "https://example.ae/api/payments/return",
    });
    expect(req.profile_id).toBe(123456);
    expect(req.tran_type).toBe("sale");
    expect(req.cart_id).toBe("PAY-TEST-1");
    expect(req.cart_currency).toBe("AED");
    expect(req.cart_amount).toBe(300);
    expect(payTabsConfigFromEnv({})).toBeNull();
  });
});

describe("Telr helpers", () => {
  it("builds create + check params with our payment reference", () => {
    const cfg = telrConfigFromEnv({
      TELR_STORE_ID: "store-1",
      TELR_AUTH_KEY: "auth-1",
    });
    expect(cfg).not.toBeNull();
    const create = buildTelrCreateParams(cfg!, {
      paymentRef: "PAY-TEST-9",
      amountAed: 29.99,
      description: "WakeelyPro booking",
      callbackUrl: "https://example.ae/api/payments/callback",
      returnUrl: "https://example.ae/api/payments/return",
    });
    expect(create.get("ivp_method")).toBe("create");
    expect(create.get("ivp_cart")).toBe("PAY-TEST-9");
    expect(create.get("ivp_amount")).toBe("29.99");
    expect(create.get("ivp_currency")).toBe("AED");
    const check = buildTelrCheckParams(cfg!, "PAY-TEST-9");
    expect(check.get("ivp_method")).toBe("check");
    expect(check.get("ivp_cart")).toBe("PAY-TEST-9");
  });

  it("parses authorised orders only on status A", () => {
    const ok = parseTelrOrder({
      order: { ref: "TELR-1", url: "https://secure.telr.com/pay/1", status: { code: "A" }, currency: "AED" },
    });
    expect(ok.url).toContain("telr.com");
    expect(isTelrAuthorised(ok)).toBe(true);
    const pending = parseTelrOrder({ order: { status: { code: "P" } } });
    expect(isTelrAuthorised(pending)).toBe(false);
  });
});

describe("generatePaymentRef", () => {
  it("produces unique PAY- references", () => {
    const a = generatePaymentRef();
    const b = generatePaymentRef();
    expect(a).toMatch(/^PAY-[0-9A-Z]+-[0-9A-F]{10}$/);
    expect(b).toMatch(/^PAY-[0-9A-Z]+-[0-9A-F]{10}$/);
    expect(a).not.toBe(b);
  });
});
