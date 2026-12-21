/**
 * Legal Aid Concierge — deterministic bilingual NLU.
 *
 * Maps free text (Arabic MSA / English / mixed) onto tool calls and slots.
 * Pure functions only — no DOM, no network — mirroring the Phase 1 approach
 * in src/lib/assistant.ts (keyword tables + Arabic normalization), extended
 * with slot extraction (reference numbers, practice areas, templates,
 * cities) and a priority router.
 *
 * Matching rules (inherited from Phase 1, kept consistent):
 * - All input + keywords are normalized via normalizeText() first.
 * - Latin keywords match on word boundaries; Arabic keywords are stems —
 *   prefixes like ال/ب/و/لل attach directly in Arabic, so a stem of >= 3
 *   chars may match anywhere inside a token.
 */

import { getAssistantIntent, normalizeText, type AssistantIntentId } from "@/lib/assistant";
import {
  CITIES,
  CONTRACT_TEMPLATES,
  PRACTICE_AREAS,
  type CityEntry,
  type PracticeAreaEntry,
  type TemplateEntry,
} from "./catalog";
import type { ConciergeToolCall, DialogContext } from "./types";

/* ------------------------------------------------------------------ */
/* Reference extraction (case numbers, PAY- payment references)        */
/* ------------------------------------------------------------------ */

const PAY_RE = /\bpay[\s-]*([0-9]+(?:[\s-]*[0-9a-z]+)*)/i;

/** A "reference-ish" token: has letters AND digits, 6–40 chars (cuid/PAY). */
function isReferenceToken(token: string): boolean {
  if (token.length < 6 || token.length > 40) return false;
  if (!/^[a-z0-9][a-z0-9-]*$/i.test(token)) return false;
  const hasLetter = /[a-z]/i.test(token);
  const hasDigit = /\d/.test(token);
  return hasLetter && hasDigit;
}

/**
 * Extracts a case/booking reference from free text. Priority:
 * 1. An explicit PAY- payment reference (format: PAY-YYYYMMDD-XXXXXX).
 * 2. A reference introduced by a keyword (رقم الطلب / reference / …).
 * 3. A bare reference-ish token (a pasted cuid or PAY ref).
 * Phone numbers (digits only) never match — a reference must mix letters+digits.
 */
export function extractReference(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;

  // 1. Explicit PAY- reference (the payment message users receive).
  const pay = text.match(PAY_RE);
  if (pay) {
    const parts = pay[1].split(/[\s-]+/).filter(Boolean).map((p) => p.toUpperCase());
    if (parts.length > 0 && parts[0].length >= 4) return `PAY-${parts.join("-")}`;
  }

  const tokens = normalizeText(text).split(" ").filter(Boolean);

  // 2. Keyword-introduced reference: look at the few tokens after the keyword.
  const REF_KEYWORDS = ["رقم", "مرجع", "احاله", "reference", "ref", "id", "رقمه", "number", "no"];
  for (let i = 0; i < tokens.length; i++) {
    if (REF_KEYWORDS.includes(tokens[i])) {
      for (let j = i + 1; j <= Math.min(i + 3, tokens.length - 1); j++) {
        if (isReferenceToken(tokens[j])) return tokens[j].toUpperCase();
      }
    }
  }

  // 3. Bare pasted reference (a whole message that is just the number).
  if (tokens.length <= 3) {
    for (const t of tokens) {
      if (isReferenceToken(t)) return t.toUpperCase();
    }
  }

  return null;
}

/* ------------------------------------------------------------------ */
/* Catalog matching                                                    */
/* ------------------------------------------------------------------ */

function matchesKeyword(haystack: string, keyword: string): boolean {
  const nkw = normalizeText(keyword);
  if (!nkw) return false;
  const isLatin = /^[a-z0-9 ]+$/.test(nkw);
  if (isLatin) return haystack.includes(` ${nkw} `);
  if (nkw.length >= 3) return haystack.includes(nkw);
  return haystack.includes(` ${nkw} `) || haystack.includes(` ${nkw}`) || haystack.includes(`${nkw} `);
}

/** Longest-keyword match wins (more specific synonym beats generic stem). */
export function matchPracticeArea(raw: string): PracticeAreaEntry | null {
  const norm = ` ${normalizeText(raw)} `;
  let best: { entry: PracticeAreaEntry; len: number } | null = null;
  for (const area of PRACTICE_AREAS) {
    for (const kw of [...area.keywords.ar, ...area.keywords.en]) {
      if (matchesKeyword(norm, kw)) {
        const len = normalizeText(kw).length;
        if (!best || len > best.len) best = { entry: area, len };
      }
    }
  }
  return best?.entry ?? null;
}

