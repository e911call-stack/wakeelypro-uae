import { describe, expect, it } from "vitest";
import {
  allowedTypos,
  editDistance,
  matchesText,
  normalize,
  searchLibrary,
  wordScore,
  type SearchDoc,
} from "@/lib/library-search";

const docs: SearchDoc[] = [
  {
    id: "rent",
    topic: "other",
    href: "/learn/rent",
    title: { ar: "حقوق المستأجر في عقد الإيجار", en: "Tenant rights in rent contracts" },
    text: "الإخلاء وزيادة الأجرة والتزامات المالك",
  },
  {
    id: "labor",
    topic: "other",
    href: "/guides/fired",
    title: { ar: "الفصل التعسفي من العمل", en: "Unfair dismissal" },
    text: "مستحقات نهاية الخدمة والراتب",
  },
  {
    id: "check",
    topic: "other",
    href: "/guides/check",
    title: { ar: "الشيك الراجع", en: "Bounced check" },
    text: "شيك بدون رصيد ومهل التقديم",
  },
];

describe("Arabic normalization", () => {
  it("treats alef variants, ta marbuta and diacritics as the same", () => {
    expect(normalize("إيجار")).toBe(normalize("ايجار"));
    expect(normalize("مُستأجِر")).toBe(normalize("مستاجر"));
    expect(normalize("مدرسة")).toBe(normalize("مدرسه"));
    expect(normalize("على")).toBe(normalize("علي"));
  });

  it("converts Arabic-Indic digits", () => {
    expect(normalize("٢٠٢٦")).toBe("2026");
  });
});

describe("typo tolerance", () => {
  it("allows no typos in short words", () => {
    expect(allowedTypos("عقد")).toBe(0);
  });

  it("allows one typo in medium words and two in long words", () => {
    expect(allowedTypos("إيجار")).toBe(1);
    expect(allowedTypos("استلامات")).toBe(2);
  });

  it("matches a misspelled word within the allowance", () => {
    expect(wordScore("استلاء", "استلام")).toBeGreaterThan(0);
    expect(wordScore("تعسيفي", "تعسفي")).toBe(0.6);
  });

  it("does not match a short word with a typo", () => {
    expect(wordScore("عقو", "عقد")).toBe(0);
  });

  it("computes edit distance", () => {
    expect(editDistance("كتاب", "كتب")).toBe(1);
    expect(editDistance("abc", "abc")).toBe(0);
  });
});

describe("searchLibrary", () => {
  it("finds a word while it is still being typed", () => {
    const hits = searchLibrary(docs, "الفصل");
    expect(hits[0]?.doc.id).toBe("labor");
  });

  it("finds a misspelled search and ranks it first", () => {
    const hits = searchLibrary(docs, "تعسيفي");
    expect(hits[0]?.doc.id).toBe("labor");
  });

  it("finds a synonym: كراء → إيجار", () => {
    const hits = searchLibrary(docs, "كراء");
    expect(hits.map((h) => h.doc.id)).toContain("rent");
  });

  it("finds a legal phrase through its synonym: مستحقات نهاية الخدمة", () => {
    const hits = searchLibrary(docs, "end of service");
    expect(hits.map((h) => h.doc.id)).toContain("labor");
  });

  it("requires every query word to match", () => {
    expect(searchLibrary(docs, "شيك العمل")).toEqual([]);
  });

  it("returns nothing for an empty query", () => {
    expect(searchLibrary(docs, "   ")).toEqual([]);
  });

  it("ranks title matches above body matches", () => {
    const hits = searchLibrary(docs, "الشيك");
    expect(hits[0]?.doc.id).toBe("check");
  });
});

describe("matchesText (in-tab filters)", () => {
  it("matches with spelling variants and typos", () => {
    expect(matchesText("عقد الايجار السكني", "اجار")).toBe(true);
    expect(matchesText("عقد الإيجار", "استجار")).toBe(false);
  });

  it("is true for an empty query", () => {
    expect(matchesText("أي نص", "")).toBe(true);
  });
});
