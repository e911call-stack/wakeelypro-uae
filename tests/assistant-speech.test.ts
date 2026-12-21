import { describe, it, expect } from "vitest";
import {
  chunkSpeechText,
  pickVoice,
  rankVoices,
  scoreVoice,
  SR_LANG_CHAINS,
  type VoiceCandidate,
} from "../src/lib/assistant";

describe("chunkSpeechText", () => {
  it("returns empty array for empty input", () => {
    expect(chunkSpeechText("")).toEqual([]);
    expect(chunkSpeechText("   \n  ")).toEqual([]);
  });

  it("returns a single chunk for short text", () => {
    expect(chunkSpeechText("أهلاً بك!")).toEqual(["أهلاً بك!"]);
  });

  it("never exceeds maxLen and preserves all words", () => {
    const long =
      "ويكيلي منصة إماراتية تجعل القانون مفهوماً للجميع، وهذه خدماتها الأساسية: المكتبة القانونية، تحليل الوثائق بالذكاء الاصطناعي مع مراجعة محامين، ودليل محامين إماراتيين مرخصين، إضافة إلى خدمات خاصة بالمغتربين حول العالم.";
    const chunks = chunkSpeechText(long, 60);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(60);
    const rejoined = chunks.join(" ").replace(/\s+/g, " ").trim();
    const original = long.replace(/\s+/g, " ").trim();
    expect(rejoined).toBe(original);
  });

  it("splits on Arabic sentence enders without lookbehind", () => {
    const s = "الأول هنا. الثاني هناك؟ الثالث!";
    const chunks = chunkSpeechText(s, 12);
    expect(chunks.length).toBeGreaterThanOrEqual(3);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(12);
  });

  it("hard-splits sentences without punctuation", () => {
    const s = "كلمة كلمة كلمة كلمة كلمة كلمة كلمة كلمة كلمة كلمة كلمة كلمة كلمة كلمة كلمة";
    const chunks = chunkSpeechText(s, 20);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(20);
    expect(chunks.length).toBeGreaterThan(1);
  });

  it("collapses newlines before chunking", () => {
    const chunks = chunkSpeechText("سطر أول\nسطر ثانٍ", 100);
    expect(chunks).toEqual(["سطر أول سطر ثانٍ"]);
  });
});

const v = (name: string, lang: string, localService?: boolean): VoiceCandidate & { voiceURI: string } =>
  ({ name, lang, voiceURI: `${lang}-${name}`, localService });

describe("scoreVoice", () => {
  it("rejects voices outside the locale", () => {
    expect(scoreVoice(v("English", "en-US"), "ar")).toBe(-1);
    expect(scoreVoice(v("حامد", "ar-AE"), "en")).toBe(-1);
  });

  it("ranks natural/neural voices far above legacy ones", () => {
    const natural = scoreVoice(v("Microsoft Salma Online (Natural)", "ar-EG", false), "ar");
    const legacy = scoreVoice(v("Microsoft Salma", "ar-EG", true), "ar");
    expect(natural).toBeGreaterThan(legacy);
  });

  it("prefers UAE Arabic over other regions", () => {
    const jo = scoreVoice(v("Voice", "ar-AE"), "ar");
    const sa = scoreVoice(v("Voice", "ar-SA"), "ar");
    expect(jo).toBeGreaterThan(sa);
  });

  it("heavily penalizes eSpeak/compact robotic engines", () => {
    const robotic = scoreVoice(v("eSpeak Arabic", "ar", true), "ar");
    const plain = scoreVoice(v("Arabic Voice", "ar", true), "ar");
    expect(robotic).toBeLessThan(plain);
  });

  it("gives Google voices a quality bonus", () => {
    const google = scoreVoice(v("Google العربية", "ar", false), "ar");
    const plain = scoreVoice(v("Arabic", "ar", false), "ar");
    expect(google).toBeGreaterThan(plain);
  });
});

describe("gender-aware voice ranking (female persona)", () => {
  it("prefers a female natural voice over an equivalent male one", () => {
    const female = scoreVoice(
      v("Microsoft Salma Online (Natural) - Arabic (Egypt)", "ar-EG", false),
      "ar",
    );
    const male = scoreVoice(
      v("Microsoft Naayf Online (Natural) - Arabic (Saudi Arabia)", "ar-SA", false),
      "ar",
    );
    expect(female).toBeGreaterThan(male);
  });

  it("orders a female legacy voice above a male one in rankVoices", () => {
    const ranked = rankVoices(
      [v("Microsoft Naayf", "ar-SA", true), v("Microsoft Hoda", "ar-EG", true)],
      "ar",
    );
    expect(ranked[0]?.name).toBe("Microsoft Hoda");
  });

  it("drops a male legacy voice that scores below zero (only natural males survive)", () => {
    // ar + no regional bonus + male penalty → below zero → not even listed.
    const dropped = rankVoices([v("Microsoft Naayf", "ar", true)], "ar");
    expect(dropped).toHaveLength(0);
    // A natural male voice stays choosable — Edge users whose only Arabic
    // voice is Naayf (Natural) can still select it in the picker.
    const kept = rankVoices([v("Microsoft Naayf Online (Natural)", "ar-SA", false)], "ar");
    expect(kept).toHaveLength(1);
  });

  it("penalizes English male voices below female ones", () => {
    const female = scoreVoice(v("Google UK English Female", "en-GB", false), "en");
    const male = scoreVoice(v("Google UK English Male", "en-GB", false), "en");
    expect(female).toBeGreaterThan(male);
    expect(pickVoice([v("Google UK English Male", "en-GB", false), v("Samantha", "en-US", true)], "en")?.name).toBe("Samantha");
  });
});

describe("rankVoices", () => {
  it("drops non-matching voices, orders best first, and filters out robotic engines entirely", () => {
    const voices = [
      v("eSpeak Arabic", "ar", true),
      v("Microsoft Salma", "ar-AE", true),
      v("Microsoft Salma Online (Natural)", "ar-AE", false),
      v("English US", "en-US"),
    ];
    const ranked = rankVoices(voices, "ar");
    // eSpeak scores below zero and is dropped on purpose: if the only
    // Arabic voice is robotic, the UI shows guidance instead of using it.
    expect(ranked).toHaveLength(2);
    expect(ranked[0].name).toBe("Microsoft Salma Online (Natural)");
    expect(ranked[1].name).toBe("Microsoft Salma");
    expect(ranked.map((x) => x.name)).not.toContain("eSpeak Arabic");
  });
});

describe("pickVoice", () => {
  const voices = [
    v("Microsoft Salma", "ar-AE", true),
    v("Microsoft Salma Online (Natural)", "ar-AE", false),
  ];

  it("honors a saved voice URI when still valid for the locale", () => {
    const picked = pickVoice(voices, "ar", "ar-AE-Microsoft Salma");
    expect(picked?.name).toBe("Microsoft Salma");
  });

  it("falls back to the best-ranked voice when the saved URI is invalid", () => {
    const picked = pickVoice(voices, "ar", "gone-uri");
    expect(picked?.name).toBe("Microsoft Salma Online (Natural)");
  });

  it("returns null when nothing matches", () => {
    expect(pickVoice([v("English", "en-US")], "ar")).toBeNull();
  });
});

describe("SR_LANG_CHAINS", () => {
  it("falls back from ar-AE through wider Arabic locales", () => {
    expect(SR_LANG_CHAINS.ar[0]).toBe("ar-AE");
    expect(SR_LANG_CHAINS.ar.length).toBeGreaterThanOrEqual(3);
    expect(SR_LANG_CHAINS.en[0]).toBe("en-US");
  });
});
