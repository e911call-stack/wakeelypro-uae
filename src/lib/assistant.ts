/**
 * Site assistant ("المساعد") — deterministic intent engine, Phase 1.
 *
 * Design goals:
 * - Pure & testable (no DOM, no network, no LLM): matches free text against
 *   bilingual keyword lists and returns canned guidance replies with actions.
 * - Zero cost & zero hallucination risk: the assistant is a RECEPTIONIST.
 *   It explains what the site offers and routes the visitor — it never
 *   gives legal advice. (LLM brain is a later phase; this file's interface
 *   is designed so a smarter brain can replace getAssistantIntent only.)
 * - Both locales are always returned; the UI picks one via the index.
 */

export type AssistantLocale = "ar" | "en";

export type Bilingual = Record<AssistantLocale, string>;

export type AssistantAction = {
  label: Bilingual;
  href: string;
};

export type AssistantReply = {
  text: Bilingual;
  actions: AssistantAction[];
};

export type AssistantIntentId =
  | "welcome"
  | "whatIs"
  | "question"
  | "document"
  | "lawyer"
  | "expat"
  | "pricing"
  | "urgent"
  | "greeting"
  | "thanks"
  | "fallback";

/* ------------------------------------------------------------------ */
/* Text normalization                                                  */
/* ------------------------------------------------------------------ */

/**
 * Normalizes Arabic + Latin input for matching:
 * - lowercases Latin
 * - strips Arabic diacritics (tashkeel) and tatweel
 * - unifies alef forms (أ إ آ -> ا), yeh (ى -> ي), teh marbuta (ة -> ه)
 * - drops punctuation and collapses whitespace
 */
export function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, "") // tashkeel + tatweel
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/* ------------------------------------------------------------------ */
/* Intent keyword tables (written in natural orthography; both sides   */
/* are normalized at match time)                                       */
/* ------------------------------------------------------------------ */

const INTENT_KEYWORDS: Array<{ id: AssistantIntentId; keywords: string[] }> = [
  {
    id: "greeting",
    keywords: ["مرحبا", "مرحبتين", "اهلا", "هلا", "السلام عليكم", "صباح الخير", "مساء الخير", "hi", "hello", "hey", "good morning", "good evening"],
  },
  {
    id: "thanks",
    keywords: ["شكرا", "متشكر", "يعطيك العافيه", "thanks", "thank you", "thx"],
  },
  {
    id: "urgent",
    keywords: ["عاجل", "مستعجل", "انذار", "مهله", "استدعاء", "تهديد", "urgent", "emergency", "deadline", "notice", "summons", "asap"],
  },
  {
    id: "pricing",
    keywords: ["سعر", "اسعار", "رسوم", "تكلفه", "مجاني", "مجانيه", "بكم", "price", "prices", "cost", "fees", "free", "pricing", "how much"],
  },
  {
    id: "expat",
    keywords: ["مغترب", "المغتربين", "الخارج", "مهجر", "بالخارج", " expat", "expats", "abroad", "overseas", "emigrant"],
  },
  {
    id: "lawyer",
    keywords: ["محام", "قانوني مرخص", "توثيق محام", "lawyer", "attorney", "solicitor", "legal advice"],
  },
  {
    id: "document",
    keywords: ["وثيق", "عقد", "عقود", "حلل", "تحليل", "ارفع", "رفع", "مستند", "ايجار", " مخالفه", "مخالفه مروريه", "upload", "document", "contract", "agreement", "lease", "analyze", "scan"],
  },
  {
    id: "question",
    keywords: ["سؤال", "اسئله", "اسأل", "استفسار", "اجابه", "جواب", "استشاره", "حقوقي", "question", "ask", "answer", "inquiry"],
  },
  {
    id: "whatIs",
    keywords: ["ماذا يقدم", "ما هذا الموقع", "عن الموقع", "تعريف", "خدماتكم", "خدمات الموقع", "ماذا تفعل", "ما الذي تفعله", "وش يقدم", "who are you", "what is this", "what does this site", "what can", "services", "about the site"],
  },
];

/* ------------------------------------------------------------------ */
/* Reusable actions                                                    */
/* ------------------------------------------------------------------ */

