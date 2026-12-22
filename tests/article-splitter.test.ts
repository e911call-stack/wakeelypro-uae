import { describe, it, expect } from "vitest";
import { splitLawText, normaliseDigits } from "../src/lib/legal-corpus/article-splitter";

// Synthetic fixtures: they test heading formats only, not legal content.

describe("splitLawText: English headings", () => {
  it("splits plain, parenthesised and suffixed article numbers", () => {
    const text = [
      "Preamble that must be ignored",
      "Article 1 - Scope",
      "This law applies to all matters.",
      "",
      "Article (2)",
      "Second body line.",
      "Article 9 bis",
      "Inserted article body.",
      "Article 9/3: Sub-rule",
      "Sub-rule body.",
    ].join("\n");
    const r = splitLawText(text);
    expect(r.articles.map((a) => a.articleNumber)).toEqual(["1", "2", "9 bis", "9/3"]);
    expect(r.articles[0].title).toBe("Scope");
    expect(r.articles[0].content).toBe("This law applies to all matters.");
    expect(r.articles[1].content).toBe("Second body line.");
    expect(r.articles[3].title).toBe("Sub-rule");
    expect(r.warnings.some((w) => w.includes("before the first article heading"))).toBe(true);
  });

  it("does not treat a mid-sentence reference as a heading", () => {
    const r = splitLawText("Article 1\nAs stated in Article 5 above, the rule applies.\nArticle 2\nBody.");
    expect(r.articles.map((a) => a.articleNumber)).toEqual(["1", "2"]);
    expect(r.articles[0].content).toContain("Article 5 above");
  });
});

describe("splitLawText: Arabic headings", () => {
  it("splits Arabic headings with Arabic-Indic digits and مكرر", () => {
    const text = [
      "المادة ١ - نطاق التطبيق",
      "يسري هذا القانون على جميع المسائل.",
      "المادة (٢)",
      "نص المادة الثانية.",
      "المادة 9 مكرر",
      "نص المادة المضافة.",
    ].join("\n");
    const r = splitLawText(text);
    expect(r.articles.map((a) => a.articleNumber)).toEqual(["1", "2", "9 bis"]);
    expect(r.articles[0].title).toBe("نطاق التطبيق");
    expect(r.articles[1].content).toBe("نص المادة الثانية.");
  });

  it("normaliseDigits converts Arabic-Indic and Persian digits", () => {
    expect(normaliseDigits("١٢٣")).toBe("123");
    expect(normaliseDigits("۴۵")).toBe("45");
  });
});

describe("splitLawText: warnings", () => {
  it("warns on duplicate article numbers", () => {
    const r = splitLawText("Article 1\nOne.\nArticle 1\nAgain.");
    expect(r.warnings.some((w) => w.includes("Article 1 appears 2 times"))).toBe(true);
  });

  it("warns on gaps in the numbering", () => {
    const r = splitLawText("Article 1\na\nArticle 2\nb\nArticle 5\nc");
    expect(r.warnings.some((w) => w.includes("Numbers missing from the sequence: 3, 4"))).toBe(true);
  });

  it("does not report gaps for suffixed numbers", () => {
    const r = splitLawText("Article 1\na\nArticle 1 bis\nb\nArticle 2\nc");
    expect(r.warnings.some((w) => w.includes("missing"))).toBe(false);
  });

  it("warns on empty bodies", () => {
    const r = splitLawText("Article 1\nArticle 2\nText.");
    expect(r.warnings.some((w) => w.includes("Article 1 has no body text"))).toBe(true);
  });

  it("warns when no headings are found", () => {
    const r = splitLawText("Just some text with no article headings.");
    expect(r.articles).toHaveLength(0);
    expect(r.warnings.some((w) => w.includes("No article headings"))).toBe(true);
  });

  it("handles Windows line endings and collapses extra blank lines", () => {
    const r = splitLawText("Article 1\r\nLine one.\r\n\r\n\r\n\r\nLine two.");
    expect(r.articles[0].content).toBe("Line one.\n\nLine two.");
  });
});

describe("splitLawText: Arabic ordinal headings (decree preambles)", () => {
  it("maps ordinal words to numbers, with or without hamza", () => {
    const text = [
      "المادة الأولى",
      "يُعمل بالقانون المرافق.",
      "المادة الثانية",
      "يُلغى كل حكم يخالف.",
      "المادة الحادية عشرة",
      "نص تجريبي.",
      "المادة (1)",
      "نص المادة الأولى من القانون.",
    ].join("\n");
    const r = splitLawText(text);
    expect(r.articles.map((a) => a.articleNumber)).toEqual(["1", "2", "11", "1"]);
    expect(r.articles[0].content).toBe("يُعمل بالقانون المرافق.");
  });

  it("does not treat an ordinal word in running text as a heading", () => {
    const r = splitLawText("المادة الأولى\nنص.\nتطبق أحكام المادة الثانية من هذا القانون.");
    expect(r.articles.map((a) => a.articleNumber)).toEqual(["1"]);
  });
});

describe("splitLawText: invisible directional marks", () => {
  it("still recognises headings with a right-to-left mark in front", () => {
    const r = splitLawText("\u200Fالمادة (140)\nنص الأولى.\n\u200Fالمادة (141)\nنص الثانية.");
    expect(r.articles.map((a) => a.articleNumber)).toEqual(["140", "141"]);
  });
});
