import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Regression: the pricing page advertised things the product does not do
 * ("3 analyses per hour", "cancel anytime", priority processing, PDF export,
 * white-label, API...). Those must not appear as included features. Unbuilt
 * items may only appear under the "coming soon" lists.
 */
const src = readFileSync(path.join(__dirname, "..", "src/app/pricing/page.tsx"), "utf8");

// Every features={[ ... ]} block (what the plan says is included).
const includedBlocks = [...src.matchAll(/features=\{\[([\s\S]*?)\]\}/g)].map((m) => m[1]);

describe("pricing page copy matches the product", () => {
  it("does not claim per-hour analyses (the limit is per 30-day month)", () => {
    expect(src).not.toContain("تحليلات في الساعة");
    expect(src).not.toContain("analyses per hour");
  });

  it("does not claim cancel-anytime or self-service cancellation", () => {
    expect(src).not.toContain("ألغِ في أي وقت");
    expect(src).not.toContain("Cancel anytime");
    expect(src).not.toContain("من صفحة حسابك");
  });

  it("lists none of the unbuilt features as included", () => {
    const unbuilt = [
      "Priority processing",
      "Unlimited document storage",
      "Full archive access",
      "Exportable PDF report",
      "Advanced templates",
      "Attachable to lawyer request",
      "Advanced practice analytics",
      "Custom intake forms",
      "Multiple lawyer accounts",
      "White-label",
      "API access",
      "Monthly financial reports",
    ];
    for (const block of includedBlocks) {
      for (const feature of unbuilt) {
        expect(block, `"${feature}" must not be listed as included`).not.toContain(feature);
      }
    }
  });

  it("shows unbuilt features under 'coming soon' instead", () => {
    expect(src).toContain("Priority processing");
    expect(src).toContain("coming soon");
    expect(src).toContain("قريباً");
    expect(src.match(/comingSoon=\{\[/g)?.length ?? 0).toBeGreaterThanOrEqual(4);
  });
});