const A = {
  learn: { label: { ar: "المكتبة القانونية", en: "Legal Library" }, href: "/library" },
  intake: { label: { ar: "تحليل وثيقة", en: "Analyze a document" }, href: "/intake" },
  lawyers: { label: { ar: "دليل المحامين", en: "Lawyer directory" }, href: "/lawyers" },
  findLawyer: { label: { ar: "اعثر على محامٍ", en: "Find a lawyer" }, href: "/find-lawyer" },
  expats: { label: { ar: "خدمات المغتربين", en: "Expat services" }, href: "/expats" },
  pricing: { label: { ar: "الأسعار", en: "Pricing" }, href: "/pricing" },
  ask: { label: { ar: "اطرح سؤالك للمحامين", en: "Ask the lawyers" }, href: "/questions/ask" },
} satisfies Record<string, AssistantAction>;

/* ------------------------------------------------------------------ */
/* Canned replies                                                      */
/* ------------------------------------------------------------------ */

export const WELCOME_REPLY: AssistantReply = {
  text: {
    ar: "أهلاً بك في ويكيلي! أنا المساعد — دوري أن أشرح لك باختصار ما يمكن أن يقدمه لك الموقع، وأوصلك إلى الخدمة المناسبة بأسرع طريق.\nبإيجاز: هنا تجد إجابات قانونية واضحة (المكتبة)، تحليل وثائقك بالذكاء الاصطناعي مع مراجعة محامين، ودليل محامين إماراتيين مرخّصين — إضافة إلى خدمات خاصة بالمغتربين.\nكيف أساعدك؟ اختر من الاختصارات بالأسفل أو اكتب سؤالك بحرية.",
    en: "Welcome to WakeelyPro! I'm the assistant — my job is to briefly explain what this site can do for you and take you to the right place.\nIn a nutshell: clear legal answers (the Library), AI analysis of your documents reviewed by lawyers, and a directory of licensed UAE lawyers — plus special services for expats.\nHow can I help? Pick a shortcut below or just type freely.",
  },
  actions: [A.learn, A.intake, A.lawyers, A.expats],
};

