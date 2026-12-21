import { describe, it, expect, vi, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * UAE consultation pricing.
 *
 * The previous market enforced a statutory bar minimum (50 JD/hour) as a
 * floor under CONSULTATION_PRICE. The UAE has no equivalent published
 * minimum-fee tariff, so the UAE build intentionally has NO floor: the
 * operator sets the AED price by env (default AED 300), and any positive
 * env value is respected. These tests pin that behaviour.
 */
describe("consultation price (AED, env-driven, no statutory floor)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("defaults to AED 300", async () => {
    vi.stubEnv("NEXT_PUBLIC_CONSULTATION_PRICE", "");
    vi.stubEnv("CONSULTATION_PRICE", "");
    const mod = await import("../src/lib/payments/shared");
    expect(mod.CONSULTATION_PRICE).toBe(300);
    expect(mod.DEFAULT_CONSULTATION_PRICE_AED).toBe(300);
    expect(mod.PAYMENT_CURRENCY).toBe("AED");
  });

  it("respects a lower env value (no floor is enforced in the UAE)", async () => {
    vi.stubEnv("NEXT_PUBLIC_CONSULTATION_PRICE", "150");
    const mod = await import("../src/lib/payments/shared");
    expect(mod.CONSULTATION_PRICE).toBe(150);
  });

  it("keeps an env value above the default", async () => {
    vi.stubEnv("NEXT_PUBLIC_CONSULTATION_PRICE", "450");
    const mod = await import("../src/lib/payments/shared");
    expect(mod.CONSULTATION_PRICE).toBe(450);
  });

  it("falls back to the default on an invalid env value", async () => {
    vi.stubEnv("NEXT_PUBLIC_CONSULTATION_PRICE", "not-a-number");
    const mod = await import("../src/lib/payments/shared");
    expect(mod.CONSULTATION_PRICE).toBe(300);
  });
});

describe("expat service pages show no fixed prices", () => {
  const read = (p: string) => readFileSync(path.join(__dirname, "..", p), "utf8");
  const pages = ["src/app/expats/page.tsx", "src/app/expats/[slug]/page.tsx"];

  it.each(pages)("%s does not render service or platform price fields", (p) => {
    const src = read(p);
    expect(src).not.toContain("priceMinJod");
    expect(src).not.toContain("priceMaxJod");
    expect(src).not.toContain("platformFeeJod");
    expect(src).not.toContain("priceMinAed");
    expect(src).not.toContain("priceMaxAed");
    expect(src).not.toContain("platformFeeAed");
  });

  it("sends visitors to the emailed request form instead (not the AI intake)", () => {
    expect(read("src/app/expats/[slug]/page.tsx")).toContain("/request-service?ref=");
  });
});
