// ---------------------------------------------------------------------------
// Attorney fees in the UAE — how they are set.
//
// Unlike a published bar tariff, the UAE has no statutory minimum-fee
// schedule for attorneys that this platform can quote. Fees are set by
// written agreement between the attorney and the client (engagement
// letter / fee agreement), within the advocacy profession's regulatory
// framework and the emirate where the case is heard.
//
// This file therefore does NOT publish minimum amounts. It explains the
// factors that legitimately move a UAE fee, so clients can compare quotes
// intelligently. The platform's own consultation opening price
// (CONSULTATION_PRICE, default AED 300) is a platform setting — not a
// legal minimum — and attorneys may agree a different fee directly.
// ---------------------------------------------------------------------------

export interface BarFeeRow {
  ar: string;
  en: string;
  feeAr: string;
  feeEn: string;
}

export interface BarFeeGroup {
  titleAr: string;
  titleEn: string;
  rows: BarFeeRow[];
}

export const BAR_FEE_EFFECTIVE = {
  ar: "تُتفق الأتعاب كتابةً قبل بدء الخدمة",
  en: "Fees are agreed in writing before the service starts",
};

export const BAR_FEE_SOURCES = [
  { title: "بوابة التشريعات الإماراتية — قوانين المحاماة وتنظيم المهنة", url: "https://uaelegislation.gov.ae" },
];

export const BAR_FEE_GROUPS: BarFeeGroup[] = [
  {
    titleAr: "كيف تُحدَّد الأتعاب؟",
    titleEn: "How are fees determined?",
    rows: [
      {
        ar: "نوع القضية وتعقيدها",
        en: "Case type and complexity",
        feeAr: "يُتفق على مبلغ مقطوع أو أجر بالساعة بحسب طبيعة الخدمة وتعقيدها",
        feeEn: "Agreed as a fixed fee or hourly rate based on the service and its complexity",
      },
      {
        ar: "خبرة المحامي وتخصصه",
        en: "Attorney experience and specialism",
        feeAr: "تختلف الأجرة بحسب خبرة المحامي وتخصصه الدقيق المطلوب",
        feeEn: "Rates vary with the attorney's experience and the specialism required",
      },
      {
        ar: "إمارة التقاضي وجهته",
        en: "Emirate and forum",
        feeAr: "تختلف الرسوم الحكومية والكلفة بحسب المحكمة أو الجهة المختصة في الإمارة",
        feeEn: "Government fees and overall cost vary by the competent court or authority in the emirate",
      },
    ],
  },
  {
    titleAr: "خدمات شائعة",
    titleEn: "Common services",
    rows: [
      {
        ar: "الاستشارات القانونية",
        en: "Legal consultations",
        feeAr: "يُتفق على السعر قبل الحجز؛ السعر الافتراضي على المنصة حالياً 300 درهم للاستشارة وهو إعداد منصة لا حد قانوني",
        feeEn: "Price agreed before booking; the platform's current default is AED 300 per consultation — a platform setting, not a legal minimum",
      },
      {
        ar: "صياغة العقود والمذكرات",
        en: "Drafting contracts and memoranda",
        feeAr: "مبلغ مقطوع بحسب حجم المستند وتعقيده، يُتفق عليه كتابة",
        feeEn: "Fixed fee depending on the document's size and complexity, agreed in writing",
      },
      {
        ar: "الوكالات والتوثيق",
        en: "Powers of attorney and notarisation",
        feeAr: "أتعاب الصياغة بالاتفاق، إضافة إلى رسوم الكاتب العدل الحكومية بحسب نوع الوكالة",
        feeEn: "Drafting fee by agreement, plus government notary fees depending on the POA type",
      },
      {
        ar: "الترافع أمام المحاكم",
        en: "Court representation",
        feeAr: "يُتفق على الأتعاب ومصروفات القضية كتابة قبل رفع الدعوى، مع بيان ما يدخل فيها وما يستثنى",
        feeEn: "Fees and case expenses are agreed in writing before filing, stating what is included and excluded",
      },
    ],
  },
];

export const BAR_FEE_NOTES = {
  ar: [
    "لا يوجد جدول حد أدنى ملزم لأتعاب المحاماة في الإمارات كما في بعض الأنظمة؛ الأتعاب تُتفق كتابة بين المحامي والعميل.",
    "ميّز دائماً بين أتعاب المحامي (بالاتفاق) والرسوم الحكومية (لجهة التقاضي أو التسجيل) — الثانية لا تدخل في منصتنا ما لم يُنص خلاف ذلك.",
    "اطلب عرض أتعاب مكتوباً يوضح النطاق والمهام المستثناة وآلية الفوترة قبل بدء الخدمة، واحتفظ بنسختك منه.",
  ],
  en: [
    "There is no binding minimum-fee tariff for attorneys in the UAE as in some systems; fees are agreed in writing between attorney and client.",
    "Always distinguish attorney fees (by agreement) from government fees (court/registration authority) — the latter do not pass through this platform unless stated otherwise.",
    "Ask for a written fee quote showing scope, excluded tasks, and billing terms before the service starts, and keep your copy.",
  ],
};