export const REPLIES: Record<AssistantIntentId, AssistantReply> = {
  welcome: WELCOME_REPLY,
  whatIs: {
    text: {
      ar: "ويكيلي منصة إماراتية تجعل القانون مفهوماً للجميع، وهذه خدماتها الأساسية:\n1) المكتبة القانونية — إجابات واضحة مبنية على القانون الإماراتي.\n2) تحليل الوثائق — ارفع عقدك أو إنذارك لفهم حقوقك والتزاماتك والمخاطر (تحليل مولّد بالذكاء الاصطناعي ولا يراجعه محامٍ).\n3) دليل المحامين المرخصين — تصفّح الدليل المجاني واختر بنفسك.\n4) خدمات المغتربين — أنجز معاملاتك في الإمارات وأنت في أي مكان بالعالم.\nالأساسيات مجانية — اختر ما يناسبك من الأزرار بالأسفل.",
      en: "WakeelyPro is a UAE platform that makes the law understandable for everyone. Its core services:\n1) Legal Library — clear answers grounded in UAE law.\n2) Document analysis — upload your contract or notice to understand rights, obligations and risks (AI-generated, not reviewed by a lawyer).\n3) Directory of licensed lawyers — browse the free directory and choose for yourself.\n4) Expat services — handle your UAE matters from anywhere in the world.\nThe basics are free — pick what suits you from the buttons below.",
    },
    actions: [A.learn, A.intake, A.lawyers, A.expats],
  },
  question: {
    text: {
      ar: "حسب حاجتك، لديك طريقان:\n• للإجابة الفورية المجانية: ابحث في المكتبة القانونية.\n• لسؤالك الخاص: اطرح سؤالك في قسم الأسئلة والأجوبة لتحصل على إجابة مولّدة بالذكاء الاصطناعي لأغراض التوعية القانونية العامة (لا يراجعها محامٍ).",
      en: "You have two options, depending on what you need:\n• For an instant free answer: search the Legal Library.\n• For your own question: post it in the Q&A section to get an AI-generated answer for general legal education (not reviewed by a lawyer).",
    },
    actions: [A.learn, A.ask],
  },
  document: {
    text: {
      ar: "يمكنك رفع وثيقتك (عقد إيجار، عقد عمل، مخالفة مرورية، أو أي وثيقة أخرى) وسيقوم النظام بتحليلها وفق القانون الإماراتي: حقوقك والتزاماتك والمخاطر ودرجة حاجتك لمحامٍ — ثم يخضع التحليل لمراجعة محامٍ قبل اعتماده.",
      en: "Upload your document (rental contract, employment contract, traffic violation, or anything else) and the system will analyze it under UAE law: your rights, obligations, risks, and how much you need a lawyer — the analysis is then reviewed by a lawyer.",
    },
    actions: [A.intake, A.pricing],
  },
  lawyer: {
    text: {
      ar: "في دليل المحامين تجد محامين إماراتيين مرخّصين وموثقين، ويمكنك التصفية حسب التخصص (عمالي، عقاري، أحوال شخصية، جزائي…) والاطلاع على التقييمات والتواصل مباشرة. وإذا لم تعرف أي تخصص يناسب قضيتك، استخدم صفحة (اعثر على محامٍ).",
      en: "In the lawyer directory you'll find verified licensed UAE lawyers. Filter by specialty (labor, real estate, family, criminal…), read reviews, and contact them directly. If you're not sure which specialty fits your case, use the (Find a lawyer) page.",
    },
    actions: [A.lawyers, A.findLawyer],
  },
  expat: {
    text: {
      ar: "قسم خدمات المغتربين مخصص للإماراتيين والمقيمين في الخارج: بيع عقار، إصدار وكالة رسمية، حصر إرث، تأسيس شركة، تصديق مستندات — مع شرح واضح لكل خطوة: ما يمكن إنجازه عن بُعد وما يتطلب حضوراً.",
      en: "The expat services section is for UAEs and residents abroad: selling property, issuing an official POA, opening an estate, forming a company, certifying documents — with a clear explanation of what can be done remotely and what requires your presence.",
    },
    actions: [A.expats],
  },
  pricing: {
    text: {
      ar: "الأساسيات مجانية: تصفح المكتبة القانونية والأسئلة الشائعة دون أي رسوم. أما تفاصيل الخدمات المدفوعة والباقات فتجدها في صفحة الأسعار.",
      en: "The basics are free: browse the Legal Library and popular questions at no charge. Paid services and plans are detailed on the pricing page.",
    },
    actions: [A.pricing, A.learn],
  },
  urgent: {
    text: {
      ar: "إذا وصلت مهلة أو إنذار عدلي، فالأهم: لا تتجاهله ولا تنتظر انتهاء المدة. أسرع خطوتين:\n• ارفع الوثيقة الآن لفهم موقعك القانوني في دقائق.\n• تواصل مباشرة مع محامٍ مرخّص لمراجعة حالتك.",
      en: "If you received a deadline or a legal notice, the most important thing: do not ignore it and don't wait for the deadline. Two fastest steps:\n• Upload the document now to understand your legal position in minutes.\n• Contact a licensed lawyer directly to review your case.",
    },
    actions: [A.intake, A.lawyers],
  },
  greeting: {
    text: {
      ar: "أهلاً وسهلاً بك! يسعدني مساعدتك. يمكنك اختيار أحد الاختصارات بالأسفل أو الكتابة بحرية — مثل: (عندي عقد أريد فهمه) أو (أبحث عن محامٍ عمالي) أو (أنا مغترب).",
      en: "Hello and welcome! Happy to help. Pick a shortcut below or type freely — e.g. (I have a contract I don't understand), (I need a labor lawyer), or (I live abroad).",
    },
    actions: [A.learn, A.intake, A.lawyers],
  },
  thanks: {
    text: {
      ar: "على الرحب والسعة! أنا هنا متى احتجت — أتمنى لك تجربة مفيدة في ويكيلي.",
      en: "You're most welcome! I'm here whenever you need — enjoy your WakeelyPro experience.",
    },
    actions: [A.learn],
  },
  fallback: {
    text: {
      ar: "لم أفهم القصد تماماً، لكن يمكنني مساعدتك في:\n• الإجابة عن أسئلتك القانونية من المكتبة\n• تحليل وثيقة تخصك\n• إيجاد محامٍ مناسب لقضيتك\n• خدمات المغتربين والأسعار\nجرّب إعادة الصياغة بكلمات أخرى، أو اختر من الأزرار بالأسفل.",
      en: "I didn't quite catch that, but I can help you with:\n• Answering legal questions from the Library\n• Analyzing a document\n• Finding the right lawyer for your case\n• Expat services and pricing\nTry rephrasing, or pick from the buttons below.",
    },
    actions: [A.learn, A.intake, A.lawyers, A.expats],
  },
};

/* ------------------------------------------------------------------ */
/* Quick chips (shown above the input box)                             */
/* ------------------------------------------------------------------ */

