// UAE legal corpus — verified articles for RAG retrieval.
// Each entry is one chunk that the analyzer can cite.
//
// Sourcing policy (UAE fork):
//   - Federal entries are 1–3 sentence Arabic excerpts summarising the
//     official English translation published on the UAE Legislation Portal
//     (uaelegislation.gov.ae) — article numbers and substance were checked
//     against those PDFs on 2026-12-21. The Arabic official text prevails
//     in case of any conflict; always verify at `sourceUrl`.
//   - Dubai / Abu Dhabi local entries and the personal-status entries are
//     marked `metadata.verified: false` — they describe the competent
//     authority / registration system accurately at a general level but
//     MUST be re-verified against the emirate's official text before being
//     quoted as verbatim law. The ingest pipeline preserves the flag.
//   - lawType is a coarse domain tag used for filtering and grouping.
//   - jurisdictionCode: "AE" federal, "AE-DU" Dubai, "AE-AZ" Abu Dhabi.
//
// This is the seed list used by both `npm run db:seed` and the
// `scripts/ingest-laws.ts` re-ingestion script. Keep IDs stable.
//
// Self-hosted law tool layer (v2):
//   - `lawNameEn`, `status`, `effectiveFrom`, `sourceUrl`, etc. are OPTIONAL
//     on each entry; the ingest step materialises them via `withCorpusDefaults()`
//     using the maps below. This keeps the seed file diff-friendly.
//   - When a provision is amended / repealed / superseded, set `status`
//     explicitly AND fill `amendedBy` / `supersededBy` / `effectiveTo` so
//     `validateCitation` and `checkCurrency` can warn users.
//   - All retrieval stays local — no external MCP dependency.

export type LawType =
  | "rental"
  | "labor"
  | "traffic"
  | "consumer"
  | "family"
  | "civil"
  | "constitutional"
  | "social"
  | "commercial"
  | "criminal";

export type LegalCorpusStatus =
  | "in_force"
  | "amended"
  | "repealed"
  | "superseded";

export interface CorpusArticle {
  id: string;
  lawName: string;
  lawType: LawType;
  articleNumber: string | null;
  title: string;
  content: string;
  /** AE = federal UAE, AE-DU = Dubai, AE-AZ = Abu Dhabi. Defaults to AE. */
  jurisdictionCode?: string;
  metadata?: { source?: string; verified?: boolean; url?: string; [key: string]: string | boolean | number | undefined };
  // ---- v2 fields (optional; materialised by withCorpusDefaults if absent) ----
  lawNameEn?: string;
  /** Official law number in canonical "number/year" form, e.g. "33/2021". */
  lawNumber?: string;
  status?: LegalCorpusStatus;
  effectiveFrom?: string;   // ISO date
  effectiveTo?: string;     // ISO date — set when a provision is repealed / superseded
  amendedBy?: string;       // free-text reference
  supersededBy?: string;    // free-text reference to the replacing provision
  sourceUrl?: string;
  lastCheckedAt?: string;   // ISO date — when a human last verified this row
}

/**
 * Arabic → English law-name map. Used by `withCorpusDefaults()` so the seed
 * file does not need to repeat the English name on every article.
 */
export const LAW_NAME_TRANSLATIONS: Record<string, string> = {
  "قانون تنظيم علاقات العمل الاتحادي": "Federal Labour Relations Law (Federal Decree-Law 33/2021)",
  "قانون المعاملات المدنية الاتحادي": "Federal Civil Transactions Law (Federal Decree-Law 25/2025)",
  "قانون الشركات التجارية الاتحادي": "Federal Commercial Companies Law (Federal Decree-Law 32/2021)",
  "قانون الإثبات في المعاملات المدنية والتجارية الاتحادي": "Federal Evidence Law in Civil and Commercial Transactions (35/2022)",
  "قانون الإجراءات المدنية الاتحادي": "Federal Civil Procedure Code (42/2022)",
  "قانون حماية المستهلك الاتحادي": "Federal Consumer Protection Law (15/2020)",
  "قانون تنظيم السير والمرور الاتحادي": "Federal Traffic Regulation Law (Federal Decree-Law 14/2024)",
  "قانون الأحوال الشخصية الاتحادي": "Federal Personal Status Law (Federal Decree-Law 41/2024)",
  "قانون الأحوال الشخصية المدنية الاتحادي": "Federal Civil Personal Status Law (Federal Decree-Law 41/2022)",
  "قانون حماية البيانات الشخصية الاتحادي": "Federal Personal Data Protection Law (45/2021)",
  "قانون إيجار العقارات في إمارة دبي": "Dubai Tenancy Relations Law (Law 26/2007, as amended)",
  "تسجيل عقود الإيجار في دبي (إيجاري)": "Ejari — Dubai tenancy contract registration",
  "توثيق عقود الإيجار في أبوظبي": "Tawtheeq — Abu Dhabi tenancy contract attestation",
  "قانون الزواج المدني في أبوظبي": "Abu Dhabi Civil Marriage Law (Law 14/2021)",
  "قانون الوساطة والتوفيق في المنازعات المدنية والتجارية الاتحادي": "Federal Mediation and Conciliation in Civil and Commercial Disputes Law (40/2023)",
  "قانون المعاملات الإلكترونية وخدمات الثقة الاتحادي": "Federal Electronic Transactions and Trust Services Law (46/2021)",
  "قانون العلامات التجارية الاتحادي": "Federal Trademarks Law (36/2021)",
  "قانون حقوق المؤلف والحقوق المجاورة الاتحادي": "Federal Copyright and Neighboring Rights Law (38/2021)",
  "قانون المسؤولية الطبية الاتحادي": "Federal Medical Liability Law (4/2016)",
  "قانون مكافحة الشائعات والجرائم الإلكترونية الاتحادي": "Federal Countering Rumors and Cybercrimes Law (34/2021)",
  "قانون الإفلاس الاتحادي": "Federal Insolvency Law (19/2019)",
  "قانون التحكيم الاتحادي": "Federal Arbitration Law (6/2018)",
  "قانون إنشاء وتنظيم جمعيات ملاك العقارات الاتحادي": "Federal Owners Association Law (14/2021)",
  "قانون تنظيم الوكالات التجارية الاتحادي": "Federal Commercial Agencies Law (3/2022)",
  "قانون مكافحة الغش التجاري الاتحادي": "Federal Anti-Commercial Fraud Law (42/2023)",
  "قانون تنظيم الاستخدام المدني للطائرات بدون طيار والأنشطة المرتبطة بها الاتحادي": "Federal Civil Use of Drones Law (26/2022)",
  "قانون الحماية من العنف الأسري الاتحادي": "Federal Protection Against Domestic Violence Law (13/2024)",
  "قانون العمالة المنزلية الاتحادي": "Federal Domestic Workers Law (9/2022)",
  "قانون دخول وإقامة الأجانب الاتحادي": "Federal Entry and Residence of Foreigners Law (29/2021)",
  "قانون الضريبة على الشركات والأعمال الاتحادي": "Federal Corporate and Business Tax Law (47/2022)",
  "قانون المعاملات التجارية الاتحادي": "Federal Commercial Transactions Law (50/2022)",
  "قانون تنظيم مهنة الكاتب بالعدل الاتحادي": "Federal Notary Profession Law (20/2022)",
  "قانون تنظيم مهنة الترجمة الاتحادي": "Federal Translation Profession Law (22/2022)",
};

/**
 * Arabic law name → official law number ("number/year").
 * Materialised onto every article by withCorpusDefaults().
 * Verified against the UAE Legislation Portal (current in-force laws,
 * checked 2026-12-21). Deliberately ABSENT (= lawNumber null) where the
 * chunk is a registration-system description rather than a numbered law.
 */
export const LAW_NUMBERS: Record<string, string> = {
  "قانون تنظيم علاقات العمل الاتحادي": "33/2021",
  "قانون المعاملات المدنية الاتحادي": "25/2025",
  "قانون الشركات التجارية الاتحادي": "32/2021",
  "قانون الإثبات في المعاملات المدنية والتجارية الاتحادي": "35/2022",
  "قانون الإجراءات المدنية الاتحادي": "42/2022",
  "قانون حماية المستهلك الاتحادي": "15/2020",
  "قانون تنظيم السير والمرور الاتحادي": "14/2024",
  "قانون الأحوال الشخصية الاتحادي": "41/2024",
  "قانون الأحوال الشخصية المدنية الاتحادي": "41/2022",
  "قانون حماية البيانات الشخصية الاتحادي": "45/2021",
  "قانون إيجار العقارات في إمارة دبي": "26/2007",
  "قانون الزواج المدني في أبوظبي": "14/2021",
  "قانون الوساطة والتوفيق في المنازعات المدنية والتجارية الاتحادي": "40/2023",
  "قانون المعاملات الإلكترونية وخدمات الثقة الاتحادي": "46/2021",
  "قانون العلامات التجارية الاتحادي": "36/2021",
  "قانون حقوق المؤلف والحقوق المجاورة الاتحادي": "38/2021",
  "قانون المسؤولية الطبية الاتحادي": "4/2016",
  "قانون مكافحة الشائعات والجرائم الإلكترونية الاتحادي": "34/2021",
  "قانون الإفلاس الاتحادي": "19/2019",
  "قانون التحكيم الاتحادي": "6/2018",
  "قانون إنشاء وتنظيم جمعيات ملاك العقارات الاتحادي": "14/2021",
  "قانون تنظيم الوكالات التجارية الاتحادي": "3/2022",
  "قانون مكافحة الغش التجاري الاتحادي": "42/2023",
  "قانون تنظيم الاستخدام المدني للطائرات بدون طيار والأنشطة المرتبطة بها الاتحادي": "26/2022",
  "قانون الحماية من العنف الأسري الاتحادي": "13/2024",
  "قانون العمالة المنزلية الاتحادي": "9/2022",
  "قانون دخول وإقامة الأجانب الاتحادي": "29/2021",
  "قانون الضريبة على الشركات والأعمال الاتحادي": "47/2022",
  "قانون المعاملات التجارية الاتحادي": "50/2022",
  "قانون تنظيم مهنة الكاتب بالعدل الاتحادي": "20/2022",
  "قانون تنظيم مهنة الترجمة الاتحادي": "22/2022",
};

