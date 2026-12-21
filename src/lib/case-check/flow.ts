/**
 * "Check my case" — guided intake state machine (pure, no I/O).
 *
 * Stages: category → questions (one at a time) → summary (must be confirmed)
 * → analysis (server, see analyze.ts) → report.
 *
 * Kept pure so the flow, the question order and the summary can be unit
 * tested without a database or an AI provider.
 */

export const CATEGORIES = ["tenancy", "consumer", "employment"] as const;
export type CaseCategory = (typeof CATEGORIES)[number];

export type CaseStage = "category" | "questions" | "summary" | "confirmed";

export interface CaseQuestion {
  id: string;
  ar: string;
  en: string;
}

export interface CaseState {
  stage: CaseStage;
  category: CaseCategory | null;
  answers: Record<string, string>;
  qIndex: number;
}

export const MAX_ANSWER_LENGTH = 1000;

const COMMON_OUTCOME: CaseQuestion = {
  id: "outcome",
  ar: "ماذا تريد أن يحدث الآن؟ (مثلاً: استرداد مبلغ، إلغاء عقد، تسوية)",
  en: "What outcome do you want now? (e.g. a refund, cancelling a contract, a settlement)",
};

export const CATEGORY_QUESTIONS: Record<CaseCategory, CaseQuestion[]> = {
  tenancy: [
    {
      id: "role",
      ar: "هل أنت المالك أم المستأجر؟",
      en: "Are you the landlord or the tenant?",
    },
    {
      id: "contract",
      ar: "هل يوجد عقد إيجار مكتوب؟ وما تاريخه؟",
      en: "Is there a written lease? What date is it?",
    },
    {
      id: "notice",
      ar: "هل وصلك إشعار إخلاء أو دخول للعقار؟ متى وبأي شكل (مكتوب، رسالة، شفهي)؟",
      en: "Did you receive an eviction or entry notice? When, and in what form (written, message, verbal)?",
    },
    {
      id: "payment",
      ar: "هل دفعت الإيجار في موعده؟ وهل لديك إيصالات؟ هل توجد متأخرات؟",
      en: "Was the rent paid on time? Do you have receipts? Are there any arrears?",
    },
    {
      id: "issue",
      ar: "هل حدثت مشكلة مثل قطع الكهرباء أو الماء، أو منع الدخول، أو الوديعة، أو الصيانة؟",
      en: "Did anything happen such as utilities cut off, being locked out, the deposit, or maintenance problems?",
    },
    COMMON_OUTCOME,
  ],
  consumer: [
    {
      id: "product",
      ar: "ما المنتج أو الخدمة؟ ومن البائع؟ وما السعر وتاريخ الشراء؟",
      en: "What product or service? Who was the seller? What was the price and purchase date?",
    },
    {
      id: "invoice",
      ar: "هل لديك فاتورة أو ضمان مكتوب؟",
      en: "Do you have an invoice or a written warranty?",
    },
    {
      id: "defect",
      ar: "ما العيب أو الخلل؟ ومتى ظهر؟",
      en: "What is the defect or failure? When did it appear?",
    },
    {
      id: "remedy",
      ar: "ما الذي طلبته من البائع؟ وهل رفض؟ وهل كان الرفض مكتوباً؟",
      en: "What did you ask the seller for? Did they refuse? Was the refusal in writing?",
    },
    COMMON_OUTCOME,
  ],
  employment: [
    {
      id: "contract",
      ar: "هل يوجد عقد عمل مكتوب؟",
      en: "Is there a written employment contract?",
    },
    {
      id: "start",
      ar: "متى بدأت العمل؟ وما مسماك الوظيفي؟",
      en: "When did you start work? What is your job title?",
    },
    {
      id: "wages",
      ar: "هل توجد رواتب غير مدفوعة؟ عن أي أشهر وكم المبلغ؟ وهل لديك كشوف راتب أو حوالات؟",
      en: "Are any wages unpaid? Which months and how much? Do you have payslips or bank transfers?",
    },
    {
      id: "termination",
      ar: "هل أُنهيت خدمتك أم استقلت؟ هل أُعطي إشعار؟ وهل السبب مكتوب؟",
      en: "Were you dismissed or did you resign? Was notice given? Is the reason in writing?",
    },
    {
      id: "signed",
      ar: "هل وقّعت على أي شيء مثل استقالة أو تسوية؟",
      en: "Have you signed anything, such as a resignation or a settlement?",
    },
    COMMON_OUTCOME,
  ],
};

export function initialCaseState(): CaseState {
  return { stage: "category", category: null, answers: {}, qIndex: 0 };
}

export function chooseCategory(state: CaseState, category: string): CaseState {
  if (state.stage !== "category") return state;
  if (!(CATEGORIES as readonly string[]).includes(category)) return state;
  return { ...state, stage: "questions", category: category as CaseCategory, qIndex: 0 };
}

export function currentQuestion(state: CaseState): CaseQuestion | null {
  if (state.stage !== "questions" || !state.category) return null;
  return CATEGORY_QUESTIONS[state.category][state.qIndex] ?? null;
}

/** Records one answer for the current question and advances. */
export function answerQuestion(state: CaseState, raw: string): CaseState {
  const q = currentQuestion(state);
  if (!q) return state;
  const text = raw.trim().slice(0, MAX_ANSWER_LENGTH);
  if (!text) return state;
  const answers = { ...state.answers, [q.id]: text };
  const qIndex = state.qIndex + 1;
  const total = CATEGORY_QUESTIONS[state.category as CaseCategory].length;
  return {
    ...state,
    answers,
    qIndex,
    stage: qIndex >= total ? "summary" : "questions",
  };
}

/** Summary lines the user reads back and edits before confirming. */
export function summaryLines(state: CaseState, locale: "ar" | "en"): Array<{ label: string; value: string }> {
  if (!state.category) return [];
  return CATEGORY_QUESTIONS[state.category].map((q) => ({
    label: locale === "ar" ? q.ar : q.en,
    value: state.answers[q.id] ?? "",
  }));
}

/** Re-records one answer while in the summary stage (the user edited it). */
export function editAnswer(state: CaseState, questionId: string, raw: string): CaseState {
  if (state.stage !== "summary" && state.stage !== "confirmed") return state;
  const text = raw.trim().slice(0, MAX_ANSWER_LENGTH);
  if (!text || !state.category) return state;
  const known = CATEGORY_QUESTIONS[state.category].some((q) => q.id === questionId);
  if (!known) return state;
  return { ...state, answers: { ...state.answers, [questionId]: text }, stage: "summary" };
}

export function confirmSummary(state: CaseState): CaseState {
  if (state.stage !== "summary" || !state.category) return state;
  const complete = CATEGORY_QUESTIONS[state.category].every((q) => (state.answers[q.id] ?? "").length > 0);
  return complete ? { ...state, stage: "confirmed" } : state;
}

/** Standing disclaimer shown with every case-check result (pure, shared client/server). */
export const CASE_DISCLAIMER = {
  ar: "هذه معلومات عامة من مكتبة القوانين في المنصة وليست استشارة قانونية، ولا تنشئ علاقة محامٍ بموكّل. يجب أن يراجعها محامٍ مرخّص قبل الاعتماد عليها.",
  en: "This is general information from the platform's law library. It is not legal advice and does not create a lawyer-client relationship. A licensed lawyer must review it before you rely on it.",
};
