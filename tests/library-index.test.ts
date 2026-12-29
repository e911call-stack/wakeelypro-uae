import { describe, expect, it } from "vitest";
import { LIBRARY_PAGES } from "@/lib/library";
import { buildLibraryIndex } from "@/lib/library-index";
import { searchLibrary } from "@/lib/library-search";

describe("library search index", () => {
  const index = buildLibraryIndex();

  it("lists each page once, with its real address", () => {
    expect(index.length).toBe(LIBRARY_PAGES.length);
    expect(new Set(index.map((d) => d.href)).size).toBe(index.length);
  });

  it("finds the false-testimony guide by a misspelled search", () => {
    const hits = searchLibrary(index, "شهادت زور");
    expect(hits.map((h) => h.doc.href)).toContain("/guides/false-testimony-complaint");
  });
});