/** Arabic law name → jurisdiction code. Federal laws default to "AE". */
export const LAW_JURISDICTIONS: Record<string, string> = {
  "قانون إيجار العقارات في إمارة دبي": "AE-DU",
  "تسجيل عقود الإيجار في دبي (إيجاري)": "AE-DU",
  "توثيق عقود الإيجار في أبوظبي": "AE-AZ",
  "قانون الزواج المدني في أبوظبي": "AE-AZ",
};

/**
 * Effective dates for the headline laws (UAE Legislation Portal metadata,
 * verified 2026-12-21). Used only as a default when an article does not
 * set its own `effectiveFrom`.
 */
export const LAW_EFFECTIVE_DATES: Record<string, string> = {
  "قانون تنظيم علاقات العمل الاتحادي": "2022-02-02",
  "قانون المعاملات المدنية الاتحادي": "2026-06-01",
  "قانون الشركات التجارية الاتحادي": "2022-01-02",
  "قانون الإثبات في المعاملات المدنية والتجارية الاتحادي": "2023-01-02",
  "قانون الإجراءات المدنية الاتحادي": "2023-01-02",
  "قانون حماية المستهلك الاتحادي": "2020-12-15",
  "قانون تنظيم السير والمرور الاتحادي": "2025-03-29",
};

/**
 * Official source URLs (UAE Legislation Portal legislation pages).
 * The Arabic official text prevails over any excerpt stored here.
 */
export const LAW_SOURCE_URLS: Record<string, string> = {
  "قانون تنظيم علاقات العمل الاتحادي": "https://uaelegislation.gov.ae/en/legislations/1541",
  "قانون المعاملات المدنية الاتحادي": "https://uaelegislation.gov.ae/en/legislations/4011",
  "قانون الشركات التجارية الاتحادي": "https://uaelegislation.gov.ae/en/legislations/1542",
  "قانون الإثبات في المعاملات المدنية والتجارية الاتحادي": "https://uaelegislation.gov.ae/en/legislations/1612",
  "قانون الإجراءات المدنية الاتحادي": "https://uaelegislation.gov.ae/en/legislations/1602",
  "قانون حماية المستهلك الاتحادي": "https://uaelegislation.gov.ae/en/legislations/1455",
  "قانون تنظيم السير والمرور الاتحادي": "https://uaelegislation.gov.ae/en/legislations/2598",
  "قانون إيجار العقارات في إمارة دبي": "https://dubai.gov.ae",
  "تسجيل عقود الإيجار في دبي (إيجاري)": "https://dubai.gov.ae",
  "توثيق عقود الإيجار في أبوظبي": "https://www.abudhabi.gov.ae",
  "قانون الزواج المدني في أبوظبي": "https://www.abudhabi.gov.ae",
  "قانون حماية البيانات الشخصية الاتحادي": "https://uaelegislation.gov.ae/en/legislations/1972",
  "قانون الوساطة والتوفيق في المنازعات المدنية والتجارية الاتحادي": "https://uaelegislation.gov.ae/en/legislations/2121",
  "قانون المعاملات الإلكترونية وخدمات الثقة الاتحادي": "https://uaelegislation.gov.ae/en/legislations/1539",
  "قانون العلامات التجارية الاتحادي": "https://uaelegislation.gov.ae/en/legislations/1535",
  "قانون حقوق المؤلف والحقوق المجاورة الاتحادي": "https://uaelegislation.gov.ae/en/legislations/1534",
  "قانون المسؤولية الطبية الاتحادي": "https://uaelegislation.gov.ae/en/legislations/1192",
  "قانون مكافحة الشائعات والجرائم الإلكترونية الاتحادي": "https://uaelegislation.gov.ae/en/legislations/1526",
  "قانون الإفلاس الاتحادي": "https://uaelegislation.gov.ae/en/legislations/1032",
  "قانون التحكيم الاتحادي": "https://uaelegislation.gov.ae/en/legislations/1069",
  "قانون إنشاء وتنظيم جمعيات ملاك العقارات الاتحادي": "https://uaelegislation.gov.ae/en/legislations/1977",
  "قانون تنظيم الوكالات التجارية الاتحادي": "https://uaelegislation.gov.ae/en/legislations/1617",
  "قانون مكافحة الغش التجاري الاتحادي": "https://uaelegislation.gov.ae/en/legislations/2151",
  "قانون تنظيم الاستخدام المدني للطائرات بدون طيار والأنشطة المرتبطة بها الاتحادي": "https://uaelegislation.gov.ae/en/legislations/1587",
  "قانون الحماية من العنف الأسري الاتحادي": "https://uaelegislation.gov.ae/en/legislations/2580",
  "قانون العمالة المنزلية الاتحادي": "https://uaelegislation.gov.ae/en/legislations/1593",
  "قانون دخول وإقامة الأجانب الاتحادي": "https://uaelegislation.gov.ae/en/legislations/1528",
  "قانون الضريبة على الشركات والأعمال الاتحادي": "https://uaelegislation.gov.ae/en/legislations/1582",
  "قانون المعاملات التجارية الاتحادي": "https://uaelegislation.gov.ae/en/legislations/1610",
  "قانون تنظيم مهنة الكاتب بالعدل الاتحادي": "https://uaelegislation.gov.ae/en/legislations/1563",
  "قانون تنظيم مهنة الترجمة الاتحادي": "https://uaelegislation.gov.ae/en/legislations/1568",
};

/**
 * Materialise the v2 fields on every article. Called by the seed / ingest
 * scripts before upserting. Keeps the seed file terse.
 *
 * Defaults applied:
 *   - jurisdictionCode: from LAW_JURISDICTIONS (default "AE")
 *   - lawNameEn:   from LAW_NAME_TRANSLATIONS
 *   - lawNumber:   from LAW_NUMBERS
 *   - status:      "in_force" if not set
 *   - effectiveFrom: from LAW_EFFECTIVE_DATES
 *   - sourceUrl:   from LAW_SOURCE_URLS (may be undefined)
 *   - lastCheckedAt: today (UTC, ISO date)
 */
export function withCorpusDefaults<T extends CorpusArticle>(a: T): T & {
  jurisdictionCode: string;
  lawNameEn: string | undefined;
  lawNumber: string | undefined;
  status: LegalCorpusStatus;
  effectiveFrom: string | undefined;
  sourceUrl: string | undefined;
  lastCheckedAt: string;
} {
  return {
    ...a,
    jurisdictionCode: a.jurisdictionCode ?? LAW_JURISDICTIONS[a.lawName] ?? "AE",
    lawNameEn: a.lawNameEn ?? LAW_NAME_TRANSLATIONS[a.lawName],
    lawNumber: a.lawNumber ?? LAW_NUMBERS[a.lawName],
    status: a.status ?? "in_force",
    effectiveFrom: a.effectiveFrom ?? LAW_EFFECTIVE_DATES[a.lawName],
    sourceUrl: a.sourceUrl ?? LAW_SOURCE_URLS[a.lawName],
    lastCheckedAt: a.lastCheckedAt ?? new Date().toISOString(),
  };
}

/** Short human-readable label used in seed/ingest logs. */
export function describeArticle(a: CorpusArticle): string {
  return `${a.id} (${a.lawNumber ?? a.lawName} ${a.articleNumber ?? ""})`.trim();
}

