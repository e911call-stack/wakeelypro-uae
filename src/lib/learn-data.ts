// Learn Hub content for WakeelyPro (UAE)
// Articles are written in Arabic, with English excerpts and references to
// actual UAE federal law numbers (UAE Legislation Portal). Content is
// curated general information, not legal advice.
//
// Block types let the renderer lay out content without needing a markdown parser.

export type LearnCategory =
  | "rental"
  | "labor"
  | "traffic"
  | "consumer"
  | "family";

export type Block =
  | { type: "h2"; text: string }
  | { type: "h3"; text: string }
  | { type: "p"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] }
  | { type: "callout"; tone: "info" | "warning" | "tip" | "danger"; title?: string; text: string }
  | { type: "quote"; text: string; source?: string };

export type LawReference = {
  name: string;        // e.g. "قانون تنظيم علاقات العمل"
  number: string;      // e.g. "33"
  year: number;        // e.g. 2021
  article?: string;    // e.g. "المادة 29"
  url?: string;        // official link
};

export type LearnArticle = {
  slug: string;
  category: LearnCategory;
  title: { ar: string; en: string };
  excerpt: { ar: string; en: string };
  readTime: number; // minutes
  publishedAt: string; // ISO date
  updatedAt?: string;
  author: { name: string; role: string };
  lawReferences: LawReference[];
  keyQuestions: string[];
  tags: string[];
  content: Block[];
};

export const CATEGORIES: {
  key: LearnCategory;
  ar: string;
  en: string;
  description: { ar: string; en: string };
  icon: "Home" | "Briefcase" | "Car" | "ShoppingBag" | "Users";
  color: string;
}[] = [
  {
    key: "rental",
    ar: "حقوق المستأجر",
    en: "Tenant Rights",
    description: {
      ar: "عقود الإيجار في القانون المدني الاتحادي، التسجيل (إيجاري/توثيق)، واللجان المختصة.",
      en: "Leases under the federal Civil Transactions Law, registration (Ejari/Tawtheeq), and competent committees.",
    },
    icon: "Home",
    color: "from-brand-500 to-accent-500",
  },
  {
    key: "labor",
    ar: "قانون العمل",
    en: "Labor Law",
    description: {
      ar: "عقود العمل، الأجور، الإجازات، مكافأة نهاية الخدمة، والفصل التعسفي.",
      en: "Employment contracts, wages, leave, end-of-service gratuity, and unfair dismissal.",
    },
    icon: "Briefcase",
    color: "from-amber-500 to-accent-500",
  },
  {
    key: "traffic",
    ar: "تنظيم السير والمرور",
    en: "Traffic Regulation",
    description: {
      ar: "أساسيات قانون تنظيم السير والمرور الاتحادي الجديد والتزامات مستخدمي الطريق.",
      en: "Basics of the new federal Traffic Regulation Law and road-user duties.",
    },
    icon: "Car",
    color: "from-rose-500 to-accent-500",
  },
  {
    key: "consumer",
    ar: "حماية المستهلك",
    en: "Consumer Protection",
    description: {
      ar: "حقوق المستهلك عند عيب السلعة أو الخدمة وخدمات ما بعد البيع والتضليل.",
      en: "Consumer rights for defective goods/services, after-sales duties, and misleading advertising.",
    },
    icon: "ShoppingBag",
    color: "from-emerald-500 to-accent-500",
  },
  {
    key: "family",
    ar: "الأسرة والأحوال الشخصية",
    en: "Family & Personal Status",
    description: {
      ar: "خريطة قوانين الأحوال الشخصية الاتحادية والمدنية والزواج المدني في أبوظبي.",
      en: "Map of the federal personal-status laws, civil personal status, and Abu Dhabi civil marriage.",
    },
    icon: "Users",
    color: "from-violet-500 to-accent-500",
  },
];

const AUTHOR = { name: "فريق WakeelyPro القانوني", role: "إعداد تحريري — معلومات عامة غير استشارية" };

