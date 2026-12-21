import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const read = (p: string) => readFileSync(path.join(__dirname, "..", p), "utf8");

/**
 * Regression: lawyer plan prices on the pricing page must match the prices the
 * app charges in plans.ts, and the subscription terms must state no free trial
 * and no refunds (owner decision).
 */
describe("lawyer plan prices match the plan table", () => {
  const plans = read("src/lib/plans.ts");
  const page = read("src/app/pricing/page.tsx");

  it("plans.ts charges Basic 149 and Pro 299 AED per month", () => {
    expect(plans).toMatch(/lawyer_basic:\s*\{\s*priceAed:\s*149\b/);
    expect(plans).toMatch(/lawyer_pro:\s*\{\s*priceAed:\s*299\b/);
  });

  it("pricing page shows the same Basic and Pro prices", () => {
    expect(page).toMatch(/name="Basic"\s*\n\s*price="149"/);
    expect(page).toMatch(/name="Pro"\s*\n\s*price="299"/);
  });
});

describe("subscription terms", () => {
  const terms = read("src/components/pricing/subscription-terms.tsx");

  it("state no free trial in both languages", () => {
    expect(terms).toContain("لا توجد فترة تجربة مجانية");
    expect(terms).toContain("No free trial period");
  });

  it("state no refunds in both languages", () => {
    expect(terms).toContain("لا استرداد");
    expect(terms).toContain("No refunds");
  });

  it("label unbuilt renewal and cancellation as under construction", () => {
    expect(terms).toContain("قيد الإنشاء: التجديد التلقائي");
    expect(terms).toContain("Under construction: automatic renewal");
  });
});