export const QUICK_CHIPS: Array<{ id: AssistantIntentId; label: Bilingual }> = [
  { id: "whatIs", label: { ar: "ماذا يقدم الموقع؟", en: "What does the site offer?" } },
  { id: "question", label: { ar: "عندي سؤال قانوني", en: "I have a legal question" } },
  { id: "document", label: { ar: "أريد تحليل وثيقة", en: "Analyze a document" } },
  { id: "lawyer", label: { ar: "أبحث عن محامٍ", en: "Find a lawyer" } },
  { id: "expat", label: { ar: "أنا مغترب", en: "I live abroad" } },
  { id: "pricing", label: { ar: "كم الأسعار؟", en: "Pricing" } },
  { id: "urgent", label: { ar: "مشكلة عاجلة", en: "Urgent matter" } },
];

/* ------------------------------------------------------------------ */
/* Voice / speech helpers (pure & testable)                            */
/*                                                                      */
/* The browser TTS/STT APIs are notoriously inconsistent: getVoices()  */
/* returns legacy robotic voices first on many machines, long          */
/* utterances start late and get cut off, and Arabic recognition       */
/* locales vary by browser/region. These helpers encapsulate the       */
/* workarounds so the component stays readable.                        */
/* ------------------------------------------------------------------ */

export type VoiceCandidate = {
  name?: string;
  lang?: string;
  voiceURI?: string;
  localService?: boolean;
};

/**
 * Known FEMALE speech voices (browser/OS catalogs). The concierge persona is a
 * female assistant, so these get a strong bonus during ranking.
 * Mixed deliberately: Arabic (Salma, Hoda, Zariyah…), macOS/Windows English
 * voices, and the "Google العربية" network voice (ar-XA, female).
 */
const FEMALE_VOICE_TOKENS = new Set([
  // Arabic (Microsoft/Google catalogs)
  "salma", "zariyah", "hoda", "laila", "leila", "amina", "sana", "fatima", "zeina",
  "iman", "ghada", "hala", "sara", "sarah", "rana", "maryam", "amany", "العربية",
  // English (Microsoft/macos/Google catalogs)
  "samantha", "susan", "serena", "zira", "jenny", "aria", "michelle", "ana", "catherine",
  "kate", "linda", "heather", "karen", "moira", "tessa", "fiona", "zoe", "ava", "emma",
  "victoria", "joanna", "kendra", "kimberly", "salli", "nicole", "amy", "lucy", "libby",
  "sonia", "natasha", "female",
]);

/**
 * Known MALE speech voices. Heavily penalized — on many Windows machines the
 * ONLY installed Arabic voice is Microsoft Naayf (male, robotic), which is
 * exactly the voice users reported as "very robotic".
 */
const MALE_VOICE_TOKENS = new Set([
  // Arabic
  "naayf", "hamed", "hamid", "majed", "maged", "taim", "tarik", "tariq", "abdullah",
  "faisal", "omar", "mohammed",
  // English (Windows/macOS/Chrome catalogs)
  "david", "mark", "james", "ryan", "eric", "guy", "alex", "daniel", "fred", "ralph",
  "tom", "aaron", "arthur", "gordon", "rishi", "reed", "rocko", "junior", "eddy",
  "george", "william", "liam", "theo", "brandon", "christopher", "christoph", "miguel",
  "antoni", "carl", "male",
]);