export function matchTemplate(raw: string): TemplateEntry | null {
  const norm = ` ${normalizeText(raw)} `;
  let best: { entry: TemplateEntry; len: number } | null = null;
  for (const tpl of CONTRACT_TEMPLATES) {
    for (const kw of [...tpl.keywords.ar, ...tpl.keywords.en]) {
      if (matchesKeyword(norm, kw)) {
        const len = normalizeText(kw).length;
        if (!best || len > best.len) best = { entry: tpl, len };
      }
    }
  }
  return best?.entry ?? null;
}

export function matchCity(raw: string): CityEntry | null {
  const norm = ` ${normalizeText(raw)} `;
  for (const city of CITIES) {
    for (const kw of city.keywords) {
      if (matchesKeyword(norm, kw)) return city;
    }
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Verb classes                                                        */
/* ------------------------------------------------------------------ */

const TRACK_WORDS = [
  "تتبع", "متابعه", "وين وصل", "وش صار", "حاله", "حالة طلبي", "طلبى", "طلبي", "وين طلبي",
  "track", "status", "where is my", "my case", "my request", "my ticket", "my booking", "follow up",
];

const DRAFT_VERBS = ["صياغه", "صيغ", "انشئ", "أنشئ", "اكتب", "جهز", "اعمل لي", "سوي لي", "ولد", "نموذج", "قالب", "draft", "generate", "create", "make", "write", "template", "wizard", "form"];

const REVIEW_VERBS = ["راجع", "مراجعه", "حلل", "تحليل", "افحص", "فهم", "اقرا", "فحص", "review", "analyze", "analyse", "check", "understand", "explain"];

const BOOKING_VERBS = ["حجز", "موعد", "احجز", "book", "appointment", "schedule", "reserve"];

const MESSAGE_VERBS = ["محادثه", "محادثة", "مراسله", "رساله", "راسل", "تواصل", "اتصل", "message", "chat", "contact", "whatsapp"];

const QA_VERBS = ["اسال", "اسأل", "سؤال للمحام", "اطرح سؤال", "استفسار من محام", "ask a lawyer", "ask the lawyer", "post a question"];

const FREE_WORDS = ["مجاني", "مجانا", "ببلاش", "تطوعي", "بدون مقابل", "free", "pro bono", "probono", "volunteer lawyer"];

const CANCEL_WORDS = ["الغ", "الغاء", "تجاهل", "تخطي", "لا شكرا", "cancel", "never mind", "forget it", "skip"];

const CAPABILITY_WORDS = ["ماذا تستطيع", "ماذا تقدر", "وش تقدر", "ماذا يمكنك", "كيف تساعدني", "ما قدراتك", "what can you do", "your capabilities", "how can you help"];

function hasAny(normText: string, words: string[]): boolean {
  return words.some((w) => normText.includes(normalizeText(w)));
}

/* ------------------------------------------------------------------ */
/* The router                                                          */
/* ------------------------------------------------------------------ */

export type ConciergePlan =
  | { type: "tool"; toolCall: ConciergeToolCall }
  | { type: "need_reference" }
  | { type: "informational"; intent: AssistantIntentId }
  | { type: "capabilities" }
  | { type: "cancelled" }
  | { type: "fallback" };

/**
 * Priority pipeline (first match wins):
 * 1. A pending track_case slot + a reference in this message → execute.
 * 2. An explicit reference anywhere → track_case (pasting a number IS intent).
 * 3. Tracking words without a reference → ask for the number (slot).
 * 4. Drafting/review verbs + template (or generic document) → wizard.
 * 5. Booking / messaging / ask-a-lawyer verbs → contact_provider.
 * 6. Free (pro-bono) wording → the honest free channels (qa).
 * 7. Practice area / catalog browsing → filter_legal_services.
 * 8. Phase 1 informational intents (greeting, pricing, urgent, …).
 * 9. Fallback with capability suggestions.
 */
export function planTurn(raw: string, context: DialogContext): ConciergePlan {
  const norm = ` ${normalizeText(raw)} `;
  const reference = extractReference(raw);
  const area = matchPracticeArea(raw);
  const template = matchTemplate(raw);
  const city = matchCity(raw);

  // 1. Pending slot: the user is answering "what is your reference number?"
  if (context.pendingTool === "track_case") {
    if (reference) return { type: "tool", toolCall: { name: "track_case", args: { reference } } };
    if (hasAny(norm, CANCEL_WORDS)) return { type: "cancelled" };
    if (raw.trim().length <= 30 && isReferenceToken(normalizeText(raw).trim())) {
      return { type: "tool", toolCall: { name: "track_case", args: { reference: normalizeText(raw).trim().toUpperCase() } } };
    }
    // Anything longer/else falls through to normal routing below (the pending
    // slot is cleared by the engine when it leaves this branch).
  }

  // 2. A pasted/typed reference is a tracking intent on its own.
  if (reference) return { type: "tool", toolCall: { name: "track_case", args: { reference } } };

  // 3. Tracking words without a number → ask for the slot.
  if (hasAny(norm, TRACK_WORDS)) return { type: "need_reference" };

  // 4. Document wizards.
  const isDraft = hasAny(norm, DRAFT_VERBS);
  const isReview = hasAny(norm, REVIEW_VERBS);
  if ((isDraft || isReview) && template) {
    return {
      type: "tool",
      toolCall: { name: "open_document_wizard", args: { target: template.slug, mode: isDraft ? "draft" : "review" } },
    };
  }
  if (isReview) {
    // Generic "review/understand a document I have" → the intake analysis flow.
    return { type: "tool", toolCall: { name: "open_document_wizard", args: { target: "document_analysis", mode: "review" } } };
  }
  if (isDraft && !template) {
    // "I want to draft a contract" with no type → show the template gallery.
    return { type: "tool", toolCall: { name: "filter_legal_services", args: { kind: "templates", practiceArea: area?.id } } };
  }
  if (template) {
    // Bare template mention ("عقد عمل", "NDA") → drafting is the useful default.
    return { type: "tool", toolCall: { name: "open_document_wizard", args: { target: template.slug, mode: "draft" } } };
  }

  // 5. Provider contact.
  if (hasAny(norm, BOOKING_VERBS)) {
    return { type: "tool", toolCall: { name: "contact_provider", args: { channel: "booking", practiceArea: area?.id } } };
  }
  if (hasAny(norm, MESSAGE_VERBS)) {
    return { type: "tool", toolCall: { name: "contact_provider", args: { channel: "message", practiceArea: area?.id } } };
  }
  if (hasAny(norm, QA_VERBS)) {
    return { type: "tool", toolCall: { name: "contact_provider", args: { channel: "qa", practiceArea: area?.id } } };
  }

  // 6. Pro-bono / free help → the honest free channels (Q&A + library).
  if (hasAny(norm, FREE_WORDS)) {
    return { type: "tool", toolCall: { name: "contact_provider", args: { channel: "qa", practiceArea: area?.id } } };
  }

  // 7. Catalog browsing / practice-area hubs.
  const wantsLawyers = hasAny(norm, ["محامين", "محامي", "دليل المحامين", "lawyer", "lawyers", "attorney", "attorneys", "solicitor", "directory"]);
  const wantsTemplates = hasAny(norm, ["نماذج", "قوالب", "عقود جاهزه", "نماذج عقود", "templates", "forms"]);
  const wantsServices = hasAny(norm, ["خدمات", "الخدمات", "خدماتكم", "services"]);
  if (wantsServices) {
    return { type: "tool", toolCall: { name: "filter_legal_services", args: { kind: "services", practiceArea: area?.id } } };
  }
  if (wantsTemplates) {
    return { type: "tool", toolCall: { name: "filter_legal_services", args: { kind: "templates", practiceArea: area?.id } } };
  }
  if (wantsLawyers || (area && city)) {
    return { type: "tool", toolCall: { name: "filter_legal_services", args: { kind: "lawyers", practiceArea: area?.id, city: city?.id } } };
  }
  if (area) {
    // A practice area with no other signal → the area hub (lawyers + templates
    // + library) is the most useful single answer.
    return { type: "tool", toolCall: { name: "filter_legal_services", args: { kind: "lawyers", practiceArea: area.id, city: city?.id } } };
  }

  // 8. Capabilities question (before the Phase 1 informational table).
  if (hasAny(norm, CAPABILITY_WORDS)) return { type: "capabilities" };

  // 9. Phase 1 informational engine (greeting, pricing, urgent, whatIs, …).
  const intent = getAssistantIntent(raw);
  if (intent !== "fallback") return { type: "informational", intent };

  return { type: "fallback" };
}
