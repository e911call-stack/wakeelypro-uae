/**
 * Legal Aid Concierge — the turn engine.
 *
 * resolveTurn() maps a user message to a ConciergeTurn: reply text (MSA
 * Arabic or English, auto-detected), structured cards, suggested actions and
 * an optional tool call for the client executor. Pure & synchronous; the only
 * async tool (track_case / live services) resolves in the component, which
 * then renders follow-up turns built by the helpers at the bottom of this
 * file (buildTrackResultTurn / buildServicesCatalogTurn) so all copy stays
 * here — testable and bilingual.
 *
 * Editorial voice (both locales): clear, respectful, jurisdiction-aware
 * (UAE law), never puffery, and never legal advice — the concierge
 * informs and navigates. Every wizard/contact turn carries a safeguard note,
 * and the disclaimer constant below is rendered permanently in the panel.
 */

import { REPLIES, normalizeText } from "@/lib/assistant";
import { CONSULTATION_PRICE } from "@/lib/payments/shared";
import {
  APPOINTMENT_STATUS_LABELS,
  AREA_TO_SERVICE_QUERY,
  CONSULTATION_STATUS_LABELS,
  MATTER_STATUS_LABELS,
  PRACTICE_AREAS,
  ROUTES,
  CITIES,
  CONTRACT_TEMPLATES,
  statusToneFor,
  templatesForArea,
  type PracticeAreaId,
} from "./catalog";
import { detectLanguage } from "./language";
import { planTurn } from "./nlu";
import type {
  CatalogCardItem,
  ConciergeCard,
  ConciergeLocale,
  ConciergeTurn,
  DialogContext,
  TrackResult,
} from "./types";

/* ------------------------------------------------------------------ */
/* Standing copy                                                       */
/* ------------------------------------------------------------------ */

export const CONCIERGE_DISCLAIMER = {
  ar: "إرشاد معلوماتي وتنقّل بين الخدمات — لا يشكّل توكيلاً قانونياً ولا علاقة محامٍ وموكل.",
  en: "Informational guidance and document navigation only — not legal representation or an attorney-client relationship.",
} as const;

const WELCOME = {
  ar: "أهلاً بك في ويكيلي! أنا مساعد المساعدة القانونية — أتحدث العربية والإنجليزية، وأستطيع:\n• تتبّع حالة طلبك أو حجزك برقمه المرجعي\n• تصفية الخدمات القانونية والنماذج والمحامين حسب التخصص\n• فتح استبيان صياغة المستندات أو مسار مراجعة الوثائق\n• توصيلك بموعد استشارة مع محامٍ إماراتي مرخّص وموثّق\nكيف أساعدك؟ اكتب سؤالك، أو استخدم زر الميكروفون للتحدث.",
  en: "Welcome to WakeelyPro! I'm the legal aid concierge — I speak Arabic and English, and I can:\n• Track your request or booking by its reference number\n• Filter legal services, templates and attorneys by practice area\n• Open a document drafting questionnaire or the document review flow\n• Connect you with a consultation with a verified, licensed UAE lawyer\nHow can I help? Type your question or use the microphone button to speak.",
} as const;

const CAPABILITIES = {
  ar: "أنا مساعد رقمي للمساعدة القانونية على منصة ويكيلي، وهذه قدراتي:\n• تتبّع الطلبات: أعطني الرقم المرجعي (يبدأ غالباً بـ cm أو مرجع الدفع PAY) وأعرض الحالة اللحظية.\n• التصفية: أعرض الخدمات أو نماذج العقود الجاهزة أو المحامين حسب التخصص (عمالي، إيجارات، أحوال شخصية، تجاري…) والمدينة.\n• المستندات: أفتح لك استبيان صياغة العقد المناسب، أو مسار تحليل وثيقتك وفق القانون الإماراتي مع مراجعة محامٍ.\n• التواصل: أوصلك بموعد استشارة ({price} درهم عن الجلسة) أو بسؤال مجاني للمحامين.\nملاحظة: أقدّم إرشاداً معلوماتياً وتنقّلاً بين الخدمات، ولا أقدّم استشارة قانونية رسمية.",
  en: "I'm the digital legal aid concierge on WakeelyPro. Here is what I can do:\n• Tracking: give me your reference number (usually starting with cm, or a PAY- payment reference) and I'll show its live status.\n• Filtering: I list services, ready-made contract templates, or attorneys by practice area (labor, tenancy, family, commercial…) and city.\n• Documents: I open the right drafting questionnaire, or the flow that analyzes your document under UAE law with lawyer review.\n• Contact: I connect you with a consultation appointment ({price} AED per session) or a free question to the lawyers.\nNote: I provide informational guidance and navigation — not formal legal advice.",
} as const;

