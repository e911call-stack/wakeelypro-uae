import { describe, it, expect } from "vitest";
import {
  normalizeText,
  getAssistantIntent,
  REPLIES,
  WELCOME_REPLY,
  QUICK_CHIPS,
} from "../src/lib/assistant";

describe("assistant normalizeText", () => {
  it("strips diacritics and unifies alef/teh-marbuta", () => {
    expect(normalizeText("مُحَامٍّ")).toBe("محام");
    expect(normalizeText("إنذار")).toBe("انذار");
    expect(normalizeText("مكتبة")).toBe("مكتبه");
  });

  it("lowercases latin and collapses whitespace", () => {
    expect(normalizeText("  HELLO   World ")).toBe("hello world");
  });
});

describe("assistant intent routing (Arabic)", () => {
  const cases: Array<[string, string]> = [
    // [input, expected intent]
    ["عندي عقد إيجار أريد فهمه", "document"],
    ["كيف أحلل وثيقتي؟", "document"],
    ["عندي عقدي وأخاف منه", "document"],
    ["أبحث عن محامي عمالي", "lawyer"],
    ["أريد التواصل مع المحامين", "lawyer"],
    ["كم أسعار الخدمات؟", "pricing"],
    ["هل الموقع مجاني؟", "pricing"],
    ["أنا مغترب وأريد بيع عقاري في الإمارات", "expat"],
    ["أنا أعمل في الخارج وأحتاج وكالة", "expat"],
    ["استلمت إنذاراً عدلياً ماذا أفعل", "urgent"],
    ["عندي مهلة أسبوع فقط", "urgent"],
    ["مرحبا", "greeting"],
    ["السلام عليكم", "greeting"],
    ["شكراً جزيلاً على المساعدة", "thanks"],
    ["ماذا يقدم لي هذا الموقع؟", "whatIs"],
    ["ما هي خدماتكم؟", "whatIs"],
  ];

  it.each(cases)("%s -> %s", (input, expected) => {
    expect(getAssistantIntent(input)).toBe(expected);
  });
});

describe("assistant intent routing (English)", () => {
  const cases: Array<[string, string]> = [
    ["I need to analyze my contract", "document"],
    ["can I upload a document?", "document"],
    ["I need a lawyer for my case", "lawyer"],
    ["how much does it cost?", "pricing"],
    ["I live abroad, can you help?", "expat"],
    ["I received a legal notice", "urgent"],
    ["hello there", "greeting"],
    ["thank you!", "thanks"],
    ["what is this site about?", "whatIs"],
  ];

  it.each(cases)("%s -> %s", (input, expected) => {
    expect(getAssistantIntent(input)).toBe(expected);
  });
});

describe("assistant intent safety", () => {
  it("does not route 'مخاطر العقد' to urgent (risk word belongs to document flow)", () => {
    expect(getAssistantIntent("ما هي مخاطر العقد؟")).toBe("document");
  });

  it("does not match english 'hey' inside 'they'", () => {
    expect(getAssistantIntent("they fired me without notice")).toBe("urgent"); // notice wins
    expect(getAssistantIntent("they will analyze my case")).toBe("document");
  });

  it("falls back for unrelated text", () => {
    expect(getAssistantIntent("الطقس جميل اليوم")).toBe("fallback");
    expect(getAssistantIntent("xyzzy")).toBe("fallback");
    expect(getAssistantIntent("")).toBe("fallback");
  });
});

describe("assistant reply integrity", () => {
  it("every intent has both locales and valid actions", () => {
    const ids = Object.keys(REPLIES);
    expect(ids.length).toBeGreaterThanOrEqual(10);
    for (const id of ids) {
      const r = REPLIES[id as keyof typeof REPLIES];
      expect(r.text.ar.length).toBeGreaterThan(20);
      expect(r.text.en.length).toBeGreaterThan(20);
      for (const a of r.actions) {
        expect(a.href.startsWith("/")).toBe(true);
        expect(a.label.ar.length).toBeGreaterThan(0);
        expect(a.label.en.length).toBeGreaterThan(0);
      }
    }
  });

  it("welcome reply exists and chips map to known intents", () => {
    expect(WELCOME_REPLY.actions.length).toBe(4);
    for (const chip of QUICK_CHIPS) {
      expect(Object.keys(REPLIES)).toContain(chip.id);
    }
  });
});
