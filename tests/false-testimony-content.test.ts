import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { getGuideBySlug } from "@/lib/guides-data";
import { INFOGRAPHICS } from "@/lib/infographics";

/**
 * UAE false-testimony content: the guide teaches evidence discipline
 * (contradiction vs hard evidence) without citing unverified article
 * numbers against a witness. Every infographic asset must exist on disk.
 */
describe("false-testimony content (UAE)", () => {
  it("has a complaints guide", () => {
    const guide = getGuideBySlug("false-testimony-complaint");
    expect(guide).toBeDefined();
    expect(guide?.category).toBe("complaints");
    expect(guide?.infographic).toBeUndefined();
  });

  it("has a criminal-law infographic whose image exists", () => {
    const item = INFOGRAPHICS.find((i) => i.slug === "false-testimony-uae");
    expect(item?.category).toBe("criminal");
    expect(existsSync(join(process.cwd(), "public", item!.image))).toBe(true);
  });

  it("never tells the reader to cite a specific article number against the witness", () => {
    const guide = getGuideBySlug("false-testimony-complaint");
    const text = JSON.stringify(guide?.content ?? []);
    expect(text).not.toContain("المادة 210");
    expect(text).not.toContain("المادة 214");
  });

  it("every infographic image exists on disk", () => {
    for (const item of INFOGRAPHICS) {
      expect(existsSync(join(process.cwd(), "public", item.image)), item.slug).toBe(true);
    }
  });

  it("the guide keeps its defences table and objection-deadline note", () => {
    const guide = getGuideBySlug("false-testimony-complaint");
    const text = JSON.stringify(guide?.content ?? []);
    expect(text).toContain("مصفوفة الدفوع");
    expect(text).toContain("مواعيد الطعن");
  });
});