const FALLBACK = {
  ar: "لم أفهم القصد تماماً، لكن يمكنني مساعدتك في:\n• تتبّع طلب أو حجز برقمه المرجعي\n• تصفية الخدمات والنماذج والمحامين حسب التخصص\n• صياغة عقد أو مراجعة وثيقة\n• حجز استشارة مع محامٍ موثّق\nجرّب صياغة سؤالك بكلمات أخرى، أو اختر من الأزرار بالأسفل.",
  en: "I didn't quite catch that, but I can help you with:\n• Tracking a request or booking by its reference number\n• Filtering services, templates and attorneys by practice area\n• Drafting a contract or reviewing a document\n• Booking a consultation with a verified lawyer\nTry rephrasing, or pick from the buttons below.",
} as const;

const ASK_REFERENCE = {
  ar: "بكل سرور. أعطني الرقم المرجعي لطلبك — تجده في رسالة التأكيد عند تقديم الطلب، أو في رسالة الدفع (يبدأ بـ PAY-)، أو من صفحة طلباتك. اكتب الرقم الآن.",
  en: "Of course. Give me your request's reference number — you'll find it in the confirmation message when you submitted it, in the payment message (starting with PAY-), or on your requests page. Type the number now.",
} as const;

const CANCELLED = {
  ar: "لا بأس — ألغيت طلب التتبّع. كيف أساعدك في شيء آخر؟",
  en: "No problem — I cancelled the tracking. How else can I help?",
} as const;

const SAFEGUARD = {
  ar: "النماذج أُعدّت وفق القانون الإماراتي للاستخدام العام؛ راجع مستندك مع محامٍ مرخّص قبل الاعتماد النهائي.",
  en: "Templates are prepared under UAE law for general use; have a licensed lawyer review your document before final reliance.",
} as const;

function pick(locale: ConciergeLocale, ar: string, en: string): string {
  return locale === "ar" ? ar : en;
}

/* ------------------------------------------------------------------ */
/* Escalation heuristics (LLM brain)                                    */
/* ------------------------------------------------------------------ */

/** Bilingual question markers — a rights/«how do I» shape, not a browse. */
const QUESTION_MARKERS = [
  "شو ", "كيف", "هل ", "ليش", "وش ", "شلون", "ماذا", "ما هي", "ما هو", "ايش", "وين", "متى", "كم ",
  "حقوقي", "حقوق ",
  "what", "how", "why", "when", "where", "which", "my rights", "can i", "do i", "am i", "should i", "is it",
];

/** Messages at least this long can be real questions, not quick chips. */
const REAL_QUESTION_MIN_LEN = 60;

/**
 * True when a message has a question shape: an explicit ؟/? or one of the
 * bilingual question markers above (checked on normalized text so Arabic
 * orthography variations don't slip through).
 */
export function looksLikeQuestion(raw: string): boolean {
  if (/[?؟]/.test(raw)) return true;
  const padded = ` ${normalizeText(raw)} `;
  return QUESTION_MARKERS.some((m) => padded.includes(m));
}

function replacePrice(text: string, _locale: ConciergeLocale): string {
  return text.replace("{price}", String(CONSULTATION_PRICE));
}

/* ------------------------------------------------------------------ */
/* Helpers for building cards                                          */
/* ------------------------------------------------------------------ */

function areaLabel(areaId?: string, locale: ConciergeLocale = "ar"): string {
  if (!areaId) return "";
  const area = PRACTICE_AREAS.find((a) => a.id === areaId);
  return area ? area.label[locale] : "";
}

function lawyersHref(areaId?: string, city?: string): string {
  const params = new URLSearchParams();
  if (areaId) {
    const area = PRACTICE_AREAS.find((a) => a.id === areaId);
    if (area) params.set("spec", area.lawyerSpec);
  }
  if (city) params.set("city", city);
  const qs = params.toString();
  return qs ? `${ROUTES.lawyers}?${qs}` : ROUTES.lawyers;
}

/* ------------------------------------------------------------------ */
/* Main entry                                                          */
/* ------------------------------------------------------------------ */

