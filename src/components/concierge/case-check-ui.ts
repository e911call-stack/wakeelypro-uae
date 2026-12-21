/**
 * "Check my case" — pure UI helpers for the concierge panel (no React, no I/O).
 *
 * The panel calls these to decide what a message means while a case check is
 * running, which buttons to show, how to read an edit command, and how to turn
 * the analysis into readable text.
 */

import { CATEGORIES, type CaseCategory, type CaseState } from "@/lib/case-check/flow";
import type { CaseAnalysis } from "@/lib/case-check/analyze";
import { CASE_DISCLAIMER } from "@/lib/case-check/flow";

export type Locale = "ar" | "en";

export type CaseAction =
  | { type: "category"; value: CaseCategory }
  | { type: "confirm" }
  | { type: "analyze" }
  | { type: "cancel" };

export interface CaseOption {
  label: { ar: string; en: string };
  action: CaseAction;
}

const TRIGGER = /افحص\s*قضيتي|فحص\s*قضيتي|check\s+my\s+case/i;

/** True when a typed message asks to start the case check. */
export function isCaseTrigger(text: string): boolean {
  return TRIGGER.test(text.trim());
}

export const CATEGORY_LABELS: Record<CaseCategory, { ar: string; en: string; keywords: string[] }> = {
  tenancy: { ar: "الإيجار والسكن", en: "Tenancy & housing", keywords: ["إيجار", "ايجار", "سكن", "مستأجر", "مالك", "tenan", "rent", "hous", "landlord"] },
  consumer: { ar: "حماية المستهلك", en: "Consumer protection", keywords: ["مستهلك", "بائع", "سلعة", "منتج", "ضمان", "consum", "seller", "product", "warranty"] },
  employment: { ar: "العمل والعمال", en: "Employment & labour", keywords: ["عمل", "عامل", "راتب", "أجر", "استقالة", "employ", "labo", "salary", "wage", "resign"] },
};

/** Reads a typed category name ("tenancy", "الإيجار", …) into a category. */
export function matchCategory(text: string): CaseCategory | null {
  const t = text.trim().toLowerCase();
  if (!t) return null;
  for (const c of CATEGORIES) {
    if (t === c) return c;
    const { ar, en, keywords } = CATEGORY_LABELS[c];
    if (t.includes(ar.toLowerCase()) || t.includes(en.toLowerCase())) return c;
    if (keywords.some((k) => t.includes(k.toLowerCase()))) return c;
  }
  return null;
}

/** Buttons to show while a case check is running. */
export function caseOptions(state: CaseState | null): CaseOption[] {
  if (!state) return [];
  const cancel: CaseOption = { label: { ar: "إلغاء الفحص", en: "Cancel check" }, action: { type: "cancel" } };
  if (state.stage === "category") {
    return [
      ...CATEGORIES.map((c) => ({
        label: { ar: CATEGORY_LABELS[c].ar, en: CATEGORY_LABELS[c].en },
        action: { type: "category" as const, value: c },
      })),
      cancel,
    ];
  }
  if (state.stage === "summary") {
    return [
      { label: { ar: "تأكيد وتحليل", en: "Confirm and analyse" }, action: { type: "confirm" } },
      cancel,
    ];
  }
  if (state.stage === "confirmed") {
    return [{ label: { ar: "تحليل الآن", en: "Analyse now" }, action: { type: "analyze" } }, cancel];
  }
  return [cancel];
}

/**
 * Reads an edit command typed in the summary stage: "2: new answer" or
 * "2 - new answer" (number = position in the summary list, 1-based).
 */
export function parseEditCommand(text: string): { index: number; value: string } | null {
  const m = text.trim().match(/^(\d{1,2})\s*[:：\-–]\s*(.+)$/s);
  if (!m) return null;
  const index = Number(m[1]);
  if (!Number.isInteger(index) || index < 1) return null;
  const value = m[2].trim();
  return value ? { index, value } : null;
}

/** The bot's summary message: numbered answers the user can correct. */
export function formatSummary(lines: Array<{ label: string; value: string }>, locale: Locale): string {
  const head =
    locale === "ar"
      ? "هذا ملخص ما قلته. لتعديل بند اكتب رقمه ثم نقطتين والتعديل، مثلاً «2: …». عند الانتهاء اضغط «تأكيد وتحليل»."
      : "Here is what you told me. To change an item, type its number, a colon and the change, e.g. “2: …”. When done, press “Confirm and analyse”.";
  const body = lines
    .map((l, i) => `${i + 1}. ${l.label}\n   ${l.value || "—"}`)
    .join("\n");
  return `${head}\n\n${body}`;
}

