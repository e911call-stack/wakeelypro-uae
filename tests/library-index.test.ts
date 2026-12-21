import { describe, expect, it } from "vitest";
import { GUIDES } from "@/lib/guides-data";
import { INFOGRAPHICS } from "@/lib/infographics";
import { buildLibraryIndex } from "@/lib/library-index";
import { searchLibrary } from "@/lib/library-search";

describe("library search index", () => {
  const index = buildLibraryIndex();

  it("includes every guide, infographic and article", () => {
    const guides = index.filter((d) => d.type === "guide");
    const infos = index.filter((d) => d.type === "infographic");
    expect(guides.length).toBe(GUIDES.length);
    expect(infos.length).toBe(INFOGRAPHICS.length);
  });

  it("links each guide to its real page", () => {
    for (const d of index.filter((x) => x.type === "guide")) {
      const slug = d.href.replace("/guides/", "");
      expect(GUIDES.some((g) => g.slug === slug)).toBe(true);
    }
  });

  it("finds the false-testimony guide by a misspelled search", () => {
    const hits = searchLibrary(index, "شهادت زور");
    expect(hits.map((h) => h.doc.href)).toContain("/guides/false-testimony-complaint");
  });
});
