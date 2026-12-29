import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { GUIDES } from "@/lib/guides-data";
import { ARTICLES } from "@/lib/learn-data";
import { INFOGRAPHICS } from "@/lib/infographics";
import { LIBRARY_PAGES, mergedArticleHref, visualHref } from "@/lib/library";
import { parseTopic, topicForArea } from "@/lib/topics";

describe("Legal Guides: nothing is lost in the merge", () => {
  it("gives every guide its own page", () => {
    for (const g of GUIDES) {
      expect(LIBRARY_PAGES.some((p) => p.kind === "guide" && p.slug === g.slug)).toBe(true);
    }
  });

  it("shows every article, either as a page or inside a guide", () => {
    for (const a of ARTICLES) {
      const own = LIBRARY_PAGES.some((p) => p.kind === "article" && p.slug === a.slug);
      expect(own || mergedArticleHref(a.slug) !== null).toBe(true);
    }
  });

  it("shows every visual, so its old address still works", () => {
    for (const i of INFOGRAPHICS) expect(visualHref(i.slug)).not.toBeNull();
    expect(visualHref("unknown")).toBeNull();
    expect(visualHref(undefined)).toBeNull();
  });
});

describe("shared topics", () => {
  it("maps Q&A areas and falls back to other", () => {
    expect(topicForArea("employment")).toBe("work");
    expect(topicForArea("landlord-tenant")).toBe("renting");
    expect(topicForArea("civil")).toBe("other");
    expect(topicForArea(null)).toBe("other");
    expect(parseTopic("admin")).toBeNull();
  });
});

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

describe("regression guards", () => {
  it("no source file links to the old lists or tabs", () => {
    const offenders = walk(join(process.cwd(), "src")).filter((f) => !f.endsWith("middleware.ts") && !f.endsWith("legal-entry-gate.tsx") &&
      /(["'`])\/(learn|guides|easy-law)(["'`?])|library\?tab=/.test(readFileSync(f, "utf8")),
    );
    expect(offenders.map((f) => f.replace(process.cwd(), ""))).toEqual([]);
  });
});
