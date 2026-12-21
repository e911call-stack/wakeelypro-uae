import { describe, expect, it } from "vitest";
import {
  DEFAULT_LIBRARY_TAB,
  LIBRARY_TABS,
  LIBRARY_TAB_LABELS,
  legacyListRedirect,
  libraryHref,
  parseLibraryTab,
} from "@/lib/library";

describe("Legal Library hub tabs", () => {
  it("accepts each known tab", () => {
    for (const tab of LIBRARY_TABS) expect(parseLibraryTab(tab)).toBe(tab);
  });

  it("falls back to the default tab for unknown or missing values", () => {
    expect(parseLibraryTab(undefined)).toBe(DEFAULT_LIBRARY_TAB);
    expect(parseLibraryTab("")).toBe(DEFAULT_LIBRARY_TAB);
    expect(parseLibraryTab("admin")).toBe(DEFAULT_LIBRARY_TAB);
    expect(parseLibraryTab(["nope", "guides"])).toBe(DEFAULT_LIBRARY_TAB);
  });

  it("gives every tab an Arabic and an English label", () => {
    for (const tab of LIBRARY_TABS) {
      expect(LIBRARY_TAB_LABELS[tab].ar.length).toBeGreaterThan(0);
      expect(LIBRARY_TAB_LABELS[tab].en.length).toBeGreaterThan(0);
    }
  });
});

describe("libraryHref", () => {
  it("builds a link to the chosen tab", () => {
    expect(libraryHref("guides")).toBe("/library?tab=guides");
  });

  it("keeps extra values and drops empty ones", () => {
    expect(libraryHref("articles", { cat: ["rental", "labor"], q: "", x: undefined })).toBe(
      "/library?tab=articles&cat=rental&cat=labor",
    );
  });
});

describe("old list addresses redirect into the right tab", () => {
  it("/learn goes to articles and keeps its filters", () => {
    expect(legacyListRedirect("learn", { cat: "rental", q: "عقد" })).toBe(
      "/library?tab=articles&cat=rental&q=%D8%B9%D9%82%D8%AF",
    );
  });

  it("/guides goes to the guides tab", () => {
    expect(legacyListRedirect("guides", {})).toBe("/library?tab=guides");
  });

  it("/easy-law goes to understand and keeps a shared infographic link", () => {
    expect(legacyListRedirect("easy-law", { infographic: "rent-basics" })).toBe(
      "/library?tab=understand&infographic=rent-basics",
    );
  });
});

// Regression guards: the old list pages must keep redirecting, and the menus
// and home page must not send people back to the old list addresses.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

describe("regression guards for the library hub", () => {
  it.each([
    ["src/app/learn/page.tsx", "learn"],
    ["src/app/guides/page.tsx", "guides"],
    ["src/app/easy-law/page.tsx", "easy-law"],
  ])("%s redirects into the hub", (file, section) => {
    const src = read(file);
    expect(src).toMatch(/redirect\(legacyListRedirect\(/);
    expect(src).toContain(`legacyListRedirect("${section}"`);
  });

  it("the hub page renders all three tabs", () => {
    const src = read("src/app/library/page.tsx");
    expect(src).toContain("UnderstandPanel");
    expect(src).toContain("GuidesPanel");
    expect(src).toContain("ArticlesPanel");
  });

  it("no source file links to the old list addresses", () => {
    const files = walk(join(process.cwd(), "src")).filter((f) => /\.(tsx?|ts)$/.test(f));
    const offenders = files.filter((f) => {
      const s = readFileSync(f, "utf8");
      return /(["'`])\/(learn|guides|easy-law)(["'`?])/.test(s);
    });
    // Detail pages (/learn/<slug> etc.) are fine; only bare list links are checked.
    expect(offenders.map((f) => f.replace(process.cwd(), ""))).toEqual([]);
  });
});