export function resolveTurn(input: {
  text: string;
  fallbackLocale?: ConciergeLocale;
  context: DialogContext;
}): ConciergeTurn {
  const locale = detectLanguage(input.text, input.fallbackLocale ?? "ar");
  const plan = planTurn(input.text, input.context);

  if (plan.type === "need_reference") {
    return {
      locale,
      text: ASK_REFERENCE[locale],
      actions: [
        { label: { ar: "طلباتي", en: "My requests" }, href: ROUTES.matters },
      ],
      context: { pendingTool: "track_case" },
    };
  }

  if (plan.type === "cancelled") {
    return { locale, text: CANCELLED[locale], context: {} };
  }

  if (plan.type === "capabilities") {
    return {
      locale,
      text: replacePrice(CAPABILITIES[locale], locale),
      actions: [
        { label: { ar: "تتبّع طلب", en: "Track a request" }, href: ROUTES.matters },
        { label: { ar: "نماذج العقود", en: "Contract templates" }, href: ROUTES.contracts },
        { label: { ar: "الأسعار", en: "Pricing" }, href: ROUTES.pricing },
      ],
      context: {},
    };
  }

  if (plan.type === "informational") {
    const reply = REPLIES[plan.intent];
    // A long, free-form "question" message is usually a real legal question
    // the canned routing reply can't answer — escalate to the LLM brain,
    // keeping this turn as the fallback if the brain is unavailable.
    const isRealQuestion = plan.intent === "question" && input.text.trim().length >= 60;
    return {
      locale,
      text: reply.text[locale],
      actions: reply.actions.map((a) => ({ label: a.label, href: a.href })),
      context: {},
      ...(isRealQuestion ? { escalatable: true } : {}),
    };
  }

  if (plan.type === "tool") {
    const turn = buildToolTurn(plan.toolCall, locale);
    // A long, question-shaped message that merely happens to contain a
    // practice-area keyword ("my employer hasn't paid me for 3 months, what
    // are my rights?") is a real legal question — the brain may answer it
    // (or decide the SAME tool when that's genuinely right). Short browse
    // requests stay fully deterministic.
    if (input.text.trim().length >= REAL_QUESTION_MIN_LEN && looksLikeQuestion(input.text)) {
      turn.escalatable = true;
    }
    return turn;
  }

  return {
    locale,
    text: FALLBACK[locale],
    actions: [
      { label: { ar: "تتبّع طلب", en: "Track a request" }, href: ROUTES.matters },
      { label: { ar: "المكتبة القانونية", en: "Legal Library" }, href: ROUTES.learn },
      { label: { ar: "دليل المحامين", en: "Lawyer directory" }, href: ROUTES.lawyers },
      { label: { ar: "مولّد العقود", en: "Contract generator" }, href: ROUTES.contracts },
    ],
    context: {},
    // Nothing matched — the strongest escalation signal. The client asks
    // /api/concierge/chat for an LLM-drafted answer or tool decision, and
    // shows this turn when the brain is off / fails.
    escalatable: true,
  };
}

/* ------------------------------------------------------------------ */
/* Tool turns                                                          */
/* ------------------------------------------------------------------ */

/**
 * Builds the deterministic copy + cards for a validated tool call. Also
 * used by the LLM brain (/api/concierge/chat): when the brain decides a
 * tool call, the user gets the SAME curated bilingual copy the
 * deterministic engine produces — the brain only contributes the DECISION.
 */
