export type InfographicCategory = "civil" | "property" | "commercial" | "procedure" | "criminal";

export type InfographicItem = {
  slug: string;
  title: { ar: string; en: string };
  description: { ar: string; en: string };
  category: InfographicCategory;
  categoryLabel: { ar: string; en: string };
  image: string;
  topics: { ar: string; en: string }[];
  tags: string[];
  readTime: number;
  // Internal ordering weight for the "featured/popular" sort — never rendered.
  popularity: number;
  featured?: boolean;
  accent: "blue" | "teal" | "gold" | "violet";
};

export const INFOGRAPHIC_CATEGORIES: Array<{
  key: InfographicCategory;
  label: { ar: string; en: string };
  description: { ar: string; en: string };
}> = [
  {
    key: "civil",
    label: { ar: "القانون المدني", en: "Civil law" },
    description: { ar: "أساسيات الحقوق والالتزامات والعقود في القانون الاتحادي", en: "Rights, obligations, and contract foundations in federal law" },
  },
  {
    key: "property",
    label: { ar: "العقار والضمانات", en: "Property & security" },
    description: { ar: "الملكية والرهن وتسجيل عقود الإيجار (إيجاري/توثيق)", en: "Ownership, pledges, and lease registration (Ejari/Tawtheeq)" },
  },
  {
    key: "commercial",
    label: { ar: "المعاملات التجارية", en: "Commercial matters" },
    description: { ar: "الشيكات والديون والشركات والتعاملات المالية", en: "Checks, debts, companies, and financial transactions" },
  },
  {
    key: "procedure",
    label: { ar: "إجراءات عملية", en: "Practical procedures" },
    description: { ar: "مواعيد وإجراءات تساعدك على التصرف", en: "Deadlines and practical next steps" },
  },
  {
    key: "criminal",
    label: { ar: "القانون الجزائي", en: "Criminal law" },
    description: { ar: "البلاغات والتحقيقات وحقوق الأطراف", en: "Reports, investigations, and the rights of the parties" },
  },
];

export const INFOGRAPHICS: InfographicItem[] = [
  {
    slug: "uae-lease-registration",
    title: { ar: "تسجيل عقد الإيجار: إيجاري وتوثيق", en: "Lease registration: Ejari & Tawtheeq" },
    description: { ar: "أين تُسجّل عقدك في دبي وأبوظبي، ولماذا يحميك التسجيل عند أي نزاع.", en: "Where to register your lease in Dubai and Abu Dhabi, and why registration protects you in any dispute." },
    category: "property",
    categoryLabel: { ar: "العقار والضمانات", en: "Property & security" },
    image: "/infographics/uae-lease-registration.svg",
    topics: [
      { ar: "تسجيل", en: "Registration" },
      { ar: "إيجار", en: "Rental" },
    ],
    tags: ["إيجار", "إيجاري", "توثيق", "تسجيل", "lease", "registration"],
    readTime: 3,
    popularity: 2600,
    featured: true,
    accent: "teal",
  },
  {
    slug: "uae-labor-rights-steps",
    title: { ar: "حقوقك العمالية في 6 خطوات", en: "Your labour rights in 6 steps" },
    description: { ar: "من العقد والإجازات إلى الشكوى لدى الوزارة وحساب مكافأة نهاية الخدمة.", en: "From contracts and leave to filing a MOHRE complaint and calculating gratuity." },
    category: "procedure",
    categoryLabel: { ar: "إجراءات عملية", en: "Practical procedures" },
    image: "/infographics/uae-labor-rights-steps.svg",
    topics: [
      { ar: "مواعيد قانونية", en: "Deadlines" },
      { ar: "إيجار", en: "Workplace" },
    ],
    tags: ["عمل", "أجور", "إجازة", "شكوى", "labor", "wages"],
    readTime: 4,
    popularity: 2400,
    featured: true,
    accent: "gold",
  },
  {
    slug: "uae-court-notice-steps",
    title: { ar: "استلمت تبليغ محكمة؟ افعل هذا أولاً", en: "Received a court notice? Do this first" },
    description: { ar: "قراءة السند، التحقق من رقم القضية، وحفظ المهل قبل أي رد.", en: "Read the notice, verify the case number, and protect deadlines before responding." },
    category: "procedure",
    categoryLabel: { ar: "إجراءات عملية", en: "Practical procedures" },
    image: "/infographics/uae-court-notice-steps.svg",
    topics: [
      { ar: "مواعيد قانونية", en: "Deadlines" },
      { ar: "تبليغ إلكتروني", en: "Electronic notice" },
    ],
    tags: ["محكمة", "تبليغ", "تنفيذ", "مواعيد", "court", "notice"],
    readTime: 3,
    popularity: 2200,
    accent: "blue",
  },
  {
    slug: "uae-returned-cheques",
    title: { ar: "الشيك المرتجع: ثبّت وتصرّف", en: "Returned cheque: document, then act" },
    description: { ar: "إشعار البنك الرسمي أولاً، ثم اختيار المسار المناسب مع مختص قانوني في الإمارات.", en: "Get the bank's official return notice first, then choose the right path with a UAE legal professional." },
    category: "commercial",
    categoryLabel: { ar: "المعاملات التجارية", en: "Commercial matters" },
    image: "/infographics/uae-returned-cheques.svg",
    topics: [
      { ar: "شيكات", en: "Checks" },
      { ar: "تنفيذ", en: "Enforcement" },
    ],
    tags: ["شيك", "بنك", "تنفيذ", "مطالبة", "cheque"],
    readTime: 4,
    popularity: 2000,
    accent: "gold",
  },
  {
    slug: "uae-consumer-defect-steps",
    title: { ar: "سلعة معيبة؟ خطوات المطالبة", en: "Defective product? Claiming steps" },
    description: { ar: "مطالبة كتابية، توثيق العيب، ثم شكوى حماية المستهلك عند التعنت.", en: "Written claim, defect documentation, then a consumer-protection complaint if the seller refuses." },
    category: "commercial",
    categoryLabel: { ar: "المعاملات التجارية", en: "Commercial matters" },
    image: "/infographics/uae-consumer-defect-steps.svg",
    topics: [
      { ar: "عقود", en: "Contracts" },
      { ar: "إثبات", en: "Evidence" },
    ],
    tags: ["مستهلك", "عيب", "ضمان", "شكوى", "consumer"],
    readTime: 3,
    popularity: 1700,
    accent: "teal",
  },
  {
    slug: "false-testimony-uae",
    title: { ar: "شهادة الزور: ابنِ ملف أدلة أولاً", en: "False testimony: build the evidence file first" },
    description: { ar: "فرّق بين الخطأ والكذب العمدي، ورتّب التناقضات مقابل الأدلة الموضوعية قبل أي بلاغ.", en: "Separate mistake from deliberate lying, and map contradictions against hard evidence before any report." },
    category: "criminal",
    categoryLabel: { ar: "القانون الجزائي", en: "Criminal law" },
    image: "/infographics/false-testimony-uae.svg",
    topics: [
      { ar: "شهادة الزور", en: "False testimony" },
      { ar: "إثبات", en: "Evidence" },
    ],
    tags: ["شهادة زور", "شكوى", "أدلة", "تحقيق", "false testimony", "evidence"],
    readTime: 4,
    popularity: 1500,
    accent: "violet",
  },
];

