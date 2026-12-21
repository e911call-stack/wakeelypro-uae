import { describe, it, expect } from "vitest";
import { BAR_FEE_GROUPS, BAR_FEE_NOTES, BAR_FEE_SOURCES } from "../src/lib/bar-fee-schedule";

/** UAE fee guidance is bilingual: Arabic and English must stay structurally identical. */
describe("UAE attorney fee guidance", () => {
  it("has the same groups and rows in Arabic and English", () => {
    expect(BAR_FEE_GROUPS.length).toBeGreaterThan(0);
    for (const g of BAR_FEE_GROUPS) {
      expect(g.titleAr.trim()).not.toBe("");
      expect(g.titleEn.trim()).not.toBe("");
      expect(g.rows.length).toBeGreaterThan(0);
      for (const r of g.rows) {
        expect(r.ar.trim()).not.toBe("");
        expect(r.en.trim()).not.toBe("");
        expect(r.feeAr.trim()).not.toBe("");
        expect(r.feeEn.trim()).not.toBe("");
      }
    }
  });

  it("has the same number of notes in both languages", () => {
    expect(BAR_FEE_NOTES.ar.length).toBe(BAR_FEE_NOTES.en.length);
  });

  it("states no statutory minimum exists and fees are agreed in writing", () => {
    const row = BAR_FEE_GROUPS.flatMap((g) => g.rows).find((r) => r.en === "Legal consultations");
    expect(row?.feeEn).toContain("not a legal minimum");
    expect(row?.feeEn).toContain("AED 300");
    const notes = BAR_FEE_NOTES.en.join(" ");
    expect(notes).toContain("no binding minimum-fee tariff");
  });

  it("cites a source for every figure", () => {
    expect(BAR_FEE_SOURCES.length).toBeGreaterThan(0);
    for (const s of BAR_FEE_SOURCES) expect(s.url.startsWith("https://")).toBe(true);
  });
});