export const CORPUS: CorpusArticle[] = [
  // =========================================================
  // LABOR — قانون تنظيم علاقات العمل الاتحادي (مرسوم بقانون 33/2021)
  // Portal: legislations/1541 — effective 2022-02-02 (as amended)
  // =========================================================
  {
    id: "labor-art9-probation",
    lawName: "قانون تنظيم علاقات العمل الاتحادي",
    lawType: "labor",
    articleNumber: "المادة 9",
    title: "فترة الاختبار",
    content: "يجوز لصاحب العمل تعيين العامل تحت الاختبار لمدة لا تتجاوز ستة أشهر من تاريخ مباشرة العمل، وله إنهاء خدمته خلالها بعد إخطار العامل كتابياً قبل موعد الإنهاء بما لا يقل عن 14 يوماً. لا يجوز تعيين العامل تحت الاختبار أكثر من مرة لدى صاحب عمل واحد.",
  },
  {
    id: "labor-art16-obligations",
    lawName: "قانون تنظيم علاقات العمل الاتحادي",
    lawType: "labor",
    articleNumber: "المادة 16",
    title: "التزامات العامل",
    content: "يلتزم العامل بأداء العمل شخصياً وفق العقد وتوجيهات صاحب العمل، وحسن السلوق والأمانة والنزاهة المهنية، والحفاظ على وسائل الإنتاج وأدوات العمل، والمحافظة على أسرار العمل.",
  },
  {
    id: "labor-art29-annual-leave",
    lawName: "قانون تنظيم علاقات العمل الاتحادي",
    lawType: "labor",
    articleNumber: "المادة 29",
    title: "الإجازة السنوية",
    content: "يستحق العامل إجازة سنوية مدفوعة الأجر لا تقل عن 30 يوماً عن كل سنة من سنوات خدمته الممتدة. ومن تجاوزت خدمته ستة أشهر ولم تبلغ سنة كاملة يستحق يومين عن كل شهر، وما تبقّى من آخر سنة عند انتهاء الخدمة قبل استنفاد الرصيد.",
  },
  {
    id: "labor-art30-maternity",
    lawName: "قانون تنظيم علاقات العمل الاتحادي",
    lawType: "labor",
    articleNumber: "المادة 30",
    title: "إجازة الوضع",
    content: "تستحق العاملة إجازة وضع لمدة 60 يوماً: أول 45 يوماً بأجر كامل، والـ15 يوماً التالية بنصف أجر. وإذا عانت بعدها من مرض بسبب الحمل أو الولادة يمنعها من العودة، جاز تغيّبها دون أجر لمدة لا تتجاوز 45 يوماً متصلة أو متقطعة بموجب شهادة طبية.",
  },
  {
    id: "labor-art31-sick-leave",
    lawName: "قانون تنظيم علاقات العمل الاتحادي",
    lawType: "labor",
    articleNumber: "المادة 31",
    title: "الإجازة المرضية",
    content: "على العامل المريض إخطار صاحب العمل أو ممثله بمرضه خلال ثلاثة أيام عمل كحد أقصى وتقديم تقرير طبي من السلطة الطبية المختصة. لا يستحق العامل إجازة مرضية مدفوعة خلال فترة الاختبار، وبعدها يستحق إجازة مرضية لا تتجاوز 90 يوماً متصلة أو متقطعة خلال السنة الواحدة وفق الشروط النظامية.",
  },
  {
    id: "labor-art47-unlawful-termination",
    lawName: "قانون تنظيم علاقات العمل الاتحادي",
    lawType: "labor",
    articleNumber: "المادة 47",
    title: "الفصل التعسفي",
    content: "يُعد إنهاء خدمة العامل تعسفياً إذا كان بسبب تقديمه شكوى جدية إلى الوزارة أو رفع دعوى ضد صاحب العمل ثبت صحتها. وعند ثبوت التعسف يلتزم صاحب العمل بدفع تعويض عادل للعامل تقدّره المحكمة المختصة.",
  },
  {
    id: "labor-art51-gratuity",
    lawName: "قانون تنظيم علاقات العمل الاتحادي",
    lawType: "labor",
    articleNumber: "المادة 51",
    title: "مكافأة نهاية الخدمة للعامل بدوام كامل",
    content: "يستحق العامل الأجنبي بدوام كامل أكمل سنة أو أكثر من الخدمة المستمرة مكافأة نهاية خدمة تُحسب على أساس الأجر الأساسي: أجر 21 يوماً عن كل سنة من السنوات الخمس الأولى، وأجر 30 يوماً عن كل سنة زائدة على ذلك.",
  },

  // =========================================================
  // CIVIL — قانون المعاملات المدنية الاتحادي (مرسوم بقانون 25/2025)
  // Portal: legislations/4011 — gazette 809 (2025-10-14), effective 2026-06-01
  // =========================================================
  {
    id: "civil-art121-negotiations",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 121",
    title: "المفاوضات وواجب الإفصاح",
    content: "يجب أن تتم مفاوضات ما قبل التعاقد وسلوكها وإنهاؤها وفق مقتضيات حسن النية، مع التزام بالإفصاح عن المعلومات الجوهرية التي يعلمها أحد الطرفين ويجهلها الآخر ويترتب عليها قرار التعاقد.",
  },
  {
    id: "civil-art125-offer-acceptance",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 125",
    title: "الإيجاب والقبول",
    content: "الإيجاب والقبول تعبير عن الإرادة لإبرام العقد؛ ما صدر أولاً يُعد إيجاباً وما صدر لاحقاً قبولاً، وينعقد العقد بتوافق الإيجاب والقبول مع مراعاة أي شروط خاصة يقررها القانون. وإذا اقترن القبول بما يُضيف أو يقيّد أو يعدّل الإيجاب عُدّ إيجاباً جديداً وفق الحكم النظامي.",
  },
  {
    id: "civil-good-faith-interpretation",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: null,
    title: "تفسير العقد وحسن النية",
    content: "يُفسَّر العقد بما يحقق العدالة وحسن النية بين المتعاقدين، وتُفسَّر الالتزامات بحسب الظروف المحيطة بوقت إبرام العقد، ويُحمل الغموض والإبهام على الطرف الذي يتحمل عبء الالتزام أو الطرف الأضعف في العقد.",
  },
  {
    id: "civil-art260-property-damage",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 260",
    title: "إتلاف مال الغير",
    content: "من أتلف مال غيره أو أضرّ به — ولو كان فاقد التمييز — التزم بتعويض مثله إن كان مثلياً وقيمته إن كان قيمياً، مع مراعاة أحكام التعويض العامة. وإذا كان التلف جزئياً التزم بنقص القيمة، وللمالك عند جسامة النقص خيار قبول التعويض أو ترك المال المتلف وأخذ قيمته.",
  },
  {
    id: "civil-art266-principal-liability",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 266",
    title: "مسؤولية المتبوع عن أفعال التابع",
    content: "يسأل المتبوع عن الضرر الناتج عن فعل تابعِه الضار متى وقع أثناء أداء الوظيفة أو بسببها، وتتحقق علاقة التبعية متى كان للمتبوع سلطة فعلية في الرقابة والتوجيه ولو لم يكن حراً في اختيار تابعِه. وللمسؤول عن فعل الغير حق الرجوع على من أحدث الضرر بقدر مسؤوليته (المادة 267).",
  },
  {
    id: "civil-art685-lease-definition",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "rental",
    articleNumber: "المادة 685",
    title: "تعريف عقد الإيجار",
    content: "الإيجار عقد يلتزم به المؤجر أن يمكن المستأجر من الانتفاع بشيء معين لمدة معينة مقابل أجرة معلومة.",
  },
  {
    id: "civil-art687-lease-lessor-right",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "rental",
    articleNumber: "المادة 687",
    title: "حق المؤجر في التصرف فيما يؤجّره",
    content: "يشترط لنفاذ عقد الإيجار أن يكون المؤجر أو من يمثّله مختصاً بالتصرف في الشيء المؤجَّر، وإلا كان الإيجار قابلاً للإبطال وفق الأحكام النظامية.",
  },
  {
    id: "civil-art867-agency-form",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 867",
    title: "شكل الوكالة",
    content: "تخضع الوكالة للشكل الذي يتطلبه التصرف القانوني موضوع الوكالة، ما لم يُتفق على غير ذلك.",
  },
  {
    id: "civil-art868-agency-validity",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 868",
    title: "شروط صحة الوكالة",
    content: "يشترط لصحة الوكالة: أن يكون الموكل مختصاً بالتصرف في موضوع الوكالة استقلالاً، وأن يكون الوكيل أهلاً للقيام بالتصرف الموكَّل فيه، وأن يكون موضوع الوكالة معلوماً وقابلاً للإنابة.",
  },
  {
    id: "civil-art870-special-agency",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 870",
    title: "الوكالة الخاصة",
    content: "كل تصرف ليس من أعمال الإدارة والحفظ يستلزم وكالة خاصة تُحدد نوع التصرف والتصرفات التي تستلزمها، ولا سيما في الهبة والبيع والصلح والرهن ونحوها.",
  },
  {
    id: "civil-25-2025-transition",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: null,
    title: "النفاذ والانتقال من القانون السابق",
    content: "صدر قانون المعاملات المدنية الجديد بالمرسوم بقانون اتحادي رقم 25 لسنة 2025، ونُشر في الجريدة الرسمية رقم 809 بتاريخ 14 أكتوبر 2025، ويعمل به اعتباراً من 1 يونيو 2026، ليحل محل أحكام القانون الاتحادي السابق في المعاملات المدنية. عند الاستشهاد بأحكام إيجار أو وكالة أو مسؤولية سابقة على هذا التاريخ يجب التحقق من الحكم الانتقالي للنص الأصلي.",
  },

  // =========================================================
  // COMPANIES — قانون الشركات التجارية الاتحادي (مرسوم بقانون 32/2021)
  // Portal: legislations/1542 — effective 2022-01-02
  // =========================================================
  {
    id: "companies-art9-forms",
    lawName: "قانون الشركات التجارية الاتحادي",
    lawType: "commercial",
    articleNumber: "المادة 9",
    title: "أشكال الشركات",
    content: "تتخذ الشركة أحد الأشكال الآتية: شركة التضامن، وشركة التوصية البسيطة، والشركة ذات المسؤولية المحدودة، وشركة المساهمة العامة، وشركة المساهمة الخاصة. وكل شركة لا تتخذ أحد هذه الأشكال تُعد باطلة، ويسأل المتعاقدون باسمها شخصياً وبالتضامن عن التزاماتها.",
  },
  {
    id: "companies-art9-nationality",
    lawName: "قانون الشركات التجارية الاتحادي",
    lawType: "commercial",
    articleNumber: "المادة 9/3",
    title: "جنسية الشركة",
    content: "كل شركة تُؤسس في الدولة — بما في ذلك شركات المناطق الحرة والمناطق المالية الحرة — تتمتع بجنسية الدولة.",
  },
  {
    id: "companies-art14-moa",
    lawName: "قانون الشركات التجارية الاتحادي",
    lawType: "commercial",
    articleNumber: "المادة 14",
    title: "مذكرة التفاهم (عقد التأسيس)",
    content: "تُحرَّر مذكرة تفاهم الشركة وأي تعديل عليها باللغة العربية وتُعتمد من السلطة المختصة وإلا كانت باطلة؛ وإذا حُررت بلغة أجنبية إلى جانب العربية كانت العربية هي السائدة والمعمول بها.",
  },
  {
    id: "companies-art18-capital",
    lawName: "قانون الشركات التجارية الاتحادي",
    lawType: "commercial",
    articleNumber: "المادة 18",
    title: "المساهمة في رأس المال",
    content: "إذا كانت حصة الشريك حق ملكية أو حقاً عينياً آخر يُنقل إلى الشركة، سأل عنها وفق أحكام عقد البيع من حيث نقل الملكية وضمان الحصة من الهلاك أو الاستحقاق أو العيب الظاهر، ما لم يُتفق على غير ذلك.",
  },
  {
    id: "companies-art27-auditor",
    lawName: "قانون الشركات التجارية الاتحادي",
    lawType: "commercial",
    articleNumber: "المادة 27",
    title: "مدقق الحسابات والقوائم المالية",
    content: "يكون لشركات المساهمة والشركات ذات المسؤولية المحدودة مدقق حسابات واحد أو أكثر لمراجعة حساباتها سنوياً، وتعد الشركة قوائم مالية سنوية (ميزانية وربح وخسارة) وفق المعايير المحاسبية الدولية بما يعطي صورة واضحة ودقيقة عن أرباحها وخسائرها.",
  },

  // =========================================================
  // EVIDENCE — قانون الإثبات في المعاملات المدنية والتجارية (35/2022)
  // Portal: legislations/1612 — effective 2023-01-02
  // =========================================================
  {
    id: "evidence-art1-burden",
    lawName: "قانون الإثبات في المعاملات المدنية والتجارية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 1",
    title: "عبء الإثبات",
    content: "المدعي حق إثبات دعواه، والمدعى عليه حق نفيها؛ والوقائع التي يتعين إثباتها هي التي يترتب عليها الحكم في النزاع وفق الأدلة المقبولة نظاماً.",
  },
  {
    id: "evidence-art53-electronic",
    lawName: "قانون الإثبات في المعاملات المدنية والتجارية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 53",
    title: "الدليل الإلكتروني — مفهومه",
    content: "الدليل الإلكتروني — مع مراعاة التشريعات الأخرى السارية — أي دليل مستمد من بيانات أو معلومات تُنشأ أو تُخزّن أو تُستخرج أو تُنسخ أو تُرسل أو تُبلَّغ أو تُتلقّى بوسائل تقنية المعلومات على أي وسيط، ويمكن استرجاعها بشكل مفهوم.",
  },
  {
    id: "evidence-art54-types",
    lawName: "قانون الإثبات في المعاملات المدنية والتجارية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 54",
    title: "صور الدليل الإلكتروني",
    content: "يشمل الدليل الإلكتروني: السجل الإلكتروني، والمحرر الإلكتروني، والتوقيع الإلكتروني، والختم الإلكتروني، وسائر مخرجات تقنية المعلومات المحددة نظاماً.",
  },

  // =========================================================
  // CIVIL PROCEDURE — قانون الإجراءات المدنية الاتحادي (42/2022)
  // Portal: legislations/1602 — effective 2023-01-02
  // =========================================================
  {
    id: "procedure-art7-service-hours",
    lawName: "قانون الإجراءات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 7",
    title: "أوقات التبليغ والتنفيذ",
    content: "يُجرى التبليغ أو أي إجراء تنفيذي بواسطة المحضر أو مأمور التنفيذ بين الساعة السابعة صباحاً والتاسعة مساءً، ولا يتم في أيام العطلات الرسمية إلا في حالة الاستعجال وبإذن القاضي المشرف أو رئيس المحكمة المختصة أو قاضي الأمور المستعجلة. ويجوز التبليغ بوسائل الاتصال الحديثة وفق الضوابط النظامية.",
  },
  {
    id: "procedure-service-statewide",
    lawName: "قانون الإجراءات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: null,
    title: "التبليغ في جميع أنحاء الدولة",
    content: "يجوز إجراء التبليغ في جميع أنحاء الدولة دون التقيد بقواعد الاختصاص المكاني، ويُعد مأمور التبليغ المعتمد في هذا الشأن بمثابة محضر فيما يخص إجراءات التبليغ في نطاق اختصاصه.",
  },
  {
    id: "procedure-art13-nullity",
    lawName: "قانون الإجراءات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 13",
    title: "بطلان الإجراءات",
    content: "يكون الإجراء باطلاً إذا نُص على بطلانه صراحة في القانون، أو إذا شاب الإجراء عيب جوهري لم تتحقق معه غايته. ولا يُقضى بالبطلان رغم النص عليه إذا تحققت غاية الإجراء في جميع الأحوال.",
  },
  {
    id: "procedure-art80-hearing",
    lawName: "قانون الإجراءات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 80",
    title: "استدعاء الخصوم وترتيب المرافعة",
    content: "يُستدعى الخصوم ويُنادى عليهم بواسطة المحضر في التاريخ المحدد لنظر الجلسة، والمدعي أحق بالكلام أولاً ما لم يقرّ المدعى عليه بوقائع الدعوى ويدّعِ أسباباً قانونية أخرى فتكون له الأولوية. ولصاحب الحق في الكلام أولاً عرض دعواه أو دفاعه وأدلته قبل الطرف الآخر.",
  },

  // =========================================================
  // CONSUMER — قانون حماية المستهلك الاتحادي (15/2020)
  // Portal: legislations/1455
  // =========================================================
  {
    id: "consumer-art1-definitions",
    lawName: "قانون حماية المستهلك الاتحادي",
    lawType: "consumer",
    articleNumber: "المادة 1",
    title: "خدمات ما بعد البيع والتضليل",
    content: "خدمات ما بعد البيع تعني العناية بالسلعة أو الخدمة بما يحفظ جودتها، وتشمل الصيانة وقطع الغيار والدعم الفني، مع التزام المزود بإصلاح العيب أو إعادة تقديم الخدمة أو استبدال السلعة خلال مدة محددة. ويُعد التضليل إعلان سلعة أو خدمة بمعلومات مضللة أو إغفال معلومات جوهرية تحمل المستهلك على التعاقد لولاها، ويُعد من قبيل التضليل الإعلان عن جوائز أو تخفيضات وهمية.",
  },
  {
    id: "consumer-art12-flaw",
    lawName: "قانون حماية المستهلك الاتحادي",
    lawType: "consumer",
    articleNumber: "المادة 12",
    title: "العيب في السلعة أو الخدمة",
    content: "عند اكتشاف عيب في السلعة أو الخدمة يُلزم المزود بإصلاحه أو استبدال السلعة أو استردادها ورد ثمنها أو إعادة تقديم الخدمة دون مقابل، وفق ما تحدده اللائحة التنفيذية للقانون.",
  },
  {
    id: "consumer-art13-recurrence",
    lawName: "قانون حماية المستهلك الاتحادي",
    lawType: "consumer",
    articleNumber: "المادة 13",
    title: "تكرار العيب",
    content: "إذا تكرر العيب نفسه في السلعة ثلاث مرات خلال السنة الأولى من تسليمها للمستهلك وكان يؤثر جوهرياً في جودة وظيفتها، تطبق على المزود الالتزامات المقررة نظاماً لمعالجة التكرار وفق اللائحة التنفيذية.",
  },

  // =========================================================
  // TRAFFIC — قانون تنظيم السير والمرور الاتحادي (مرسوم بقانون 14/2024)
  // Portal: legislations/2598 — issued 2024-09-30
  // =========================================================
  {
    id: "traffic-art3-classification",
    lawName: "قانون تنظيم السير والمرور الاتحادي",
    lawType: "traffic",
    articleNumber: "المادة 3",
    title: "تصنيف المركبات",
    content: "تحدد اللائحة التنفيذية لهذا المرسوم بقانون تصنيف المركبات بأنواعها ومواصفاتها ومعاييرها، وتصنيف وسائل النقل الشخصية.",
  },
  {
    id: "traffic-art4-signs",
    lawName: "قانون تنظيم السير والمرور الاتحادي",
    lawType: "traffic",
    articleNumber: "المادة 4",
    title: "التزام مستخدمي الطريق بقواعد المرور",
    content: "على كل مستخدم للطريق مراعاة علامات وقواعد وآداب المرور المنظمة للسير، والامتثال لأوامر وتعليمات عضو السلطة المختصة بالمرور أو من تخوّله السلطة بأعمال ذات صلة بتنظيم المرور.",
  },
  {
    id: "traffic-art34-plate-misuse",
    lawName: "قانون تنظيم السير والمرور الاتحادي",
    lawType: "traffic",
    articleNumber: "المادة 34",
    title: "عقوبة إساءة استعمال لوحة المركبة",
    content: "يُعاقب بالحبس وبغرامة لا تقل عن 20,000 درهم أو بإحدى العقوبتين كل من زوّر لوحة مركبة أو قلّدها أو استعمل لوحة مزوّرة أو مقلّدة، أو شوّه بيانات اللوحة أو طمسها أو غيّرها أثناء الاستعمال، أو سمح لغيره باستعمال لوحة يعلم طمسها أو تشويهها أو تغييرها، أو نقل لوحة من مركبة إلى أخرى دون موافقة سلطة الترخيص.",
  },

  // =========================================================
  // FAMILY — الأحوال الشخصية (verified:false — re-verify before citing)
  // =========================================================
  {
    id: "family-41-2024-scope",
    lawName: "قانون الأحوال الشخصية الاتحادي",
    lawType: "family",
    articleNumber: null,
    title: "نطاق قانون الأحوال الشخصية الاتحادي",
    content: "يُعد المرسوم بقانون اتحادي رقم 41 لسنة 2024 بشأن إصدار قانون الأحوال الشخصية المرجع الاتحادي العام لمسائل الأسرة في الدولة فيما لم تختص به إمارة بتشريع محلي، وتسري أحكامه على الوقائع من تاريخ نفاذه وفق أحكامه الانتقالية. قبل الاعتماد على أي حكم تفصيلي يجب الرجوع إلى النص الرسمي المنشور في بوابة التشريعات.",
    metadata: { source: "UAE Legislation Portal (reference in Cabinet Resolution 142/2026)", verified: false },
  },
  {
    id: "family-41-2022-civil",
    lawName: "قانون الأحوال الشخصية المدنية الاتحادي",
    lawType: "family",
    articleNumber: null,
    title: "الأحوال الشخصية المدنية لغير المسلمين",
    content: "نظّم المرسوم بقانون اتحادي رقم 41 لسنة 2022 بشأن الأحوال الشخصية المدنية الزواج المدني والطلاق المدني لغير المسلمين وبعض أحكام الأسرة والتركات في نطاقه، وذلك أمام المحاكم المختصة وفق إجراءات كل إمارة. قبل الاعتماد على أي حكم تفصيلي يجب الرجوع إلى النص الرسمي المنشور في بوابة التشريعات.",
    metadata: { source: "UAE Legislation Portal (reference in Cabinet Resolution 142/2026)", verified: false },
  },

  // =========================================================
  // DATA PROTECTION — حماية البيانات الشخصية الاتحادي (45/2021)
  // =========================================================
  {
    id: "pdpl-45-2021-scope",
    lawName: "قانون حماية البيانات الشخصية الاتحادي",
    lawType: "social",
    articleNumber: null,
    title: "حماية البيانات الشخصية في الإمارات",
    content: "أصدر القانون الاتحادي بمرسوم رقم 45 لسنة 2021 قانون حماية البيانات الشخصية الاتحادي، الذي ينظم معالجة البيانات الشخصية وحقوق أصحابها والتزامات المتحكمين والمعالجين، وتُستكمل أحكامه باللوائح والقرارات التنفيذية الصادرة عن الجهات المختصة. عند جمع بيانات شخصية في خدمة قانونية يجب تحديد الغرض والأساس القانوني للمعالجة ومدة الاحتفاظ وفق القانون.",
    metadata: { source: "UAE Legislation Portal", verified: false },
  },

  // =========================================================
  // DUBAI LOCAL — rental registration & committee (verified:false)
  // =========================================================
  {
    id: "dubai-rental-committee",
    lawName: "قانون إيجار العقارات في إمارة دبي",
    lawType: "rental",
    jurisdictionCode: "AE-DU",
    articleNumber: null,
    title: "لجنة فض المنازعات الإيجارية في دبي",
    content: "في إمارة دبي تُنظَّم العلاقة بين المؤجر والمستأجر بقانون تنظيم العلاقة بين المؤجرين والمستأجرين وتعديلاته، وتختص لجنة فض المنازعات الإيجارية بنظر منازعات الإيجار السكني والتجاري في الإمارة، ولا يُقبل نظر دعوى إخلاء أو مطالبة إيجارية قبل استيفاء متطلبات التسجيل والاختصاص المقررة لدى الجهات المختصة في دبي.",
    metadata: { source: "Dubai official portals (dubai.gov.ae)", verified: false },
  },
  {
    id: "dubai-ejari-registration",
    lawName: "تسجيل عقود الإيجار في دبي (إيجاري)",
    lawType: "rental",
    jurisdictionCode: "AE-DU",
    articleNumber: null,
    title: "تسجيل عقد الإيجار بنظام إيجاري",
    content: "يجب تسجيل عقود الإيجار السكنية والتجارية في إمارة دبي بنظام إيجاري التابع لدائرة الأراضي والأملاك في دبي، ويُعتد بالعقد المسجل مرجعاً للعلاقة بين الطرفين لدى الجهات الرسمية ولجنة فض المنازعات الإيجارية. احتفظ بنسخة عقد إيجاري وإيصالات السداد عند أي نزاع.",
    metadata: { source: "Dubai Land Department / dubai.gov.ae", verified: false },
  },

  // =========================================================
  // ABU DHABI LOCAL — Tawtheeq & civil marriage (verified:false)
  // =========================================================
  {
    id: "abudhabi-tawtheeq",
    lawName: "توثيق عقود الإيجار في أبوظبي",
    lawType: "rental",
    jurisdictionCode: "AE-AZ",
    articleNumber: null,
    title: "توثيق عقد الإيجار بنظام توثيق",
    content: "في إمارة أبوظبي تُوثَّق عقود الإيجار بنظام توثيق التابع للجهات البلدية المختصة في الإمارة، ويُعتد بالتوثيق مرجعاً رسمياً للعلاقة الإيجارية أمام الجهات الحكومية والمحاكم. احتفظ بنسخة التوثيق وإيصالات السداد عند أي نزاع.",
    metadata: { source: "Abu Dhabi official portals (abudhabi.gov.ae)", verified: false },
  },
  {
    id: "abudhabi-civil-marriage",
    lawName: "قانون الزواج المدني في أبوظبي",
    lawType: "family",
    jurisdictionCode: "AE-AZ",
    articleNumber: null,
    title: "الزواج المدني لغير المسلمين في أبوظبي",
    content: "نظّم قانون أبوظبي رقم 14 لسنة 2021 الزواج المدني وإجراءاته لغير المسلمين في إمارة أبوظبي، بما يشمل توثيق الزواج المدني وآثاره ومسائل حضانة الأطفال المشتركة في نطاقه، أمام المحاكم المختصة في الإمارة. قبل الاعتماد على أي حكم تفصيلي يجب الرجوع إلى النص الرسمي المنشور لدى الجهات الرسمية في أبوظبي.",
    metadata: { source: "Abu Dhabi official portals (abudhabi.gov.ae)", verified: false },
  },

  // =========================================================
  // RAG-VERIFIED FEDERAL ARTICLES — official English texts on
  // uaelegislation.gov.ae (exported via legal-rag/data/site-export/federal.csv,
  // checked 2026-12-27). Arabic summaries only; the official Arabic text
  // prevails — always surface `sourceUrl`.
  // =========================================================
  {
    id: "mediation-40-2023-art23-settlement-ratification",
    lawName: "قانون الوساطة والتوفيق في المنازعات المدنية والتجارية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 23",
    title: "التصديق على اتفاق التسوية الناتج عن الوساطة",
    content: "إذا توصل أطراف الوساطة إلى تسوية كاملة أو جزئية، يرفع الوسيط تقريراً واتفاق التسوية الموقع إلى المركز للتصديق، ويحيلهما المركز إلى المحكمة المختصة خلال ثلاثة أيام عمل. وتُصدّق المحكمة الاتفاق وتصدر قراراً بإنهاء النزاع في جلسة تُعقد خلال سبعة أيام عمل من استلام الاتفاق، ويصبح الاتفاق بعد التصديق سنداً للتنفيذ.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/2121" },
  },
  {
    id: "mediation-40-2023-art14-court-referral",
    lawName: "قانون الوساطة والتوفيق في المنازعات المدنية والتجارية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 14",
    title: "قرار الإحالة إلى الوساطة ووقف المواعيد",
    content: "للمحكمة المختصة أن تصدر قراراً بإحالة النزاع إلى الوساطة في أي مرحلة من مراحل الدعوى بناءً على اقتراحها بموافقة الطرفين أو بطلبهما أو عملاً باتفاق الوساطة. ولا تتجاوز مدة الوساطة ثلاثة أشهر من إخطار الوسيط، مع جواز تجديدها مرة واحدة بقرار من المحكمة وبموافقة جميع الأطراف، وتُوقف جميع الآجال والمواعيد القانونية والقضائية صدور قرار الإحالة حتى إغلاق الوساطة.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/2121" },
  },
  {
    id: "e-transactions-46-2021-art5-electronic-documents",
    lawName: "قانون المعاملات الإلكترونية وخدمات الثقة الاتحادي",
    lawType: "commercial",
    articleNumber: "المادة 5",
    title: "الحجية القانونية للمحرر الإلكتروني",
    content: "لا يفقد المحرر الإلكتروني قوته القانونية أو قابلية التنفيذ لمجرد كونه بصيغة إلكترونية، ولا تفقد البيانات الواردة فيه حجيتها إذا كانت تفاصيلها قابلة للاطلاع في نظام المعلومات الإلكتروني للمنشئ مع إشارة المحرر إلى طريقة هذا الاطلاع. ولا يُلزم أحد باستخدام المحرر الإلكتروني بدون موافقته، ويُستدل على الموافقة من أي سلوك يدل عليها.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/1539" },
  },
  {
    id: "e-transactions-46-2021-art10-electronic-contracts",
    lawName: "قانون المعاملات الإلكترونية وخدمات الثقة الاتحادي",
    lawType: "commercial",
    articleNumber: "المادة 10",
    title: "إنشاء العقود وصحتها بالإلكترونية",
    content: "يجوز التعبير عن الإيجاب والقبول لأغراض التعاقد بالوسائل الإلكترونية، ولا يفقد العقد صحته أو ثقلته الإثباتية أو قابليته للتنفيذ لمجرد إبرامه في صورة محرر إلكتروني واحد أو أكثر.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/1539" },
  },
  {
    id: "pdpl-45-2021-art9-breach-notification",
    lawName: "قانون حماية البيانات الشخصية الاتحادي",
    lawType: "social",
    articleNumber: "المادة 9",
    title: "الإبلاغ عن خرق البيانات الشخصية",
    content: "على المتحكم عند علمه بأي خرق أو اعتداء على البيانات الشخصية يمسّ الخصوصية أو السرية أو الأمن أن يبلّغ المكتب وفق الإجراءات والمدد المقررة لائحةً التنفيذية، مرفقاً به وصفاً لطبيعة الخرق وأسبابه وعدد السجلات المتأثرة وبيانات مسؤول حماية البيانات والآثار المتوقعة والتدابير التصحيحية. كما يخطر صاحب البيانات متى كان الخرق يمسّ خصوصيته أو سرية بياناته، وعلى المعالج إخطار المتحكم فور علمه بالخرق.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/1972" },
  },
  {
    id: "trademarks-36-2021-art21-protection-renewal",
    lawName: "قانون العلامات التجارية الاتحادي",
    lawType: "commercial",
    articleNumber: "المادة 21",
    title: "مدة حماية العلامة التجارية وتجديدها",
    content: "تكون مدة الحماية الناتجة عن تسجيل العلامة التجارية عشر سنوات تبدأ من تاريخ تقديم طلب التسجيل. وإذا رغب صاحب الحق في تجديد الحماية لمدد مماثلة، يقدّم طلب التجديد إلى الوزارة خلال المدد والشروط والإجراءات المبينة في اللائحة التنفيذية، ويُجدَّد التسجيل دون إعادة فحص ويُعلَن في نشرة الوزارة.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/1535" },
  },
  {
    id: "copyright-38-2021-art7-authorization",
    lawName: "قانون حقوق المؤلف والحقوق المجاورة الاتحادي",
    lawType: "commercial",
    articleNumber: "المادة 7",
    title: "الترخيص باستعمال المصنف",
    content: "لا يجوز استعمال المصنف بأي طريقة إلا بإذن المؤلف أو خلفه أو صاحب حقوق المؤلف، ويشمل ذلك الاستنساخ بما في ذلك التنزيل والتخزين الإلكتروني، والعرض أو البث أو إعادة البث أو الأداء أو الإتاحة للجمهور أو الترجمة أو التعديل أو الإيجار أو الإعارة أو النشر بأي وسيلة، بما في ذلك عبر الحواسيب وشبكات المعلومات والاتصالات.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/1534" },
  },
  {
    id: "medical-liability-4-2016-art19-complaints",
    lawName: "قانون المسؤولية الطبية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 19",
    title: "مسار الشكاوى المتعلقة بالخطأ الطبي",
    content: "تُقدَّم أو تُحال جميع الشكاوى المتعلقة بحالات الخطأ الطبي إلى السلطة الصحية المختصة وفق القواعد المقررة في اللائحة التنفيذية، وتحيلها السلطة إلى لجنة المسؤولية الطبية. وعلى اللجنة أن تُصدر تقريراً مسبباً برأيها بعد فحص الوقائع والملف الطبي وسائر المعلومات المتاحة خلال ثلاثين يوماً من تاريخ الإحالة، ويجوز تمديد هذه المدة لمثلها بموافقة السلطة الصحية بناءً على طلب اللجنة.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/1192" },
  },
  {
    id: "medical-liability-4-2016-art17-exemptions",
    lawName: "قانون المسؤولية الطبية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 17",
    title: "حالات عدم قيام المسؤولية الطبية",
    content: "لا تثبت المسؤولية الطبية إذا لم يكن الضرر ناتجاً عن أي من الأسباب المنصوص عليها في المادة 6 من القانون ولائحته التنفيذية، أو إذا نتج الضرر عن فعل المريض نفسه أو رفضه العلاج أو عدم اتباعه التعليمات الطبية أو عن سبب خارجي، أو إذا اتبع الطبيب أسلوباً علاجياً مختلفاً عن أساليب غيره من الأطباء في التخصص ذاته ما دام متفقاً مع المعايير الطبية المتعارف عليها، أو إذا وقعت آثار ومضاعفات طبية معروفة أو غير متوقعة لم تنشأ عن خطأ طبي.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/1192" },
  },
  {
    id: "cybercrimes-34-2021-art6-personal-data-infringement",
    lawName: "قانون مكافحة الشائعات والجرائم الإلكترونية الاتحادي",
    lawType: "criminal",
    articleNumber: "المادة 6",
    title: "الاعتداء على البيانات والمعلومات الشخصية",
    content: "من يحصل بغير إذن على بيانات أو معلومات شخصية إلكترونية أو يمتلكها أو يعدّلها أو يتلفها أو يفشيها أو ينشرها باستخدام تقنية المعلومات، يُعاقب بالحبس مدة لا تقل عن ستة أشهر و/أو بغرامة لا تقل عن 20,000 درهم ولا تزيد على 100,000 درهم. وتُعدّ بيانات الفحوص والتشخيص والعلاج والسجلات الطبية والحسابات المصرفية أو بيانات الدفع الإلكتروني ظرفاً مشدداً، كما يُعاقب من يستلم هذه البيانات أو يحتفظ بها وهو يعلم بعدم مشروعية الحصول عليها.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/1526" },
  },
  {
    id: "insolvency-19-2019-art2-scope",
    lawName: "قانون الإفلاس الاتحادي",
    lawType: "commercial",
    articleNumber: "المادة 2",
    title: "نطاق تطبيق قانون الإفلاس",
    content: "تسري أحكام هذا القانون على المدينين غير الخاضعين لأحكام المرسوم بقانون اتحادي رقم 9 لسنة 2016 المشار إليه.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/1032" },
  },
  {
    id: "insolvency-19-2019-art3-settlement-application",
    lawName: "قانون الإفلاس الاتحادي",
    lawType: "commercial",
    articleNumber: "المادة 3",
    title: "طلب التسوية القضائية للالتزامات المالية",
    content: "يجوز للمدين أن يقدّم إلى المحكمة طلباً لتسوية التزاماته المالية دون رفع دعوى ضد أحد، على أن يرفق به مذكرة وصفاً لوضعه المالي ومصادر دخله وتوقعات السيولة خلال الأشهر الاثني عشر التالية، وبياناً بأسماء وعناوين الدائنين وقيم ديونها واستحقاقاتها وضماناتها، وحصراً للأموال المنقولة وغير المنقولة داخل الدولة وخارجها، وبياناً بالدعاوى المقامة عليه ومقترحات التسوية وتسمية خبير، وإفصاحاً عن التحويلات المالية إلى الخارج خلال السنة الماضية.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/1032" },
  },
  {
    id: "arbitration-6-2018-art7-written-agreement",
    lawName: "قانون التحكيم الاتحادي",
    lawType: "commercial",
    articleNumber: "المادة 7",
    title: "الشكل الكتابي لاتفاق التحكيم",
    content: "يشترط أن يكون اتفاق التحكيم مكتوباً وإلا كان باطلاً، ويُعتبر مستوفياً للكتابة إذا تضمّنته وثيقة وقّعها الطرفان أو مكاتبات أو وسائل اتصال كتابية بينهما أو بريد إلكتروني وفق تنظيم المعاملات الإلكترونية، أو أحال عقد مكتوب بوضوح إلى نموذج عقد أو اتفاقية دولية أو مستند يتضمن شرط تحكيم، أو تم الاتفاق عليه أثناء نظر الدعوى فتُثبت المحكمة الاتفاق وتُسقط الدعوى، أو ورد في مذكرات متبادلة أو أُقرّ أمام المحكمة دون اعتراض الخصم عند طلب الإحالة إلى التحكيم.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/1069" },
  },
  {
    id: "owners-association-14-2021-art30-maintenance-fees",
    lawName: "قانون إنشاء وتنظيم جمعيات ملاك العقارات الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 30",
    title: "الالتزام باشتراكات وصيانة الأجزاء المشتركة",
    content: "يلتزم كل عضو في جمعية ملاك البناء بدفع الاشتراكات ومصروفات الصيانة المقررة عليه للحفاظ على الأجزاء المشتركة وإدارتها وصيانتها وفق نظام إدارة الأجزاء المشتركة المعتمد.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/1977" },
  },
  {
    id: "commercial-agencies-3-2022-art10-termination-notice",
    lawName: "قانون تنظيم الوكالات التجارية الاتحادي",
    lawType: "commercial",
    articleNumber: "المادة 10",
    title: "ضوابط إنهاء عقد الوكالة التجارية أو عدم تجديده",
    content: "من يرغب في الإنهاء المبكر لعقد الوكالة التجارية وفق شروطه، عليه إخطار الطرف الآخر قبل التاريخ المحدد للإنهاء أو قبل انقضاء نصف مدة العقد بأيّهما أقل، ما لم يُتفق على غير ذلك، ويجوز لأي طرف تقديم تقرير من جهة مهنية مختصة يتناول تسوية المستحقات وضمانات استمرار خدمات ما بعد البيع وتقييم الأصول والضرر المتوقع. وللطرف الذي لا يوافق على الإنهاء اللجوء إلى اللجنة المختصة للطعن خلال الأجل المقرر، ويبقى العقد سارياً حتى انقضاء مهلة الإخطار أو صدور قرار اللجنة أيّهما لاحق.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/1617" },
  },
  {
    id: "commercial-agencies-3-2022-art11-compensation",
    lawName: "قانون تنظيم الوكالات التجارية الاتحادي",
    lawType: "commercial",
    articleNumber: "المادة 11",
    title: "المطالبة بالتعويض عند انتهاء الوكالة التجارية",
    content: "ما لم يُتفق صراحة على خلاف ذلك، يجوز للوكيل المطالبة الموكل بالتعويض عن الضرر الناتج عن انتهاء العقد في الحالات المحددة في القانون، ويحق للوكيل التعويض إذا أثبت أن نشاطه المشروع أسهم في تحقيق نجاح ظاهر وكبير لمنتجات الموكل أو في الترويج لها أو زيادة عدد عملائه وأن إنهاء العقد حرمه من الأرباح الناتجة عن هذا النجاح.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/1617" },
  },
  {
    id: "anti-commercial-fraud-42-2023-art7-refund",
    lawName: "قانون مكافحة الغش التجاري الاتحادي",
    lawType: "consumer",
    articleNumber: "المادة 7",
    title: "رد قيمة البضائع المغشوشة أو التالفة أو المقلدة",
    content: "يلتزم المورّد برد قيمة البضائع المغشوشة أو التالفة أو المقلدة، أو استبدالها أو تبديلها وفق رغبة العميل حسن النية، دون إخلال بحق العميل في المطالبة بالتعويض.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/2151" },
  },
  {
    id: "drones-26-2022-art7-uav-registration",
    lawName: "قانون تنظيم الاستخدام المدني للطائرات بدون طيار والأنشطة المرتبطة بها الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 7",
    title: "تسجيل الطائرة بدون طيار قبل التشغيل",
    content: "على مالك الطائرة بدون طيار تسجيلها لدى هيئة الطيران المدني أو السلطة المختصة قبل ممارسة أي نشاط تشغيل، ويُحظر استخدام أو تشغيل أي طائرة قبل إدراجها في السجل، ويجب أن تحمل بوضوح أرقاماً أو رموز التسجيل التي تحددها الهيئة أو السلطة المختصة لتمكين تعقبها والتمييز بينها وبين غيرها.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/1587" },
  },
  {
    id: "domestic-violence-13-2024-art8-restraining-order",
    lawName: "قانون الحماية من العنف الأسري الاتحادي",
    lawType: "family",
    articleNumber: "المادة 8",
    title: "أمر المنع الصادر عن النيابة العامة",
    content: "يجوز للنيابة العامة إصدار أمر منع من العنف الأسري من تلقاء نفسها أو بناءً على طلب مركز الدعم الاجتماعي الذي تلقّى البلاغ أو طلب الوزارة أو الجهة المختصة أو طلب المجني عليه، ولها أن تكلّف الأخصائي الاجتماعي أو أخصائي حماية الطفل بإعداد تقرير يتضمن توصيات بشأن الحالة، وعلى الوزارة أو الجهة المختصة أو النيابة إحاطة المجني عليه بالتدابير القانونية المتاحة وإمكانية الحصول على أمر المنع.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/2580" },
  },
  {
    id: "domestic-workers-9-2022-art15-wage",
    lawName: "قانون العمالة المنزلية الاتحادي",
    lawType: "labor",
    articleNumber: "المادة 15",
    title: "موعد دفع أجر العامل المنزلي وإثباته",
    content: "يُدفع الأجر الشهري للعامل المنزلي بالدراهم الإماراتية خلال مدة لا تتجاوز عشرة أيام من تاريخ استحقاقه، ويستحق العامل الأجر من تاريخ دخوله الدولة أو تاريخ تسوية وضعه، ويُثبت الدفع بإيصال مكتوب أو بأي وسيلة إثبات تحددها الوزارة.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/1593" },
  },
  {
    id: "entry-residence-29-2021-art11-visa-expiry",
    lawName: "قانون دخول وإقامة الأجانب الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 11",
    title: "انتهاء التأشيرة أو الإقامة وغرامة البقاء غير النظامي",
    content: "كل أجنبي أُلغيت تأشيرته أو تصريح إقامته أو انتهت مدته ولم يجدّده في الحالات التي يجوز فيها التجديد، أو لم يغادر الدولة خلال المدد المحددة في اللائحة التنفيذية، يخضع لغرامة إدارية عن كل يوم يقيم فيه بصورة غير نظامية اعتباراً من تاريخ انقضاء تلك المدد، وتُحدَّد قيمة الغرامة بقرار من مجلس الوزراء.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/1528" },
  },
  {
    id: "corporate-tax-47-2022-art21-small-business-relief",
    lawName: "قانون الضريبة على الشركات والأعمال الاتحادي",
    lawType: "commercial",
    articleNumber: "المادة 21",
    title: "تخفيف الأعمال الصغيرة",
    content: "يجوز للخاضع للضريبة المقيم أن يختار معاملته كمن لم يحقق دخلاً خاضعاً للضريبة عن فترة ضريبية، إذا لم تتجاوز إيراداته في تلك الفترة والفترات الضريبية السابقة حداً يحدده الوزير واستوفى سائر الشروط التي يقررها، ولا تسري في هذه الحالة أحكام الإعفاءات والتخفيفات والخصومات وتخفيف الخسائر المنصوص عليها في الفصول ذات الصلة من القانون.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/1582" },
  },
  {
    id: "commercial-transactions-50-2022-art667-dishonoured-cheque",
    lawName: "قانون المعاملات التجارية الاتحادي",
    lawType: "commercial",
    articleNumber: "المادة 667",
    title: "الشيك غير المسدد لعدم كفاية الرصيد كسند تنفيذي",
    content: "يُعدّ الشيك الذي أثبت المسحوب عليه أنّه لم يُدفع لعدم كفاية الرصيد أو لانعدامه سنداً تنفيذياً، ويحق لحامله طلب تنفيذه كلياً أو جزئياً بالطرق الجبرية، وتسري في شأن طلب التنفيذ والمنازعات المتعلقة به أحكام وقواعد قانون الإجراءات المدنية.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/1610" },
  },
  {
    id: "notary-20-2022-art7-identity-verification",
    lawName: "قانون تنظيم مهنة الكاتب بالعدل الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 7",
    title: "التحقق من هوية الأطراف وأهليتها قبل التوثيق",
    content: "على الكاتب بالعدل قبل إجراء أي تصرف أن يتحقق من هوية الأطراف بالاطلاع على بطاقة الهوية أو جواز السفر أو أي مستند رسمي آخر صادر عن الدولة، ومن أهليتها وصفتها القانونية وموافقتها على محتوى التصرف، وأن يقرأ عليهم محتواه ويبيّن آثاره إن كان محرراً أو موثقاً لدى الكاتب، مع إثبات ذلك في المحضر.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/1563" },
  },
  {
    id: "translation-22-2022-art3-accredited-translation",
    lawName: "قانون تنظيم مهنة الترجمة الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 3",
    title: "اشتراط الترجمة من مترجم أو مكتب ترجمة مقيد",
    content: "لا يجوز لأي جهة إجراء أعمال التصديق أو الاعتماد، ولا لأي محكمة قبول مستند أو سند أو صك مترجم، إلا إذا أُنجزت الترجمة بواسطة مترجم أو مكتب ترجمة مُدرج في السجل وفق أحكام هذا القانون، دون إخلال باستثناءات المادة 2/2.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/1568" },
  },

  // =========================================================
  // REAL ESTATE - federal Civil Transactions Law (25/2025)
  // Portal: legislations/4011 - verified 2026-12-27
  // =========================================================

  {
    id: "real-estate-25-2025-art18",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 18",
    title: "حكم القانون على الملكية العقارية",
    content: "تُحكم الملكية العقارية والتصرفات على الأجسام الثابتة (حقوق عينية) بقانون مكان الأجسام الثابتة، بينما تُحكم الممتلكات المتنقلة بقانون الدولة التي تقع فيها وقت السبب الموجب للاكتساب أو الفقد.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/4011" },
  },
  {
    id: "real-estate-25-2025-art19",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 19",
    title: "حكم القانون على الالتزامات التعاقدية",
    content: "تُحكم الالتزامات التعاقدية بصيغتها وموضوعها بقانون الدولة التي اتفق الأطراف صراحة عليها؛ فإذا لم يتفقوا طبّق قانون الموطن المشترك لهما، وإذا اختلف الموطن طبّق قانون الدولة التي يُنفَّذ فيها الالتزام الرئيسي ما لم يتضح من الظروف أن قانوناً آخر مقصوداً. أما العقود المتعلقة بعقار فتحكمها قانون مكانه.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/4011" },
  },
  {
    id: "real-estate-25-2025-art510",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 510",
    title: "مدة سقف مطالبة الضمان",
    content: "لا تُقبل دعوى الضمان لعيب إلا بانقضاء سنة من يوم التسليم ما لم يلتزم البائع بضمان أطول، ولا يجوز للبائع التمسك بهذه المدة إذا ثبت أن العيب أُخفي احتيالاً.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/4011" },
  },
  {
    id: "real-estate-25-2025-art511",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 511",
    title: "دفع ثمن البيع",
    content: "يلتزم المشتري بدفع الثمن عند انعقاد العقد وقبل تسلم المبيع أو المطالبة به إلا باتفاق آخر.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/4011" },
  },
  {
    id: "real-estate-25-2025-art521",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 521",
    title: "توزيع مصاريف البيع",
    content: "يتحمل المشتري مصاريف دفع الثمن وتسجيل عقد البيع وغيرها، ويتحمل البائع مصاريف تسليم المبيع وغيرها، إلا إذا وجد نص قانوني أو اتفاق أو عرف يخالف ذلك.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/4011" },
  },
  {
    id: "real-estate-25-2025-art532",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 532",
    title: "البيع بالتورية",
    content: "إذا باع شخص ملك غيره دون إذنه فلا يكون البيع نافذاً في مواجهة المالك إلا بإجازته.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/4011" },
  },
  {
    id: "real-estate-25-2025-art1036",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 1036",
    title: "سلطة الملكية",
    content: "الملكية سلطة للمالك تمكنه من التصرف المطلق في الشيء نفسه ومنافعه واستغلاله في حدود القانون.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/4011" },
  },
  {
    id: "real-estate-25-2025-art1037",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 1037",
    title: "العناصر الأساسية للشيء",
    content: "يملك مالك الشيء كل ما يُعد من عناصره الجوهرية التي لا تفارقه إلا بهلاكه أو تلفه أو تغييره، ومن ملك الأرض ملك ما فوقها وما تحتها بقدر ما ينتفع بها في الارتفاع والعمق ما لم يوجد نص قانوني أو اتفاق يخالف ذلك.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/4011" },
  },
  {
    id: "real-estate-25-2025-art1038",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 1038",
    title: "فوائد الملكية",
    content: "يستأثر مالك الشيء وحده بثماره ومنتجاته وملحقاته ما لم يوجد نص قانوني أو اتفاق يخالف ذلك.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/4011" },
  },
  {
    id: "real-estate-25-2025-art1051",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 1051",
    title: "المتشاركة في ملك واحد",
    content: "إذا ملك أكثر من شخص شيئاً دون فرز حصصهم فهم شركاء على الشيوع وتكون حصصهم متساوية ما لم يثبت غير ذلك.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/4011" },
  },
  {
    id: "real-estate-25-2025-art1052",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 1052",
    title: "حق كل متشارك في التملك",
    content: "لكل شريك على الشيوع حق التصرف في حصته واستغلالها والانتفاع بها دون إذن باقي الشركاء ما لم يُضر بحقوقهم.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/4011" },
  },
  {
    id: "real-estate-25-2025-art1089",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 1089",
    title: "أصحاب الوحدات في مبنى واحد",
    content: "إذا تعدد ملاك الأدوار أو الشقق في بناء واحد اعتُبروا شركاء في ملك الأرض وأجزاء البناء المخصصة للاستعمال المشترك أو المسجلة ملكاً مشتركاً أو اللازمة بحسب طبيعة البناء.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/4011" },
  },
  {
    id: "real-estate-25-2025-art1090",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 1090",
    title: "أجزاء المبنى المشتركة",
    content: "أجزاء البناء المشار إليها في المادة 1089 غير قابلة للقسمة وتكون حصة كل مالك فيها بنسبة حصته في البناء، ولا يجوز لأي مالك التصرف في جزء من حصته منفرداً.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/4011" },
  },
  {
    id: "real-estate-25-2025-art1234",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 1234",
    title: "حق الاستخدام المحدود",
    content: "حق الانتفاع حق عيني يخول المنتفع استعمال الشيء المملوك لغيره واستغلاله بشرط بقائه على حاله لمدة معينة.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/4011" },
  },
  {
    id: "real-estate-25-2025-art1239",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 1239",
    title: "واجبات صاحب الانتفاع",
    content: "يلتزم المنتفع باستعمال الشيء كما استلمه وللغرض الذي خُصص له على وجه رعاية الشخص العادي، وللمالك الاعتراض على أي استعمال غير مشروع أو مخالف لطبيعة الشيء، وله طلب ضمانات مناسبة عند خطر الحقوق.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/4011" },
  },

  {
    id: "real-estate-25-2025-art716",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 716",
    title: "حقوق المستأجر",
    content: "العين المؤجرة أمانة في يد المستأجر يضمن ما يحدث بها من نقص أو تلف أو هلاك بسبب من جهته، ويحافظ عليها برعاية الشخص العادي، وإذا تعدد المستأجرون ضمن كل منهم ما ينشأ من فعله إلا إذا نص القانون على خلاف ذلك.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/4011" },
  },
  {
    id: "real-estate-25-2025-art718",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 718",
    title: "التصليح",
    content: "لا يجوز للمستأجر إجراء أي تغيير في العين المؤجرة دون إذن المؤجر إلا إذا كان ضرورياً لإصلاحها ولا يضر بها، وإذا تجاوز ذلك وجب ردها إلى حالتها الأصلية مع تعويض عند الاقتضاء.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/4011" },
  },
  {
    id: "real-estate-25-2025-art724",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 724",
    title: "الإرجاع عند انتهاء العقد",
    content: "على المستأجر رد العين المؤجرة بانتهاء الإيجار، وإذا استمر بحوزتها بغير حق لزمه أداء أجرة المثل عن مدة الاستعمال وضمان ما يصيب العين من ضرر وما تحمله المؤجر من مصروفات.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/4011" },
  },

  // =========================================================
  // MUSATAHA - federal Civil Transactions Law (25/2025) arts 1256-1261
  // Portal: legislations/4011 - verified 2026-12-27
  // =========================================================

  {
    id: "musataha-25-2025-art1256",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 1256",
    title: "التصرف في حق المشاعة",
    content: "ينتقل حق المشاعة بالميراث أو الوصية، ويجوز التنازل عنه أو رهنه رهناً تأمينياً بموافقة الطرفين وبعد تسجيل التصرف لدى الجهة المختصة، ويجوز إنشاء حقوق ارتفاق عليه ما لم تتعارض مع طبيعته.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/4011" },
  },
  {
    id: "musataha-25-2025-art1257",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 1257",
    title: "التزامات صاحب حق المشاعة",
    content: "يلتزم صاحب حق المشاعة باستعمال العقار للأغراض المحددة في العقد، وإتمام المباني والمرافق المتفق عليها في المدد المقررة، وعدم تغيير الغرض من استعمال الأرض إلا بعد موافقة مالك العقار والجهة المختصة، وعدم أي تصرف يضر بالمالك أو يمس باستعمال الأرض بعد انقضاء الحق.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/4011" },
  },
  {
    id: "musataha-25-2025-art1258",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 1258",
    title: "مدة حق المشاعة",
    content: "تحدد مدة المشاعة باتفاق الطرفين كما هو مبين في العقد، وإذا لم تحدد جاز لأي طرف إنهاؤه بإخطار رسمي للطرف الآخر بشرط ألا تقل مهلة الإخطار عن ستة أشهر.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/4011" },
  },
  {
    id: "musataha-25-2025-art1259",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 1259",
    title: "ملكية ما يقيمه صاحب حق المشاعة",
    content: "مع مراعاة أحكام المادة 1261 يمتلك صاحب حق المشاعة ما أُقيم على الأرض من مبانٍ أو غراسات، وله التصرف فيها مع حق المشاعة.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/4011" },
  },
  {
    id: "musataha-25-2025-art1260",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 1260",
    title: "انتهاء حق المشاعة",
    content: "ينتهي عقد المشاعة بانقضاء مدته دون تجديد، أو باتفاق الطرفين على إنهائه، أو بصدور حكم قضائي بإنهائه، أو باندماج صفتي المالك وصاحب حق المشاعة، أو بامتناع صاحب الحق عن أداء المقابل المتفق عليه ستة أشهر إلا باتفاق آخر، ولا يترتب على إزالة المباني أو المنشآت أو الغراسات قبل انقضاء المدة إنهاء العقد.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/4011" },
  },
  {
    id: "musataha-25-2025-art1261",
    lawName: "قانون المعاملات المدنية الاتحادي",
    lawType: "civil",
    articleNumber: "المادة 1261",
    title: "رجوع الملكية بعد انتهاء المشاعة",
    content: "ترجع ملكية المباني والمرافق والغراسات وجميع التحسينات التي أُجريت على العقار بموافقة مالكه إلى المالك بانقضاء مدة المشاعة إلا باتفاق آخر، وإذا أقامها صاحب حق المشاعة دون موافقة المالك جاز للمالك طلب إزالتها مع تعويض عند الاقتضاء.",
    metadata: { source: "UAE Legislation Portal (official English text)", verified: true, url: "https://uaelegislation.gov.ae/en/legislations/4011" },
  },
];