export const ARTICLES: LearnArticle[] = [
  {
    slug: "uae-rental-registration-ejari-tawtheeq",
    category: "rental",
    title: {
      ar: "تسجيل عقد الإيجار في الإمارات: إيجاري في دبي وتوثيق في أبوظبي",
      en: "Registering your lease in the UAE: Ejari in Dubai, Tawtheeq in Abu Dhabi",
    },
    excerpt: {
      ar: "متى يجب تسجيل عقد الإيجار، وأي جهة تختص بنزاعاته في كل إمارة، وكيف تحفظ حقك بالإثبات.",
      en: "When a lease must be registered, which body hears disputes in each emirate, and how to preserve your rights with evidence.",
    },
    readTime: 5,
    publishedAt: "2026-12-21",
    author: AUTHOR,
    lawReferences: [
      { name: "قانون المعاملات المدنية الاتحادي", number: "25", year: 2025, article: "المادة 685", url: "https://uaelegislation.gov.ae/en/legislations/4011" },
      { name: "قانون إيجار العقارات في إمارة دبي", number: "26", year: 2007 },
    ],
    keyQuestions: ["هل العقد غير المسجل باطل؟", "أين أرفع نزاع الإيجار في دبي؟", "ماذا عن أبوظبي؟"],
    tags: ["إيجار", "إيجاري", "توثيق", "دبي", "أبوظبي"],
    content: [
      { type: "p", text: "عرّف قانون المعاملات المدنية الاتحادي الجديد (مرسوم بقانون 25/2025) الإيجار بأنه عقد يُمكّن به المؤجر المستأجر من الانتفاع بشيء معين لمدة معينة مقابل أجرة معلومة (المادة 685). لكن الاعتماد الرسمي بالعقد في كل إمارة يمر عبر نظام التسجيل المحلي." },
      { type: "h2", text: "دبي: إيجاري ولجنة فض المنازعات الإيجارية" },
      { type: "p", text: "تُسجَّل عقود الإيجار السكنية والتجارية في دبي بنظام إيجاري لدى دائرة الأراضي والأملاك، وتختص لجنة فض المنازعات الإيجارية بنظر منازعات الإيجار في الإمارة. احتفظ بنسخة العقد المسجل وإيصالات السداد دائماً." },
      { type: "h2", text: "أبوظبي: توثيق" },
      { type: "p", text: "في أبوظبي يُوثَّق عقد الإيجار بنظام توثيق لدى الجهات البلدية المختصة، ويُعتد به مرجعاً رسمياً للعلاقة أمام الجهات الحكومية والمحاكم." },
      { type: "callout", tone: "warning", title: "العقد الورقي وحده لا يكفي عملياً", text: "عدم التسجيل لا يعني بالضرورة بطلان العلاقة بين الطرفين، لكنه يضعف موقعك في إثبات الأجرة والمدة والشروط، وقد يعيق خدمات المرافق وملفات الإقامة. سجّل عقدك فور توقيعه." },
      { type: "quote", text: "الإيجار عقد يلتزم به المؤجر أن يمكن المستأجر من الانتفاع بشيء معين لمدة معينة مقابل أجرة معلومة.", source: "قانون المعاملات المدنية الاتحادي — المادة 685" },
    ],
  },
  {
    slug: "uae-labor-essentials-33-2021",
    category: "labor",
    title: {
      ar: "أساسيات قانون العمل الإماراتي (33/2021): إجازات ومكافأة وفصل تعسفي",
      en: "UAE Labour Law (33/2021) essentials: leave, gratuity, and unfair dismissal",
    },
    excerpt: {
      ar: "الإجازة السنوية 30 يوماً، الوضع والمرض، مكافأة نهاية الخدمة للعامل الأجنبي، وحماية العامل من الفصل التعسفي.",
      en: "Annual leave of 30 days, maternity and sick leave, end-of-service gratuity for foreign workers, and protection from unfair dismissal.",
    },
    readTime: 6,
    publishedAt: "2026-12-21",
    author: AUTHOR,
    lawReferences: [
      { name: "قانون تنظيم علاقات العمل الاتحادي", number: "33", year: 2021, article: "المادة 29", url: "https://uaelegislation.gov.ae/en/legislations/1541" },
      { name: "قانون تنظيم علاقات العمل الاتحادي", number: "33", year: 2021, article: "المادة 51" },
      { name: "قانون تنظيم علاقات العمل الاتحادي", number: "33", year: 2021, article: "المادة 47" },
    ],
    keyQuestions: ["كم أستحق إجازة سنوية؟", "كيف تحسب مكافأة نهاية الخدمة؟", "متى يكون الفصل تعسفياً؟"],
    tags: ["عمل", "إجازة", "مكافأة نهاية الخدمة", "فصل تعسفي"],
    content: [
      { type: "h2", text: "الإجازة السنوية (المادة 29)" },
      { type: "p", text: "يستحق العامل إجازة سنوية مدفوعة لا تقل عن 30 يوماً عن كل سنة خدمة كاملة. ومن تجاوزت خدمته ستة أشهر ولم تبلغ سنة استحق يومين عن كل شهر، مع استحقاق ما تبقّى من آخر سنة عند انتهاء الخدمة قبل استنفاد الرصيد." },
      { type: "h2", text: "الوضع والمرض (المادتان 30 و31)" },
      { type: "ul", items: [
        "إجازة وضع 60 يوماً: 45 بأجر كامل + 15 بنصف أجر، مع أحكام إضافية عند ولادة طفل مريض أو معاق.",
        "إجازة مرضية حتى 90 يوماً في السنة (متصلة أو متقطعة) بعد إخطار صاحب العمل خلال 3 أيام عمل بتقرير طبي؛ لا أجر مرضي خلال الاختبار.",
      ] },
      { type: "h2", text: "مكافأة نهاية الخدمة (المادة 51)" },
      { type: "p", text: "للعامل الأجنبي بدوام كامل أكمل سنة أو أكثر: أجر 21 يوماً عن كل سنة من أول خمس سنوات، وأجر 30 يوماً عما زاد — على الأجر الأساسي. ويخضع الاستحقاق لسبب انتهاء العلاقة وأحكام الاستقالة والإنهاء." },
      { type: "h2", text: "الفصل التعسفي (المادة 47)" },
      { type: "p", text: "يكون الفصل تعسفياً إذا كان بسبب شكوى جدية للوزارة أو دعوى ثابتة الحق، ويستوجب تعويضاً عادلاً تقدّره المحكمة. وثّق الشكوى والإشعارات والمراسلات قبل أي تصرف." },
      { type: "callout", tone: "tip", title: "نصيحة", text: "احتفظ بكشوف الرواتب وإثباتات الحضور وكل إشعارات الوزارة؛ هي عماد أي مطالبة عمالية." },
    ],
  },
  {
    slug: "uae-traffic-law-14-2024-basics",
    category: "traffic",
    title: {
      ar: "قانون تنظيم السير والمرور الجديد (14/2024): ما الذي يجب معرفته؟",
      en: "The new Traffic Regulation Law (14/2024): what you must know",
    },
    excerpt: {
      ar: "إطار القانون الاتحادي الجديد لتنظيم السير والمرور، والتزامات مستخدمي الطريق وعقوبة إساءة استعمال اللوحات.",
      en: "The framework of the new federal traffic law, road-user duties, and the plate-misuse penalty.",
    },
    readTime: 4,
    publishedAt: "2026-12-21",
    author: AUTHOR,
    lawReferences: [
      { name: "قانون تنظيم السير والمرور الاتحادي", number: "14", year: 2024, article: "المادة 4", url: "https://uaelegislation.gov.ae/en/legislations/2598" },
      { name: "قانون تنظيم السير والمرور الاتحادي", number: "14", year: 2024, article: "المادة 34" },
    ],
    keyQuestions: ["ما الجهة التي تصنّف المركبات؟", "ما عقوبة نقل لوحة مركبة؟"],
    tags: ["مرور", "سير", "لوحات", "رخص"],
    content: [
      { type: "p", text: "صدر قانون تنظيم السير والمرور الاتحادي بالمرسوم بقانون رقم 14 لسنة 2024 إطاراً حديثاً لتنظيم السير والمرور في الدولة، وتحدد لائحته التنفيذية تصنيف المركبات ومواصفاتها ومعاييرها (المادة 3)." },
      { type: "h2", text: "التزام مستخدمي الطريق (المادة 4)" },
      { type: "p", text: "على كل مستخدم للطريق مراعاة علامات وقواعد وآداب المرور والامتثال لأوامر وتعليمات عضو السلطة المختصة بالمرور أو من تخوّله السلطة بأعمال ذات صلة بالتنظيم." },
      { type: "h2", text: "إساءة استعمال اللوحات (المادة 34)" },
      { type: "p", text: "يُعاقب بالحبس وبغرامة لا تقل عن 20,000 درهم أو بإحدى العقوبتين من زوّر لوحة مركبة أو قلّدها أو استعمل لوحة مزوّرة، أو شوّه بياناتها أو طمسها، أو نقل لوحة من مركبة إلى أخرى دون موافقة سلطة الترخيص." },
      { type: "callout", tone: "warning", title: "تنبيه", text: "الغرامات والنقاط التفصيلية تُحدَّد باللوائح والقرارات التنفيذية وقرارات الجهات المحلية للمرور. تحقق من أي مخالفة عبر قنوات الشرطة/المرور الرسمية في إمارتك قبل السداد أو الاعتراض." },
    ],
  },
  {
    slug: "uae-consumer-protection-15-2020",
    category: "consumer",
    title: {
      ar: "حقوقك كمستهلك في الإمارات (قانون 15/2020): العيب والتضليل",
      en: "Your consumer rights in the UAE (Law 15/2020): defects and misleading ads",
    },
    excerpt: {
      ar: "عند عيب السلعة: إصلاح أو استبدال أو رد الثمن. وعند تكرار العيب ثلاث مرات في السنة الأولى أحكام خاصة. والتخفيضات الوهمية تضليل محظور.",
      en: "For a defective product: repair, replacement or refund. Special rules when the same flaw recurs three times in year one. Fake discounts are prohibited misleading advertising.",
    },
    readTime: 5,
    publishedAt: "2026-12-21",
    author: AUTHOR,
    lawReferences: [
      { name: "قانون حماية المستهلك الاتحادي", number: "15", year: 2020, article: "المادة 12", url: "https://uaelegislation.gov.ae/en/legislations/1455" },
      { name: "قانون حماية المستهلك الاتحادي", number: "15", year: 2020, article: "المادة 13" },
    ],
    keyQuestions: ["ماذا لو أصلح المتجر العيب ولم يختف؟", "هل الإعلان المضلل له تبعة؟"],
    tags: ["مستهلك", "عيب", "ضمان", "تضليل"],
    content: [
      { type: "h2", text: "عند اكتشاف عيب (المادة 12)" },
      { type: "p", text: "يلتزم المزود بإصلاح العيب أو استبدال السلعة أو استردادها ورد ثمنها أو إعادة تقديم الخدمة دون مقابل، وفق اللائحة التنفيذية. ابدأ دائماً بمطالبة كتابية موثقة مع الفاتورة." },
      { type: "h2", text: "تكرار العيب ثلاث مرات (المادة 13)" },
      { type: "p", text: "إذا تكرر العيب نفسه ثلاث مرات خلال السنة الأولى من التسليم مؤثراً جوهرياً في وظيفة السلعة، تطبق التزامات خاصة بالتكرار على المزود وفق اللائحة." },
      { type: "h2", text: "التضليل وخدمات ما بعد البيع" },
      { type: "p", text: "يُعد من التضليل إغفال معلومات جوهرية والإعلان عن جوائز أو تخفيضات وهمية. ويشمل مفهوم خدمات ما بعد البيع الصيانة وقطع الغيار والدعم الفني. وثّق الإعلانات بلقطات مؤرخة قبل التقديم على شكوى لدى جهة حماية المستهلك المختصة." },
    ],
  },
  {
    slug: "uae-family-law-map",
    category: "family",
    title: {
      ar: "خريطة الأحوال الشخصية في الإمارات: اتحادي ومدني ومحلي",
      en: "UAE personal-status map: federal, civil, and local",
    },
    excerpt: {
      ar: "المرسوم بقانون 41/2024 مرجعاً عاماً، و41/2022 للأحوال الشخصية المدنية لغير المسلمين، وقانون أبوظبي 14/2021 للزواج المدني في الإمارة.",
      en: "Decree-Law 41/2024 as the general reference, 41/2022 for non-Muslim civil personal status, and Abu Dhabi Law 14/2021 for civil marriage in the emirate.",
    },
    readTime: 5,
    publishedAt: "2026-12-21",
    author: AUTHOR,
    lawReferences: [
      { name: "قانون الأحوال الشخصية الاتحادي", number: "41", year: 2024 },
      { name: "قانون الأحوال الشخصية المدنية الاتحادي", number: "41", year: 2022 },
      { name: "قانون الزواج المدني في أبوظبي", number: "14", year: 2021 },
    ],
    keyQuestions: ["أي قانون ينطبق عليّ كمقيم غير مسلم؟", "هل زواج أبوظبي المدني يعمل في إمارة أخرى؟"],
    tags: ["أسرة", "أحوال شخصية", "زواج مدني", "أبوظبي"],
    content: [
      { type: "p", text: "تتوزع مسائل الأسرة في الإمارات على طبقات تشريعية: قانون الأحوال الشخصية الاتحادي العام (مرسوم بقانون 41/2024)، وقانون الأحوال الشخصية المدنية لغير المسلمين (مرسوم بقانون 41/2022)، وتشريعات محلية في بعض الإمارات، أبرزها قانون الزواج المدني في أبوظبي (قانون رقم 14 لسنة 2021)." },
      { type: "h2", text: "كيف تحدد مسارك؟" },
      { type: "ol", items: [
        "حدد ديانة الطرفين وجنسية كل منهما وحالة الإقامة.",
        "حدد إمارة الاختصاص (محل الإقامة أو محل توثيق الزواج).",
        "تحقق إن كان قصدك زواجاً مدنياً موثقاً أم تصرفاً آخر (طلاق، حضانة، تركة) لأن كلاً له مساره.",
      ] },
      { type: "callout", tone: "warning", title: "تحقق قبل الإجراء", text: "هذه خريطة عامة. الاختصاص والمتطلبات التفصيلية تختلف بالإمارة ونوع الطلب، فيجب مراجعة النص الرسمي والجهة المختصة (محكمة الأسرة/المدنية في إمارتك) قبل تقديم أي طلب." },
    ],
  },
];

export function getArticleBySlug(slug: string): LearnArticle | undefined {
  return ARTICLES.find((a) => a.slug === slug);
}

export function getArticlesByCategory(category: LearnCategory): LearnArticle[] {
  return ARTICLES.filter((a) => a.category === category);
}

export function getCategoryByKey(key: LearnCategory) {
  return CATEGORIES.find((c) => c.key === key);
}