export function getInfographicBySlug(slug: string) {
  return INFOGRAPHICS.find((item) => item.slug === slug);
}

export function getTopInfographics(limit = 5) {
  return [...INFOGRAPHICS].sort((a, b) => b.popularity - a.popularity).slice(0, limit);
}

export function getFeaturedInfographics(limit = 9) {
  const featured = INFOGRAPHICS.filter((item) => item.featured);
  const rest = INFOGRAPHICS.filter((item) => !item.featured);
  return [...featured, ...rest].slice(0, limit);
}

export type InfographicTopic = { key: string; label: { ar: string; en: string } };

const TOPIC_KEYS: Array<{ key: string; label: { ar: string; en: string } }> = [
  { key: "mortgage", label: { ar: "رهن وضمانات", en: "Mortgage & securities" } },
  { key: "ownership", label: { ar: "ملكية وحقوق عينية", en: "Ownership & real rights" } },
  { key: "contracts", label: { ar: "عقود", en: "Contracts" } },
  { key: "evidence", label: { ar: "إثبات", en: "Evidence" } },
  { key: "checks", label: { ar: "شيكات", en: "Checks" } },
  { key: "deadlines", label: { ar: "مواعيد قانونية", en: "Deadlines" } },
  { key: "enforcement", label: { ar: "تنفيذ", en: "Enforcement" } },
  { key: "notice", label: { ar: "تبليغ إلكتروني", en: "Electronic notice" } },
  { key: "everyday", label: { ar: "حقوق يومية", en: "Everyday rights" } },
  { key: "foundations", label: { ar: "أساسيات القانون", en: "Legal foundations" } },
];

const TOPIC_TO_KEYS: Record<string, string> = {
  "رهن": "mortgage",
  "ضمانات": "mortgage",
  "تسجيل": "mortgage",
  "حقوق عينية": "ownership",
  "ملكية": "ownership",
  "التزامات": "ownership",
  "عقود": "contracts",
  "إقرار": "evidence",
  "إثبات": "evidence",
  "شهادة الزور": "evidence",
  "شيكات": "checks",
  "تنفيذ": "enforcement",
  "مواعيد قانونية": "deadlines",
  "تبليغ إلكتروني": "notice",
  "بريد إلكتروني": "notice",
  "رسائل": "notice",
  "شروط قانونية": "notice",
  "حقوق يومية": "everyday",
  "إيجار": "everyday",
  "مسؤولية مدنية": "everyday",
  "أساسيات القانون": "foundations",
};

function topicKeyOf(ar: string): string {
  return TOPIC_TO_KEYS[ar] ?? ar;
}

/** Distinct topics across the library, used for the multi-select topic chips. */
export const TOPICS: InfographicTopic[] = TOPIC_KEYS.map((t) => ({
  ...t,
}));

/** Map each infographic to its normalized topic keys for filtering. */
export function topicKeysOf(item: InfographicItem): string[] {
  return Array.from(new Set(item.topics.map((topic) => topicKeyOf(topic.ar))));
}