/** Splits a voice name into comparable lowercase word tokens. */
function nameTokens(name: string): string[] {
  return name
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/**
 * Scores a TTS voice for the given locale. Higher = better quality.
 * Returns -1 for voices that do not match the locale at all.
 */
export function scoreVoice(v: VoiceCandidate, locale: AssistantLocale): number {
  const lang = (v.lang ?? "").toLowerCase();
  const name = (v.name ?? "").toLowerCase();
  const prefix = locale === "ar" ? "ar" : "en";
  if (!lang.startsWith(prefix)) return -1;

  let score = 0;
  // UAE Arabic is the best regional fit for this site.
  if (locale === "ar" && lang.startsWith("ar-ae")) score += 30;
  // Modern neural/natural voices sound human (Edge "Natural", Azure Neural…).
  if (/natural|neural/.test(name)) score += 50;
  // Google voices (Chrome) are decent quality.
  if (name.includes("google")) score += 40;
  if (/premium|enhanced|wavenet|journey|studio/.test(name)) score += 25;
  // Legacy robotic engines get pushed to the bottom.
  if (/espeak|compact|pico/.test(name)) score -= 45;
  // Cloud voices usually beat legacy locally-installed SAPI voices.
  if (v.localService === false) score += 15;
  // Gender: the concierge persona is a female assistant. Known female
  // catalogs win; known male voices (often the only installed Arabic voice,
  // e.g. Microsoft Naayf) are pushed below every female alternative.
  const tokens = nameTokens(name);
  if (tokens.some((t) => FEMALE_VOICE_TOKENS.has(t))) score += 35;
  if (tokens.some((t) => MALE_VOICE_TOKENS.has(t))) score -= 35;
  return score;
}

/** Best voice first; drops voices that don't match the locale. */
export function rankVoices<T extends VoiceCandidate>(
  voices: readonly T[],
  locale: AssistantLocale,
): T[] {
  return voices
    .map((v) => ({ v, s: scoreVoice(v, locale) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => b.s - a.s)
    .map((x) => x.v);
}

/**
 * Picks the voice to speak with: the user's saved choice when it is still
 * valid for this locale, otherwise the highest-ranked voice, else null
 * (the browser default will be used as a last resort).
 */
export function pickVoice<T extends VoiceCandidate>(
  voices: readonly T[],
  locale: AssistantLocale,
  preferredURI?: string,
): T | null {
  const ranked = rankVoices(voices, locale);
  if (preferredURI) {
    const found = ranked.find((v) => v.voiceURI === preferredURI);
    if (found) return found;
  }
  return ranked[0] ?? null;
}

/**
 * Splits text into short sentence-based chunks so speech starts almost
 * instantly (the first chunk plays while later ones synthesize) and
 * avoids the Chrome bug where long utterances stall or cut off.
 * Deliberately avoids lookbehind regex (Safari < 16.4 support).
 */
const SENTENCE_RE = /[^.!?؟؛،:…]+[.!?؟؛،:…]*\s*/gu;

export function chunkSpeechText(text: string, maxLen = 180): string[] {
  const flat = text.replace(/\s*\n+\s*/g, " ").replace(/\s+/g, " ").trim();
  if (!flat) return [];

  const pieces = flat.match(SENTENCE_RE) ?? [];
  const chunks: string[] = [];
  let cur = "";

  for (const raw of pieces) {
    const part = raw.trim();
    if (!part) continue;
    const candidate = cur ? cur + " " + part : part;
    if (candidate.length <= maxLen) {
      cur = candidate;
      continue;
    }
    if (cur) chunks.push(cur);
    if (part.length <= maxLen) {
      cur = part;
      continue;
    }
    // Hard-split an over-long sentence on spaces.
    let rest = part;
    while (rest.length > maxLen) {
      let cut = rest.lastIndexOf(" ", maxLen);
      if (cut < Math.floor(maxLen / 2)) cut = maxLen;
      chunks.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    cur = rest;
  }
  if (cur) chunks.push(cur);
  return chunks;
}

/**
 * Arabic recognition locales vary by browser/region: Chrome may reject
 * ar-AE on some setups, so we retry down the chain before giving up.
 */
export const SR_LANG_CHAINS: Record<AssistantLocale, string[]> = {
  ar: ["ar-AE", "ar-SA", "ar"],
  en: ["en-US", "en-GB"],
};

/* ------------------------------------------------------------------ */
/* Matching                                                            */
/* ------------------------------------------------------------------ */

/**
 * Maps free user text to an intent id. Order matters: greetings/social
 * first, then urgency and pricing (users asking "how much for X" want
 * pricing, not the X flow), then the service intents.
 *
 * Matching rules:
 * - Latin keywords always match on word boundaries ("hey" must not hit
 *   inside "they").
 * - Arabic keywords are stems: prefixes like ال/ب/و/لل attach directly in
 *   Arabic (المحامين contains محام), so a stem of >= 3 chars may match
 *   anywhere inside a token; shorter stems need boundaries.
 */
export function getAssistantIntent(rawInput: string): AssistantIntentId {
  const norm = " " + normalizeText(rawInput) + " ";
  if (!norm.trim()) return "fallback";

  for (const { id, keywords } of INTENT_KEYWORDS) {
    for (const kw of keywords) {
      const nkw = normalizeText(kw);
      if (!nkw) continue;
      const isLatin = /^[a-z0-9 ]+$/.test(nkw);
      if (isLatin) {
        if (norm.includes(" " + nkw + " ")) return id;
      } else if (norm.includes(nkw)) {
        if (nkw.length >= 3) return id;
        if (
          norm.includes(" " + nkw + " ") ||
          norm.includes(" " + nkw) ||
          norm.includes(nkw + " ")
        ) {
          return id;
        }
      }
    }
  }
  return "fallback";
}