export function buildToolTurn(
  toolCall: NonNullable<ConciergeTurn["toolCall"]>,
  locale: ConciergeLocale,
): ConciergeTurn {
  switch (toolCall.name) {
    case "track_case": {
      const text = pick(
        locale,
        `دعني أتحقق من حالة الطلب المرجعي (${toolCall.args.reference}) الآن…`,
        `Let me check the live status of reference ${toolCall.args.reference} now…`,
      );
      return { locale, text, toolCall, context: {} };
    }

    case "open_document_wizard": {
      const { target, mode } = toolCall.args;
      if (target === "document_analysis") {
        return {
          locale,
          text:
            pick(
              locale,
              "ممتاز — أفتح لك الآن مسار تحليل الوثائق: صف المسألة بكلماتك أو ارفع الوثيقة (عقد، إنذار، مخالفة…)، وسيقوم النظام بتحليل موقفك وفق القانون الإماراتي ثم يمرر النتيجة على محامٍ مرخّص قبل اعتمادها.\n" + SAFEGUARD.ar,
              "Great — I'm opening the document analysis flow now: describe your situation in your own words or upload the document (contract, notice, violation…), and the system will analyze your position under UAE law, then route the result through a licensed lawyer before it is approved.\n" + SAFEGUARD.en,
            ),
          cards: [
            {
              type: "catalog",
              heading: { ar: "مسار تحليل الوثائق", en: "Document analysis flow" },
              items: [
                {
                  id: "intake",
                  title: { ar: "ابدأ التحليل", en: "Start the analysis" },
                  meta: { ar: "ذكاء اصطناعي + مراجعة محامٍ", en: "AI + lawyer review" },
                  href: ROUTES.intake,
                },
              ],
            },
          ],
          toolCall,
          context: {},
        };
      }

      const tpl = CONTRACT_TEMPLATES.find((t) => t.slug === target);
      const name = tpl ? tpl.label[locale] : target;
      const isReview = mode === "review";
      return {
        locale,
        text: pick(
          locale,
          `أفتح لك الآن استبيان صياغة «${name}» — أجب عن الأسئلة خطوة بخطوة وسيتولّد المستند جاهزاً للتوقيع وفق القانون الإماراتي.\n${SAFEGUARD.ar}`,
          `I'm opening the "${name}" drafting questionnaire now — answer step by step and the document will be generated ready for signature under UAE law.\n${SAFEGUARD.en}`,
        ),
        cards: [
          {
            type: "catalog",
            heading: { ar: "مولّد المستندات", en: "Document generator" },
            items: [
              {
                id: target,
                title: { ar: `${name} — صياغة الآن`, en: `${name} — draft now` },
                meta: isReview
                  ? { ar: "مراجعة وتوليد", en: "Review & generate" }
                  : { ar: "خطوة بخطوة، جاهز للتوقيع", en: "Step by step, signature-ready" },
                href: `${ROUTES.contracts}/${target}/generate`,
              },
              {
                id: "all-templates",
                title: { ar: "كل النماذج (10)", en: "All templates (10)" },
                href: ROUTES.contracts,
              },
            ],
          },
        ],
        toolCall,
        context: {},
      };
    }

    case "contact_provider": {
      const { channel, practiceArea } = toolCall.args;
      const areaSuffix = areaLabel(practiceArea, locale);

      if (channel === "booking") {
        const items: CatalogCardItem[] = [
          {
            id: "find-lawyer",
            title: { ar: "استمارة المطابقة + الحجز", en: "Matching + booking form" },
            meta: {
              ar: `يوصلك بالمحامي المناسب${areaSuffix ? ` (${areaSuffix})` : ""} — ${CONSULTATION_PRICE} درهم عن الجلسة`,
              en: `Connects you with the right lawyer${areaSuffix ? ` (${areaSuffix})` : ""} — ${CONSULTATION_PRICE} AED per session`,
            },
            href: ROUTES.findLawyer,
          },
          {
            id: "lawyers",
            title: { ar: "دليل المحامين الموثّقين", en: "Verified lawyer directory" },
            meta: { ar: "احجز مباشرة من صفحة المحامي", en: "Book directly from the lawyer's page" },
            href: lawyersHref(practiceArea),
          },
        ];
        return {
          locale,
          text: pick(
            locale,
            `لحجز استشارة قانونية مع محامٍ إماراتي مرخّص وموثّق أمام جهات رسمية، أمامك طريقان: استمارة المطابقة التي ترشّح لك المحامي الأنسب لقضيتك، أو الدليل المباشر حيث تتصفح المحامين وتحجز من صفحة المحامي. الدفع يتم عبر خدمة Payment بشكل آمن وموثّق.\n${CONCIERGE_DISCLAIMER.ar}`,
            `To book a legal consultation with a verified, licensed UAE lawyer, you have two routes: the matching form, which recommends the most suitable lawyer for your case, or the directory, where you browse lawyers and book from their profile. Payment goes through Payment securely.\n${CONCIERGE_DISCLAIMER.en}`,
          ),
          cards: [{ type: "catalog", heading: { ar: "خيارات الحجز", en: "Booking options" }, items }],
          toolCall,
          context: {},
        };
      }

      if (channel === "message") {
        const items: CatalogCardItem[] = [
          {
            id: "messages",
            title: { ar: "المحادثات مع مقدمي الخدمة", en: "Provider messages" },
            meta: { ar: "محادثة مباشرة وآمنة داخل المنصة", en: "Direct, secure in-platform chat" },
            href: ROUTES.messages,
          },
          {
            id: "find-lawyer",
            title: { ar: "أو ابدأ بطلب مطابقة أولاً", en: "Or start with a matching request" },
            href: ROUTES.findLawyer,
          },
        ];
        return {
          locale,
          text: pick(
            locale,
            "للمراسلة المباشرة مع المحامين داخل المنصة: تُفتح المحادثة تلقائياً عند إسناد طلبك إلى محامٍ (من استمارة المطابقة أو من طلب خدمة)، وتجدها كلها في صفحة المحادثات. تتطلب هذه الخدمة تسجيل الدخول.",
            "To message lawyers directly inside the platform: a conversation opens automatically once your request is assigned to a lawyer (from the matching form or a service request), and you'll find them all in the messages page. Signing in is required for this service.",
          ),
          cards: [{ type: "catalog", heading: { ar: "المراسلة المباشرة", en: "Direct messaging" }, items }],
          toolCall,
          context: {},
        };
      }

      // qa — the free channel.
      return {
        locale,
        text: pick(
          locale,
          "يمكنك طرح سؤالك القانوني في قسم الأسئلة والأجوبة: اكتب سؤالك بوضوح مع التفاصيل المهمة. الإجابات للتوعية القانونية العامة وليست استشارة قانونية. وتجد إجابات جاهزة على أسئلة شائعة في المكتبة القانونية.",
          "You can ask your legal question in the Q&A section: write it clearly with the important details. Answers are for general legal education and are not legal advice. Ready answers to common questions are in the Legal Library.",
        ),
        cards: [
          {
            type: "catalog",
            heading: { ar: "الأسئلة العامة", en: "Public questions" },
            items: [
              {
                id: "ask",
                title: { ar: "اطرح سؤالك", en: "Ask a question" },
                meta: { ar: "للتوعية القانونية العامة", en: "For general legal education" },
                href: ROUTES.ask,
              },
              {
                id: "learn",
                title: { ar: "المكتبة القانونية", en: "Legal Library" },
                meta: { ar: "إجابات فورية وفق القانون الإماراتي", en: "Instant answers under UAE law" },
                href: ROUTES.learn,
              },
            ],
          },
        ],
        toolCall,
        context: {},
      };
    }

    case "filter_legal_services": {
      return buildFilterTurn(toolCall.args, locale);
    }
  }
}