/** Turns the analysis into the bot's readable reply. */
export function formatAnalysis(analysis: CaseAnalysis, locale: Locale): string {
  const ar = locale === "ar";
  if (analysis.status === "no_sources") {
    return ar
      ? "لم أجد نصاً قانونياً موثقاً في مكتبتنا يرتبط بوقائع قضيتك، لذلك لن أقترح تكييفاً قانونياً. أنصحك بالتحدث إلى محامٍ مرخّص."
      : "I could not find a verified legal text in our library that matches your facts, so I will not suggest a legal classification. I recommend speaking with a licensed lawyer.";
  }
  if (analysis.status === "unavailable") {
    return ar
      ? "التحليل غير متاح الآن. يمكنك المحاولة لاحقاً، أو التحدث إلى محامٍ مرخّص."
      : "Analysis is not available right now. Please try again later, or speak with a licensed lawyer.";
  }

  const lines: string[] = [];
  if (analysis.issues.length === 0) {
    lines.push(
      ar
        ? "لم تظهر مسألة قانونية مدعومة بنص موثق من وقائعك. هذا لا يعني أنه لا توجد مشكلة، لذلك راجع محامياً."
        : "No legal issue supported by a verified text appeared from your facts. This does not mean there is no problem, so please speak with a lawyer.",
    );
  } else {
    lines.push(ar ? "مسائل قانونية محتملة (تحتاج إلى تحقق):" : "Possible legal issues (need verification):");
    analysis.issues.forEach((issue, i) => {
      const cites = issue.citations
        .map((c) => `${c.lawName}${c.articleNumber ? `، ${c.articleNumber}` : ""}${c.status !== "in_force" ? (ar ? " (تحقق من سريانه)" : " (check it is in force)") : ""}`)
        .join(ar ? " ؛ " : "; ");
      lines.push(`${i + 1}. ${issue.statement}\n   ${ar ? "المصدر" : "Source"}: ${cites}`);
    });
  }

  if (analysis.gaps.length) {
    lines.push(
      (ar ? "معلومات ناقصة أو تحتاج إلى تحقق:\n" : "Missing or unclear information:\n") +
        analysis.gaps.map((g) => `• ${g}`).join("\n"),
    );
  }
  if (analysis.droppedCount > 0) {
    lines.push(
      ar
        ? `استبعدت ${analysis.droppedCount} نقطة لأنها لم ترتبط بنص موثق.`
        : `I left out ${analysis.droppedCount} point(s) because they were not tied to a verified text.`,
    );
  }
  lines.push(CASE_DISCLAIMER[ar ? "ar" : "en"]);
  return lines.join("\n\n");
}

export function caseIntro(locale: Locale): string {
  return locale === "ar"
    ? "سأساعدك على فحص قضيتك خطوة بخطوة. أولاً اختر المجال: الإيجار والسكن، أو حماية المستهلك، أو العمل والعمال."
    : "I will help you check your case step by step. First, choose the area: tenancy and housing, consumer protection, or employment and labour.";
}

export function caseChooseFirst(locale: Locale): string {
  return locale === "ar"
    ? "اختر أحد المجالات الثلاثة أعلاه أولاً."
    : "Please choose one of the three areas above first.";
}

export function caseAnswerHint(locale: Locale): string {
  return locale === "ar"
    ? "لتعديل بند من الملخص اكتب رقمه ثم نقطتين والتعديل، أو اضغط «تأكيد وتحليل»."
    : "To change an item in the summary, type its number, a colon and the change, or press “Confirm and analyse”.";
}

export function caseAnalysing(locale: Locale): string {
  return locale === "ar" ? "أحلل وقائعك على نصوص القانون الإماراتي الموثقة…" : "Analysing your facts against verified UAE law texts…";
}

export function caseCancelled(locale: Locale): string {
  return locale === "ar" ? "تم إلغاء فحص القضية. يمكنك بدء فحص جديد في أي وقت." : "The case check was cancelled. You can start a new one any time.";
}

export function caseError(locale: Locale): string {
  return locale === "ar"
    ? "تعذّر الوصول إلى الخدمة الآن. حاول مرة أخرى بعد قليل."
    : "I couldn't reach the service right now. Please try again shortly.";
}