function buildFilterTurn(
  args: { kind: "services" | "templates" | "lawyers" | "qa"; practiceArea?: string; city?: string },
  locale: ConciergeLocale,
): ConciergeTurn {
  const areaLabelNow = areaLabel(args.practiceArea, locale);
  const cityEntry = args.city ? CITIES.find((c) => c.id === args.city) : undefined;

  if (args.kind === "services") {
    const mappedQuery = args.practiceArea ? AREA_TO_SERVICE_QUERY[args.practiceArea as PracticeAreaId] : undefined;
    if (args.practiceArea && !mappedQuery) {
      // Honest answer: no seeded service in that area yet → point to what exists.
      return {
        locale,
        text: pick(
          locale,
          `لا توجد حالياً خدمة مُدارة ضمن تخصص «${areaLabelNow}» — الخدمات المُدارة المتوف اليوم هي: توثيق الوكالات، مراجعة العقود، صياغة عقود الإيجار، والاستشارة القانونية. أقرب بديل سريع: المحامون المتخصصون في هذا المجال، أو طرح سؤال مجاني على المحامين.`,
          `There is no managed service under "${areaLabelNow}" yet — today's managed services are: POA notarization, contract review, lease drafting, and legal consultation. The closest quick alternatives: specialized lawyers in this field, or asking the lawyers a free question.`,
        ),
        cards: [
          {
            type: "catalog",
            heading: { ar: "بدائل قريبة", en: "Closest alternatives" },
            items: [
              { id: "lawyers", title: { ar: `محامو ${areaLabelNow}`, en: `${areaLabelNow} lawyers` }, href: lawyersHref(args.practiceArea, args.city) },
              { id: "ask", title: { ar: "سؤال مجاني للمحامين", en: "Free question to lawyers" }, href: ROUTES.ask },
            ],
          },
        ],
        // Deliberately NO toolCall: the filter declined to execute (no seeded
        // service in this area) and answered directly with alternatives.
        context: {},
      };
    }
    return {
      locale,
      text: pick(
        locale,
        "أجلب لك الخدمات القانونية المُدارة المتاحة الآن…",
        "Fetching the managed legal services available right now…",
      ),
      toolCall: { name: "filter_legal_services", args },
      context: {},
    };
  }

  if (args.kind === "templates") {
    const templates = args.practiceArea
      ? templatesForArea(args.practiceArea as PracticeAreaId)
      : CONTRACT_TEMPLATES;
    const heading = args.practiceArea
      ? pick(locale, `نماذج تخص ${areaLabelNow}`, `Templates for ${areaLabelNow}`)
      : pick(locale, "نماذج العقود الجاهزة", "Ready-made contract templates");
    if (templates.length === 0) {
      return {
        locale,
        text: pick(
          locale,
          `لا يوجد نموذج جاهز ضمن «${areaLabelNow}» بعد — النماذج المتوفرة تغطي الإيجارات والعمل والخدمات والقروض والسرية. يمكنك تصفية كل النماذج من الزر بالأسفل، أو طرح سؤالك على المحامين.`,
          `No ready template under "${areaLabelNow}" yet — available templates cover rentals, employment, services, loans and confidentiality. Browse all templates below, or ask the lawyers your question.`,
        ),
        cards: [
          {
            type: "catalog",
            heading: { ar: "كل النماذج", en: "All templates" },
            items: CONTRACT_TEMPLATES.slice(0, 4).map((t) => ({
              id: t.slug,
              title: t.label,
              href: `${ROUTES.contracts}/${t.slug}/generate`,
            })),
            moreHref: ROUTES.contracts,
            moreLabel: { ar: "عرض كل النماذج", en: "View all templates" },
          },
        ],
        toolCall: { name: "filter_legal_services", args },
        context: {},
      };
    }
    return {
      locale,
      text: pick(
        locale,
        `هذه النماذج الجاهزة${args.practiceArea ? ` ضمن تخصص «${areaLabelNow}»` : ""} — كل نموذج استبيان قصير يتولّد منه المستند جاهزاً للتوقيع.\n${SAFEGUARD.ar}`,
        `These are the ready templates${args.practiceArea ? ` under "${areaLabelNow}"` : ""} — each is a short questionnaire that generates a signature-ready document.\n${SAFEGUARD.en}`,
      ),
      cards: [
        {
          type: "catalog",
          heading: { ar: heading, en: heading },
          items: templates.map((t) => ({
            id: t.slug,
            title: t.label,
            meta: { ar: "استبيان خطوة بخطوة", en: "Step-by-step questionnaire" },
            href: `${ROUTES.contracts}/${t.slug}/generate`,
          })),
          moreHref: ROUTES.contracts,
          moreLabel: { ar: "عرض كل النماذج (10)", en: "View all templates (10)" },
        },
      ],
      toolCall: { name: "filter_legal_services", args },
      context: {},
    };
  }

  if (args.kind === "qa") {
    return {
      locale,
      toolCall: { name: "filter_legal_services", args },
      text: pick(
        locale,
        "اطرح سؤالك القانوني في قسم الأسئلة والأجوبة — الإجابات للتوعية القانونية العامة وليست استشارة قانونية. وللإجابات الفورية تجد المكتبة القانونية.",
        "Ask your legal question in the Q&A section — answers are for general legal education and are not legal advice. For instant answers, see the Legal Library.",
      ),
      cards: [
        {
          type: "catalog",
          heading: { ar: "طرح سؤال", en: "Ask a question" },
          items: [
            { id: "ask", title: { ar: "اطرح سؤالك", en: "Ask a question" }, href: ROUTES.ask },
            { id: "learn", title: { ar: "المكتبة القانونية", en: "Legal Library" }, href: ROUTES.learn },
          ],
        },
      ],
      context: {},
    };
  }

  // lawyers — the default filter.
  const where = [
    areaLabelNow && (locale === "ar" ? `تخصص ${areaLabelNow}` : `${areaLabelNow} specialty`),
    cityEntry && cityEntry.label[locale],
  ].filter(Boolean).join(locale === "ar" ? "، " : ", ");
  return {
    locale,
    toolCall: { name: "filter_legal_services", args },
    text: pick(
      locale,
      `هذه خياراتك للوصول إلى محامٍ موثّق${where ? ` (${where})` : ""}:\n• دليل المحامين: تصفية مباشرة حسب التخصص والمدينة والتقييم.\n• استمارة «اعثر على محامٍ»: تجيب عن أسئلة قصيرة ونرشّح لك الأنسب لقضيتك.\nكل المحامين على المنصة مرخّصون في الإمارات لدى الجهات المختصة (وزارة العدل / جهة الإمارة المختصة) وموثّقون من فريقنا.`,
      `Here are your options to reach a verified lawyer${where ? ` (${where})` : ""}:\n• The directory: filter directly by specialty, city and rating.\n• The "Find a lawyer" form: answer a few short questions and we'll recommend the best fit for your case.\nEvery lawyer on the platform is licensed in the UAE with the competent authority (Ministry of Justice / emirate authority) and vetted by our team.`,
    ),
    cards: [
      {
        type: "catalog",
        heading: { ar: "البحث عن محامٍ", en: "Finding a lawyer" },
        items: [
          {
            id: "directory",
            title: { ar: "دليل المحامين", en: "Lawyer directory" },
            meta: areaLabelNow || cityEntry
              ? { ar: where, en: where }
              : { ar: "تصفية حسب التخصص والمدينة", en: "Filter by specialty and city" },
            href: lawyersHref(args.practiceArea, args.city),
          },
          {
            id: "find-lawyer",
            title: { ar: "اعثر على محامٍ مناسب", en: "Find the right lawyer" },
            meta: { ar: "استمارة مطابقة قصيرة", en: "Short matching form" },
            href: ROUTES.findLawyer,
          },
          {
            id: "ask",
            title: { ar: "سؤال مجاني للمحامين", en: "Free question to lawyers" },
            href: ROUTES.ask,
          },
        ],
      },
    ],
    context: {},
  };
}

/* ------------------------------------------------------------------ */
/* Async tool result turns (built here so the copy stays testable)     */
/* ------------------------------------------------------------------ */

const DATE_TZ = "Asia/Dubai";

function formatDateTime(iso: string, locale: ConciergeLocale): string {
  try {
    return new Intl.DateTimeFormat(locale === "ar" ? "ar-AE" : "en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: DATE_TZ,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function statusLabel(status: string, map: Record<string, { ar: string; en: string }>, locale: ConciergeLocale): string {
  return map[status]?.[locale] ?? status.replaceAll("_", " ");
}

export function buildTrackResultTurn(result: TrackResult, reference: string, locale: ConciergeLocale): ConciergeTurn {
  if (result.kind === "auth_required") {
    return {
      locale,
      text: pick(
        locale,
        "لتتبّع طلبك أحتاج التأكد من هويتك أولاً — سجّل الدخول ثم أعد إعطائي الرقم المرجعي، أو تابع طلباتك مباشرة من صفحة طلباتك. هذه حماية لخصوصية بياناتك.",
        "To track your request I first need to verify your identity — sign in, then give me the reference number again, or follow your requests directly from your requests page. This protects the privacy of your data.",
      ),
      actions: [
        { label: { ar: "تسجيل الدخول", en: "Sign in" }, href: `${ROUTES.login}?next=${encodeURIComponent(ROUTES.matters)}` },
        { label: { ar: "طلباتي", en: "My requests" }, href: ROUTES.matters },
      ],
      context: {},
    };
  }

  if (result.kind === "error") {
    return {
      locale,
      system: true,
      text: pick(
        locale,
        "تعذّر جلب الحالة الآن — تحقق من اتصالك وأعد المحاولة، أو تابع الطلب من صفحة طلباتك.",
        "Couldn't fetch the status right now — check your connection and try again, or follow the request from your requests page.",
      ),
      actions: [{ label: { ar: "طلباتي", en: "My requests" }, href: ROUTES.matters }],
      context: {},
    };
  }

  if (result.kind === "not_found") {
    return {
      locale,
      text: pick(
        locale,
        `لم أجد بين طلباتك رقماً مرجعياً يطابق «${reference}». تأكد من الرقم كما ورد في رسالة التأكيد أو رسالة الدفع، أو استعرض طلباتك كاملة من صفحة طلباتك.`,
        `I couldn't find a reference matching "${reference}" among your requests. Double-check the number exactly as it appears in the confirmation or payment message, or browse all your requests on your requests page.`,
      ),
      actions: [
        { label: { ar: "طلباتي", en: "My requests" }, href: ROUTES.matters },
        { label: { ar: "مواعيدي", en: "My appointments" }, href: ROUTES.appointments },
      ],
      context: {},
    };
  }

  if (result.kind === "matter") {
    const details: Array<{ ar: string; en: string }> = [];
    details.push({ ar: `الموضوع: ${result.title}`, en: `Subject: ${result.title}` });
    if (result.lawyerName) details.push({ ar: `المحامي المسؤول: ${result.lawyerName}`, en: `Assigned lawyer: ${result.lawyerName}` });
    if (result.practiceAreaName?.ar || result.practiceAreaName?.en) {
      details.push({
        ar: `التخصص: ${result.practiceAreaName?.ar ?? result.practiceAreaName?.en ?? ""}`,
        en: `Practice area: ${result.practiceAreaName?.en ?? result.practiceAreaName?.ar ?? ""}`,
      });
    }
    details.push({
      ar: `آخر تحديث: ${formatDateTime(result.updatedAt, locale)}`,
      en: `Last update: ${formatDateTime(result.updatedAt, locale)}`,
    });
    const card: ConciergeCard = {
      type: "case_status",
      reference: result.id,
      kindLabel: { ar: "طلب مساعدة قانونية", en: "Legal aid request" },
      statusLabel: {
        ar: statusLabel(result.status, MATTER_STATUS_LABELS, "ar"),
        en: statusLabel(result.status, MATTER_STATUS_LABELS, "en"),
      },
      statusTone: statusToneFor(result.status),
      details,
      href: `${ROUTES.matters}/${result.id}`,
      hrefLabel: { ar: "عرض الطلب", en: "Open the request" },
    };
    return {
      locale,
      text: pick(locale, "وجدته — هذه الحالة الحالية لطلبك:", "Found it — here is your request's current status:"),
      cards: [card],
      context: {},
    };
  }

  if (result.kind === "appointment") {
    const details = [
      {
        ar: `الموعد: ${formatDateTime(result.startAt, "ar")}`,
        en: `Appointment: ${formatDateTime(result.startAt, "en")}`,
      },
      ...(result.lawyerName
        ? [{ ar: `المحامي: ${result.lawyerName}`, en: `Lawyer: ${result.lawyerName}` }]
        : []),
      ...(result.paymentRef ? [{ ar: `مرجع الدفع: ${result.paymentRef}`, en: `Payment reference: ${result.paymentRef}` }] : []),
    ];
    const card: ConciergeCard = {
      type: "case_status",
      reference: result.paymentRef ?? result.id,
      kindLabel: { ar: "حجز استشارة", en: "Consultation booking" },
      statusLabel: {
        ar: statusLabel(result.status, APPOINTMENT_STATUS_LABELS, "ar"),
        en: statusLabel(result.status, APPOINTMENT_STATUS_LABELS, "en"),
      },
      statusTone: statusToneFor(result.status),
      details,
      href: ROUTES.appointments,
      hrefLabel: { ar: "عرض مواعيدي", en: "Open my appointments" },
    };
    return {
      locale,
      text: pick(locale, "وجدته — هذه الحالة الحالية لحجزك:", "Found it — here is your booking's current status:"),
      cards: [card],
      context: {},
    };
  }

  // consultation
  const details = [
    {
      ar: `تاريخ الطلب: ${formatDateTime(result.createdAt, "ar")}`,
      en: `Requested: ${formatDateTime(result.createdAt, "en")}`,
    },
    ...(result.lawyerName ? [{ ar: `المحامي: ${result.lawyerName}`, en: `Lawyer: ${result.lawyerName}` }] : []),
  ];
  const card: ConciergeCard = {
    type: "case_status",
    reference: result.id,
    kindLabel: { ar: "استشارة على وثيقة", en: "Document consultation" },
    statusLabel: {
      ar: statusLabel(result.status, CONSULTATION_STATUS_LABELS, "ar"),
      en: statusLabel(result.status, CONSULTATION_STATUS_LABELS, "en"),
    },
    statusTone: statusToneFor(result.status),
    details,
    href: ROUTES.analyses,
    hrefLabel: { ar: "عرض تحليلاتي", en: "Open my analyses" },
  };
  return {
    locale,
    text: pick(locale, "وجدته — هذه الحالة الحالية لاستشارتك:", "Found it — here is your consultation's current status:"),
    cards: [card],
    context: {},
  };
}

/* ------------------------------------------------------------------ */
/* Live services catalog (built after the client fetches /api/services)*/
/* ------------------------------------------------------------------ */

export interface LiveService {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  descriptionAr?: string | null;
  descriptionEn?: string | null;
  category: string;
  deliveryMode: string;
  priceAed: number;
  estimatedHours?: number | null;
}

const DELIVERY_LABELS: Record<string, { ar: string; en: string }> = {
  fully_remote: { ar: "عن بُعد بالكامل", en: "Fully remote" },
  hybrid: { ar: "مزيج عن بُعد وحضور", en: "Hybrid remote/on-site" },
  in_person_required: { ar: "يتطلب الحضور", en: "In-person required" },
  case_by_case: { ar: "حسب الحالة", en: "Case by case" },
  unknown: { ar: "", en: "" },
};

export function buildServicesCatalogTurn(
  services: LiveService[],
  locale: ConciergeLocale,
): ConciergeTurn {
  if (services.length === 0) {
    return {
      locale,
      text: pick(
        locale,
        "لا توجد خدمات مُدارة متاحة حالياً — يمكنك التصفح لاحقاً، وفي الأثناء المحامون وقسم الأسئلة متاحان دائماً.",
        "No managed services are available at the moment — check back later; meanwhile the lawyers and the Q&A section are always available.",
      ),
      actions: [
        { label: { ar: "دليل المحامين", en: "Lawyer directory" }, href: ROUTES.lawyers },
        { label: { ar: "اسأل المحامين", en: "Ask the lawyers" }, href: ROUTES.ask },
      ],
      context: {},
    };
  }
  return {
    locale,
    text: pick(
      locale,
      "هذه الخدمات القانونية المُدارة المتاحة الآن — كل خدمة لها مسار واضح ومندوب متابعة:",
      "These are the managed legal services available right now — each has a clear procedure and a case handler:",
    ),
    cards: [
      {
        type: "catalog",
        heading: { ar: "الخدمات المُدارة", en: "Managed services" },
        items: services.map((s) => {
          const delivery = DELIVERY_LABELS[s.deliveryMode]?.[locale] ?? "";
          const eta = s.estimatedHours
            ? pick(locale, ` · ~${Math.round(s.estimatedHours / 24)} يوم`, ` · ~${Math.round(s.estimatedHours / 24)} days`)
            : "";
          return {
            id: s.slug,
            title: { ar: s.nameAr, en: s.nameEn },
            meta: {
              ar: `${s.priceAed} درهم${delivery ? ` · ${delivery}` : ""}${eta}`,
              en: `${s.priceAed} AED${delivery ? ` · ${delivery}` : ""}${eta}`,
            },
            href: `${ROUTES.services}/${s.slug}`,
          };
        }),
        moreHref: ROUTES.services,
        moreLabel: { ar: "كل الخدمات", en: "All services" },
      },
    ],
    context: {},
  };
}

/* ------------------------------------------------------------------ */
/* Welcome                                                             */
/* ------------------------------------------------------------------ */

export function buildWelcomeTurn(locale: ConciergeLocale): ConciergeTurn {
  return {
    locale,
    text: WELCOME[locale],
    actions: [
      { label: { ar: "تتبّع طلبي", en: "Track my request" }, href: ROUTES.matters },
      { label: { ar: "مولّد العقود", en: "Contract generator" }, href: ROUTES.contracts },
      { label: { ar: "دليل المحامين", en: "Lawyer directory" }, href: ROUTES.lawyers },
      { label: { ar: "خدمات المغتربين", en: "Expat services" }, href: ROUTES.expats },
    ],
    context: {},
  };
}

/* Quick actions shown above the composer (deterministic — they route
 * through the same NLU, so they are honest examples of what works). */
export const QUICK_ACTIONS: Array<{ ar: string; en: string }> = [
  { ar: "تتبّع طلبًا برقمه", en: "Track a request" },
  { ar: "صياغة عقد عمل", en: "Draft an employment contract" },
  { ar: "أبحث عن محامٍ عمالي", en: "Find a labor lawyer" },
  { ar: "نماذج عقود جاهزة", en: "Contract templates" },
  { ar: "حجز استشارة", en: "Book a consultation" },
  { ar: "اسأل محامياً مجاناً", en: "Ask a lawyer — free" },
];
