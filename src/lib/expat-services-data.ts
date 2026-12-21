// ---------------------------------------------------------------------------
// Expat Legal Services — remote-friendly legal procedures for UAEs
// abroad and foreign nationals with legal needs inside UAE.
//
// Static, versioned content (same pattern as src/lib/guides-data.ts).
// Edit this file to add/update services shown on /expats and /expats/[slug].
// ---------------------------------------------------------------------------

export type ExpatServiceCategory =
  | "property"
  | "poa"
  | "inheritance"
  | "litigation"
  | "company"
  | "document"
  | "civil_status";

export type RemoteEligibility = "fully_remote" | "partially_remote" | "in_person_required";

export type RequirementBadge = "required" | "optional";
export type RequirementProvider = "lawyer" | "client" | "authority";
export type RequirementTiming = "on_submission" | "on_receipt" | "on_signing";
export type RequirementFlag = "original" | "notarized" | "certified" | "no_digital_copies";

export interface ExpatServiceRequirement {
  nameAr: string;
  nameEn: string;
  badge: RequirementBadge;
  providedBy: RequirementProvider;
  timing: RequirementTiming;
  flags?: RequirementFlag[];
}

export interface ExpatServiceSource {
  nameAr: string;
  nameEn: string;
  orgAr: string;
  orgEn: string;
  descriptionAr: string;
  descriptionEn: string;
  url: string;
}

export interface ExpatService {
  slug: string;
  code: string; // internal reference code, e.g. JO-PROP-SALE-ABROAD
  category: ExpatServiceCategory;
  nameAr: string;
  nameEn: string;
  taglineAr: string;
  taglineEn: string;
  descriptionAr: string;
  descriptionEn: string;
  priceMinAed: number;
  priceMaxAed: number;
  estimatedDays: number;
  remoteEligibility: RemoteEligibility;
  /** Steps that can be completed fully remotely */
  remoteSteps: { ar: string; en: string }[];
  /** Steps that require the client's personal, in-person attendance */
  inPersonSteps: { ar: string; en: string }[];
  governingBodyAr: string;
  governingBodyEn: string;
  platformFeeAed: number;
  govFeesNote: { ar: string; en: string };
  requirements: ExpatServiceRequirement[];
  sources: ExpatServiceSource[];
}

export const EXPAT_SERVICE_CATEGORIES: Record<
  ExpatServiceCategory,
  { ar: string; en: string; icon: string }
> = {
  property: { ar: "عقار", en: "Property", icon: "Building2" },
  poa: { ar: "وكالة", en: "POA", icon: "FileSignature" },
  inheritance: { ar: "إرث", en: "Inheritance", icon: "Users" },
  litigation: { ar: "قضية", en: "Case", icon: "Gavel" },
  company: { ar: "شركة / عمل", en: "Company / Work", icon: "Briefcase" },
  document: { ar: "مستند", en: "Document", icon: "FileText" },
  civil_status: { ar: "أحوال مدنية", en: "Civil Status", icon: "IdCard" },
};

export const EXPAT_SERVICES: ExpatService[] = [
  // ── 1. Sell property from abroad ──────────────────────────────────────────
  {
    slug: "sell-property-abroad",
    code: "AE-PROP-SALE-ABROAD",
    category: "property",
    nameAr: "بيع العقار من الخارج",
    nameEn: "Sell Property from Abroad",
    taglineAr: "بيع عقارك في الإمارات وأنت خارج البلد",
    taglineEn: "Sell your property in UAE while you're outside the country",
    descriptionAr:
      "خدمة متكاملة لبيع العقارات الإماراتية من قِبل مالك يقيمون خارج الإمارات. تشمل إعداد وكالة خاصة بعقد البيع، التحقق من سند الملكية، إعداد عقد البيع، إجراء الكشف العاجل، وتسجيل نقل الملكية في دائرة الأراضي.",
    descriptionEn:
      "A complete service for selling UAE real estate for owners who live abroad. Includes drafting a special power of attorney for the sale contract, verifying the title deed, drafting the sale contract, running an urgent property inspection, and registering the ownership transfer at the Land Department.",
    priceMinAed: 1500,
    priceMaxAed: 4500,
    estimatedDays: 45,
    remoteEligibility: "partially_remote",
    remoteSteps: [],
    inPersonSteps: [
      {
        ar: "إصدار الوكالة الخاصة بعقد البيع يستلزم حضور الموكل شخصياً لدى كاتب العدل الإماراتي أو السفارة/القنصلية، أو توثيقها محلياً ثم تصديقها من الخارجية الإماراتية.",
        en: "Issuing the special power of attorney for the sale requires the principal's personal attendance at a UAE notary or the embassy/consulate, or local notarization followed by authentication from the UAE Ministry of Foreign Affairs.",
      },
    ],
    governingBodyAr: "دائرة الأراضي والمساحة + كاتب العدل",
    governingBodyEn: "Land & Survey Department + Notary Public",
    platformFeeAed: 200,
    govFeesNote: {
      ar: "رسوم دائرة الأراضي تُدفع مباشرة للدائرة وتشمل رسوم التسجيل والكشف والطوابع. لا تشملها منصتنا.",
      en: "Land Department fees are paid directly to the department and include registration, inspection, and stamp fees. Not included in our platform fees.",
    },
    requirements: [
      {
        nameAr: "نسخة عن هوية المشتري أو جواز السفر",
        nameEn: "Copy of the buyer's ID or passport",
        badge: "required",
        providedBy: "lawyer",
        timing: "on_receipt",
      },
      {
        nameAr: "براءة ذمة بلدية",
        nameEn: "Municipality clearance certificate",
        badge: "optional",
        providedBy: "authority",
        timing: "on_submission",
      },
      {
        nameAr: "مسودة عقد البيع",
        nameEn: "Draft sale contract",
        badge: "required",
        providedBy: "lawyer",
        timing: "on_signing",
      },
      {
        nameAr: "وكالة رسمية خاصة بعقد البيع",
        nameEn: "Official special power of attorney for the sale",
        badge: "required",
        providedBy: "client",
        timing: "on_submission",
        flags: ["original", "notarized", "certified", "no_digital_copies"],
      },
      {
        nameAr: "نسخة عن هوية البائع الإماراتية أو جواز السفر",
        nameEn: "Copy of the seller's UAE ID or passport",
        badge: "required",
        providedBy: "client",
        timing: "on_receipt",
      },
      {
        nameAr: "براءة ذمة ضريبية",
        nameEn: "Tax clearance certificate",
        badge: "required",
        providedBy: "authority",
        timing: "on_submission",
      },
      {
        nameAr: "سند الملكية الأصلي",
        nameEn: "Original title deed",
        badge: "required",
        providedBy: "client",
        timing: "on_receipt",
        flags: ["original"],
      },
    ],
    sources: [
      {
        nameAr: "دائرة الأراضي والمساحة",
        nameEn: "Land & Survey Department",
        orgAr: "دائرة الأراضي",
        orgEn: "Land Department",
        descriptionAr: "المرجع الرسمي لتسجيل نقل ملكية العقارات في الإمارات.",
        descriptionEn: "The official reference for registering real-estate ownership transfers in UAE.",
        url: "https://dubailand.gov.ae",
      },
      {
        nameAr: "كاتب العدل – وزارة العدل",
        nameEn: "Notary Public – Ministry of Justice",
        orgAr: "كاتب عدل",
        orgEn: "Notary Public",
        descriptionAr: "توثيق التوكيلات والإقرارات الرسمية. بعض المعاملات تتطلب حضوراً شخصياً.",
        descriptionEn: "Notarizes official powers of attorney and declarations. Some transactions require personal attendance.",
        url: "https://moj.gov.ae",
      },
    ],
  },

  // ── 2. Official power of attorney ─────────────────────────────────────────
  {
    slug: "official-poa",
    code: "AE-POA-ISSUE",
    category: "poa",
    nameAr: "توكيل رسمي",
    nameEn: "Official Power of Attorney",
    taglineAr: "إصدار توكيل رسمي للتصرف في الإمارات",
    taglineEn: "Issue an official power of attorney to act on your behalf in UAE",
    descriptionAr:
      "إصدار وكالة رسمية تخوّل شخصاً موثوقاً به بالتصرف نيابة عنك في معاملة أو أكثر داخل الإمارات — بيع أو شراء عقار، متابعة قضية، إنهاء معاملة حكومية، أو إدارة أعمال.",
    descriptionEn:
      "Issue an official power of attorney authorizing a trusted person to act on your behalf for one or more matters in UAE — selling or buying property, following up on a case, completing a government transaction, or managing your affairs.",
    priceMinAed: 400,
    priceMaxAed: 1300,
    estimatedDays: 14,
    remoteEligibility: "partially_remote",
    remoteSteps: [
      {
        ar: "صياغة نص الوكالة وتحديد الصلاحيات يمكن إنجازهما عن بُعد بالكامل.",
        en: "Drafting the POA text and defining the granted authorities can be done fully remotely.",
      },
    ],
    inPersonSteps: [
      {
        ar: "التوقيع النهائي يستلزم حضور الموكل شخصياً أمام كاتب العدل الإماراتي، أو السفارة/القنصلية الإماراتية، أو توثيقها محلياً ثم تصديقها من الخارجية.",
        en: "The final signature requires the principal's personal attendance before a UAE notary, the UAE embassy/consulate, or local notarization followed by authentication from Foreign Affairs.",
      },
    ],
    governingBodyAr: "كاتب العدل + وزارة الخارجية",
    governingBodyEn: "Notary Public + Ministry of Foreign Affairs",
    platformFeeAed: 120,
    govFeesNote: {
      ar: "رسوم التوثيق والتصديق تُدفع مباشرة للجهات الرسمية ولا تشملها منصتنا.",
      en: "Notarization and authentication fees are paid directly to the relevant authorities and are not included in our platform fees.",
    },
    requirements: [
      {
        nameAr: "نسخة عن هوية الموكل أو جواز السفر",
        nameEn: "Copy of the principal's ID or passport",
        badge: "required",
        providedBy: "client",
        timing: "on_submission",
      },
      {
        nameAr: "نسخة عن هوية الوكيل الإماراتية",
        nameEn: "Copy of the agent's UAE ID",
        badge: "required",
        providedBy: "client",
        timing: "on_submission",
      },
      {
        nameAr: "وصف الصلاحيات ونطاق الوكالة",
        nameEn: "Description of the authorities and POA scope",
        badge: "required",
        providedBy: "client",
        timing: "on_submission",
      },
    ],
    sources: [
      {
        nameAr: "كاتب العدل – وزارة العدل",
        nameEn: "Notary Public – Ministry of Justice",
        orgAr: "كاتب عدل",
        orgEn: "Notary Public",
        descriptionAr: "الجهة المسؤولة عن توثيق الوكالات الرسمية داخل الإمارات.",
        descriptionEn: "Responsible for notarizing official powers of attorney inside UAE.",
        url: "https://moj.gov.ae",
      },
      {
        nameAr: "وزارة الخارجية وشؤون المغتربين",
        nameEn: "Ministry of Foreign Affairs and Expatriates",
        orgAr: "الخارجية",
        orgEn: "Foreign Affairs",
        descriptionAr: "تصديق الوكالات الصادرة أو الموثقة من خارج الإمارات.",
        descriptionEn: "Authenticates powers of attorney issued or notarized outside UAE.",
        url: "https://www.mofa.gov.ae",
      },
    ],
  },

  // ── 3. Estate & inheritance opening ───────────────────────────────────────
  {
    slug: "estate-inheritance",
    code: "AE-ESTATE-OPEN",
    category: "inheritance",
    nameAr: "افتتاح تركة وميراث",
    nameEn: "Estate & Inheritance Opening",
    taglineAr: "بدء إجراءات حصر الإرث وتوزيع التركة",
    taglineEn: "Start estate-inventory and inheritance-distribution proceedings",
    descriptionAr:
      "خدمة كاملة لفتح ملف التركة بعد وفاة أحد الأقارب في الإمارات — استخراج حصر الإرث الشرعي، جرد أموال المتوفى، وتوزيع التركة على الورثة وفق القانون، بما يناسب الورثة المقيمين خارج الإمارات.",
    descriptionEn:
      "A complete service for opening an estate file after the passing of a relative in UAE — obtaining the legal heirship certificate, inventorying the deceased's assets, and distributing the estate to heirs per the law, tailored for heirs residing abroad.",
    priceMinAed: 1000,
    priceMaxAed: 3500,
    estimatedDays: 60,
    remoteEligibility: "partially_remote",
    remoteSteps: [
      {
        ar: "جمع مستندات الورثة وتحديد نطاق التركة يمكن إنجازهما عن بُعد.",
        en: "Collecting heirs' documents and scoping the estate can be handled remotely.",
      },
    ],
    inPersonSteps: [
      {
        ar: "توكيل المحامي لمتابعة الإجراءات لدى قاضي القضاة يستلزم توكيلاً موثقاً بحضور شخصي أو عبر السفارة/القنصلية.",
        en: "Authorizing the lawyer to follow up with the Chief Islamic Justice Department requires a notarized POA via personal attendance or the embassy/consulate.",
      },
    ],
    governingBodyAr: "دائرة قاضي القضاة + دائرة الأراضي والمساحة",
    governingBodyEn: "Chief Islamic Justice Department + Land & Survey Department",
    platformFeeAed: 250,
    govFeesNote: {
      ar: "رسوم حصر الإرث ونقل الملكية للورثة تُدفع مباشرة للجهات الرسمية ولا تشملها منصتنا.",
      en: "Heirship-certificate and ownership-transfer fees are paid directly to the relevant authorities and are not included in our platform fees.",
    },
    requirements: [
      {
        nameAr: "شهادة وفاة المتوفى",
        nameEn: "Deceased's death certificate",
        badge: "required",
        providedBy: "client",
        timing: "on_submission",
        flags: ["original"],
      },
      {
        nameAr: "نسخ عن هويات الورثة",
        nameEn: "Copies of heirs' IDs",
        badge: "required",
        providedBy: "client",
        timing: "on_submission",
      },
      {
        nameAr: "وكالة موثقة من الورثة المقيمين خارج الإمارات",
        nameEn: "Notarized POA from heirs residing abroad",
        badge: "optional",
        providedBy: "client",
        timing: "on_submission",
        flags: ["notarized"],
      },
    ],
    sources: [
      {
        nameAr: "دائرة قاضي القضاة",
        nameEn: "Chief Islamic Justice Department",
        orgAr: "قاضي القضاة",
        orgEn: "Chief Justice Dept.",
        descriptionAr: "الجهة المسؤولة عن إصدار حجة حصر الإرث الشرعي.",
        descriptionEn: "Responsible for issuing the legal heirship certificate.",
        url: "https://www.abudhabi.gov.ae",
      },
      {
        nameAr: "دائرة الأراضي والمساحة",
        nameEn: "Land & Survey Department",
        orgAr: "دائرة الأراضي",
        orgEn: "Land Department",
        descriptionAr: "تسجيل نقل ملكية العقارات الموروثة على أسماء الورثة.",
        descriptionEn: "Registers the transfer of inherited real estate into heirs' names.",
        url: "https://dubailand.gov.ae",
      },
    ],
  },

  // ── 4. Representation before UAE courts ─────────────────────────────
  {
    slug: "court-representation",
    code: "AE-COURT-REP",
    category: "litigation",
    nameAr: "تمثيل أمام المحاكم الإماراتية",
    nameEn: "Representation before UAE Courts",
    taglineAr: "تمثيل الموكل أمام محاكم الصلح أو البداية أو الاستئناف",
    taglineEn: "Representing the client before magistrate, first-instance, or appeal courts",
    descriptionAr:
      "توكيل محامٍ مرخّص لتمثيلك في قضية قائمة أو جديدة أمام المحاكم الإماراتية، بما يشمل متابعة الجلسات وتقديم اللوائح ومتابعة التنفيذ، دون الحاجة لحضورك شخصياً في معظم الجلسات.",
    descriptionEn:
      "Retain a licensed lawyer to represent you in an existing or new case before UAE courts, including attending hearings, filing pleadings, and following up on enforcement — without needing your personal presence at most hearings.",
    priceMinAed: 2000,
    priceMaxAed: 9000,
    estimatedDays: 180,
    remoteEligibility: "partially_remote",
    remoteSteps: [
      {
        ar: "متابعة الملف، تقديم اللوائح والمذكرات، وحضور المحامي عن الجلسات يتم دون حاجة لسفرك.",
        en: "Case follow-up, filing pleadings and memos, and the lawyer's attendance at hearings happen without you needing to travel.",
      },
    ],
    inPersonSteps: [
      {
        ar: "توكيل المحامي (الوكالة القضائية) يستلزم توثيقاً بحضور شخصي أو عبر السفارة/القنصلية الإماراتية.",
        en: "Retaining the lawyer (special litigation POA) requires notarization via personal attendance or the UAE embassy/consulate.",
      },
      {
        ar: "بعض القضايا تستلزم حضورك الشخصي لجلسة استماع محددة بحسب طبيعة الدعوى.",
        en: "Some cases require your personal attendance at a specific hearing, depending on the nature of the case.",
      },
    ],
    governingBodyAr: "وزارة العدل — المحاكم النظامية",
    governingBodyEn: "Ministry of Justice — Regular Courts",
    platformFeeAed: 300,
    govFeesNote: {
      ar: "رسوم الدعوى والكشف والخبرة تُدفع مباشرة للمحكمة ولا تشملها منصتنا.",
      en: "Filing fees, inspection fees, and expert fees are paid directly to the court and are not included in our platform fees.",
    },
    requirements: [
      {
        nameAr: "وكالة قضائية خاصة موثقة",
        nameEn: "Notarized special litigation power of attorney",
        badge: "required",
        providedBy: "client",
        timing: "on_submission",
        flags: ["original", "notarized", "no_digital_copies"],
      },
      {
        nameAr: "مستندات القضية ذات الصلة",
        nameEn: "Relevant case documents",
        badge: "required",
        providedBy: "client",
        timing: "on_submission",
      },
      {
        nameAr: "لائحة الدعوى أو الحكم السابق (إن وجد)",
        nameEn: "Statement of claim or prior ruling (if any)",
        badge: "optional",
        providedBy: "client",
        timing: "on_submission",
      },
    ],
    sources: [
      {
        nameAr: "وزارة العدل",
        nameEn: "Ministry of Justice",
        orgAr: "وزارة العدل",
        orgEn: "Ministry of Justice",
        descriptionAr: "المرجع الرسمي للمحاكم النظامية ونظام التقاضي الإماراتي.",
        descriptionEn: "The official reference for UAE's regular court system and litigation procedures.",
        url: "https://moj.gov.ae",
      },
    ],
  },

  // ── 5. Establish a UAE company ──────────────────────────────────────
  {
    slug: "establish-uae-company",
    code: "AE-COMPANY-FORM",
    category: "company",
    nameAr: "تأسيس شركة إماراتية",
    nameEn: "Establish a UAE Company",
    taglineAr: "تأسيس شركة ذات مسؤولية محدودة أو مساهمة في الإمارات",
    taglineEn: "Register a limited-liability or shareholding company in UAE",
    descriptionAr:
      "تأسيس شركة إماراتية من الخارج — إعداد عقد التأسيس والنظام الداخلي، حجز الاسم التجاري، وتسجيل الشركة لدى دائرة مراقبة الشركات، مع إمكانية تنفيذ معظم الإجراءات عن بُعد عبر وكيل قانوني.",
    descriptionEn:
      "Register a UAE company from abroad — drafting the memorandum and articles of association, reserving the trade name, and registering the company with the Companies Control Department, with most steps completable remotely through a legal agent.",
    priceMinAed: 2500,
    priceMaxAed: 7000,
    estimatedDays: 30,
    remoteEligibility: "partially_remote",
    remoteSteps: [
      {
        ar: "حجز الاسم التجاري، صياغة عقد التأسيس، وتجهيز ملف التسجيل تتم عن بُعد بالكامل.",
        en: "Trade-name reservation, drafting the memorandum of association, and preparing the registration file are handled fully remotely.",
      },
    ],
    inPersonSteps: [
      {
        ar: "توقيع عقد التأسيس من المؤسسين غير المقيمين يستلزم توثيقاً بحضور شخصي أو عبر السفارة/القنصلية، ما لم يُفوَّض وكيل محلي بموجب وكالة موثقة.",
        en: "Non-resident founders signing the memorandum of association requires notarization via personal attendance or the embassy/consulate, unless a local agent is authorized under a notarized POA.",
      },
    ],
    governingBodyAr: "دائرة مراقبة الشركات — وزارة الصناعة والتجارة",
    governingBodyEn: "Companies Control Department — Ministry of Industry & Trade",
    platformFeeAed: 350,
    govFeesNote: {
      ar: "رسوم التسجيل والترخيص التجاري تُدفع مباشرة للدائرة ولا تشملها منصتنا.",
      en: "Registration and trade-license fees are paid directly to the department and are not included in our platform fees.",
    },
    requirements: [
      {
        nameAr: "نسخ عن هويات أو جوازات المؤسسين",
        nameEn: "Copies of founders' IDs or passports",
        badge: "required",
        providedBy: "client",
        timing: "on_submission",
      },
      {
        nameAr: "اسم الشركة المقترح ونشاطها",
        nameEn: "Proposed company name and activity",
        badge: "required",
        providedBy: "client",
        timing: "on_submission",
      },
      {
        nameAr: "عقد التأسيس والنظام الداخلي",
        nameEn: "Memorandum and articles of association",
        badge: "required",
        providedBy: "lawyer",
        timing: "on_signing",
      },
      {
        nameAr: "وكالة موثقة لوكيل محلي (للمؤسسين غير المقيمين)",
        nameEn: "Notarized POA for a local agent (for non-resident founders)",
        badge: "optional",
        providedBy: "client",
        timing: "on_submission",
        flags: ["notarized"],
      },
    ],
    sources: [
      {
        nameAr: "دائرة مراقبة الشركات",
        nameEn: "Companies Control Department",
        orgAr: "مراقبة الشركات",
        orgEn: "Companies Control Dept.",
        descriptionAr: "المرجع الرسمي لتسجيل الشركات في الإمارات.",
        descriptionEn: "The official reference for company registration in UAE.",
        url: "https://www.moec.gov.ae",
      },
    ],
  },

  // ── 6. Update civil status registry ───────────────────────────────────────
  {
    slug: "civil-status-update",
    code: "AE-CIVSTAT-UPDATE",
    category: "civil_status",
    nameAr: "تحديث قيد الأحوال المدنية",
    nameEn: "Update Civil Status Registry",
    taglineAr: "تحديث قيد عائلي أو ولادة أو وفاة في دائرة الأحوال المدنية",
    taglineEn: "Update a family, birth, or death record at the Civil Status Department",
    descriptionAr:
      "تحديث سجلات الأحوال المدنية الإماراتية بمناسبات الحياة التي وقعت خارج الإمارات — زواج، ولادة، وفاة، أو طلاق — وتوثيقها رسمياً في القيد العائلي لضمان الاعتراف بها في المعاملات الإماراتية.",
    descriptionEn:
      "Update UAE civil-status records for life events that occurred abroad — marriage, birth, death, or divorce — and officially register them in the family record to ensure recognition in UAE transactions.",
    priceMinAed: 300,
    priceMaxAed: 950,
    estimatedDays: 14,
    remoteEligibility: "partially_remote",
    remoteSteps: [
      {
        ar: "تجهيز المستندات وترجمتها وتقديم الطلب يمكن إنجازها عن بُعد عبر الوكيل القانوني.",
        en: "Preparing and translating documents and submitting the application can be handled remotely through the legal agent.",
      },
    ],
    inPersonSteps: [
      {
        ar: "بعض التحديثات تستلزم تصديق الوثيقة الأجنبية من السفارة/القنصلية الإماراتية في بلد وقوع الحدث قبل تقديمها.",
        en: "Some updates require the foreign document to be authenticated by the UAE embassy/consulate in the country where the event occurred before submission.",
      },
    ],
    governingBodyAr: "دائرة الأحوال المدنية والجوازات",
    governingBodyEn: "Civil Status & Passports Department",
    platformFeeAed: 100,
    govFeesNote: {
      ar: "رسوم التسجيل والتصديق تُدفع مباشرة للجهات الرسمية ولا تشملها منصتنا.",
      en: "Registration and authentication fees are paid directly to the relevant authorities and are not included in our platform fees.",
    },
    requirements: [
      {
        nameAr: "الوثيقة الأجنبية الأصلية (زواج/ولادة/وفاة/طلاق)",
        nameEn: "Original foreign document (marriage/birth/death/divorce)",
        badge: "required",
        providedBy: "client",
        timing: "on_submission",
        flags: ["original", "certified"],
      },
      {
        nameAr: "ترجمة معتمدة للوثيقة",
        nameEn: "Certified translation of the document",
        badge: "required",
        providedBy: "lawyer",
        timing: "on_submission",
      },
      {
        nameAr: "نسخة عن دفتر العائلة",
        nameEn: "Copy of the family booklet",
        badge: "optional",
        providedBy: "client",
        timing: "on_submission",
      },
    ],
    sources: [
      {
        nameAr: "دائرة الأحوال المدنية والجوازات",
        nameEn: "Civil Status & Passports Department",
        orgAr: "الأحوال المدنية",
        orgEn: "Civil Status Dept.",
        descriptionAr: "المرجع الرسمي لتحديث القيود العائلية في الإمارات.",
        descriptionEn: "The official reference for updating family records in UAE.",
        url: "https://icp.gov.ae",
      },
    ],
  },

  // ── 7. Document certification ─────────────────────────────────────────────
  {
    slug: "document-certification",
    code: "AE-DOC-CERT",
    category: "document",
    nameAr: "تصديق المستندات",
    nameEn: "Document Certification",
    taglineAr: "تصديق الوثائق الإماراتية للاستخدام في الخارج أو الأجنبية للاستخدام في الإمارات",
    taglineEn: "Authenticate UAE documents for use abroad, or foreign documents for use in UAE",
    descriptionAr:
      "خدمة تصديق المستندات الرسمية عبر سلسلة الجهات المختصة — كاتب العدل، وزارة الخارجية، والسفارات — لتصبح الوثيقة معترفاً بها قانونياً في الدولة المطلوبة.",
    descriptionEn:
      "A document-authentication service that walks an official document through the required chain — notary, Ministry of Foreign Affairs, and embassies — so it becomes legally recognized in the target country.",
    priceMinAed: 500,
    priceMaxAed: 1800,
    estimatedDays: 21,
    remoteEligibility: "partially_remote",
    remoteSteps: [
      {
        ar: "متابعة سلسلة التصديقات لدى الوزارات والسفارات ينفذها الوكيل القانوني نيابة عنك.",
        en: "Following up the chain of authentications at ministries and embassies is handled by the legal agent on your behalf.",
      },
    ],
    inPersonSteps: [
      {
        ar: "تسليم المستند الأصلي في بداية الإجراء يتطلب إرساله فعلياً أو تفويض وكيل محلي لاستلامه.",
        en: "Handing over the original document at the start of the process requires physically sending it or authorizing a local agent to receive it.",
      },
    ],
    governingBodyAr: "كاتب العدل + وزارة الخارجية والسفارات",
    governingBodyEn: "Notary Public + Ministry of Foreign Affairs & Embassies",
    platformFeeAed: 80,
    govFeesNote: {
      ar: "رسوم التصديق لدى كل جهة تُدفع مباشرة لها ولا تشملها منصتنا.",
      en: "Authentication fees charged by each authority are paid directly to them and are not included in our platform fees.",
    },
    requirements: [
      {
        nameAr: "المستند الأصلي المراد تصديقه",
        nameEn: "Original document to be certified",
        badge: "required",
        providedBy: "client",
        timing: "on_receipt",
        flags: ["original", "no_digital_copies"],
      },
      {
        nameAr: "نسخة عن هوية صاحب المستند",
        nameEn: "Copy of the document holder's ID",
        badge: "required",
        providedBy: "client",
        timing: "on_submission",
      },
      {
        nameAr: "الدولة المستهدفة لاستخدام المستند",
        nameEn: "Target country where the document will be used",
        badge: "required",
        providedBy: "client",
        timing: "on_submission",
      },
    ],
    sources: [
      {
        nameAr: "وزارة الخارجية وشؤون المغتربين",
        nameEn: "Ministry of Foreign Affairs and Expatriates",
        orgAr: "الخارجية",
        orgEn: "Foreign Affairs",
        descriptionAr: "الجهة المسؤولة عن تصديق المستندات الرسمية الإماراتية.",
        descriptionEn: "Responsible for authenticating official UAE documents.",
        url: "https://www.mofa.gov.ae",
      },
      {
        nameAr: "كاتب العدل – وزارة العدل",
        nameEn: "Notary Public – Ministry of Justice",
        orgAr: "كاتب عدل",
        orgEn: "Notary Public",
        descriptionAr: "الخطوة الأولى في توثيق أغلب المستندات قبل تصديقها.",
        descriptionEn: "The first step in notarizing most documents before authentication.",
        url: "https://moj.gov.ae",
      },
    ],
  },
];

export function getExpatServiceBySlug(slug: string): ExpatService | undefined {
  return EXPAT_SERVICES.find((s) => s.slug === slug);
}

export function getExpatServicesByCategory(category: ExpatServiceCategory | "all"): ExpatService[] {
  if (category === "all") return EXPAT_SERVICES;
  return EXPAT_SERVICES.filter((s) => s.category === category);
}

export const REMOTE_ELIGIBILITY_LABELS: Record<RemoteEligibility, { ar: string; en: string }> = {
  fully_remote: { ar: "عن بُعد بالكامل", en: "Fully remote" },
  partially_remote: { ar: "جزئياً عن بُعد", en: "Partially remote" },
  in_person_required: { ar: "يتطلب حضوراً شخصياً", en: "In-person required" },
};

// Suggested next steps — mirrors "ماذا تريد أن تنجز في الإمارات؟" from the reference design.
export const EXPAT_INTENTS: Record<
  ExpatServiceCategory,
  { textAr: string; textEn: string; slug: string }[]
> = {
  property: [
    { textAr: "أريد بيع عقار", textEn: "I want to sell property", slug: "sell-property-abroad" },
    { textAr: "أريد شراء عقار", textEn: "I want to buy property", slug: "sell-property-abroad" },
    { textAr: "أريد نقل ملكية", textEn: "I want to transfer ownership", slug: "sell-property-abroad" },
  ],
  poa: [
    { textAr: "أريد إصدار وكالة", textEn: "I want to issue a POA", slug: "official-poa" },
    { textAr: "أريد استخدام وكالة صادرة من الخارج", textEn: "I want to use a POA issued abroad", slug: "official-poa" },
    { textAr: "أريد توكيل محامٍ", textEn: "I want to retain a lawyer", slug: "official-poa" },
  ],
  litigation: [
    { textAr: "لدي قضية قائمة في الإمارات", textEn: "I have an ongoing case in UAE", slug: "court-representation" },
    { textAr: "أريد رفع قضية", textEn: "I want to file a case", slug: "court-representation" },
    { textAr: "أريد تنفيذ حكم", textEn: "I want to enforce a ruling", slug: "court-representation" },
  ],
  inheritance: [
    { textAr: "أحد أفراد عائلتي توفي في الإمارات", textEn: "A family member passed away in UAE", slug: "estate-inheritance" },
    { textAr: "أريد حصر الإرث", textEn: "I want an heirship inventory", slug: "estate-inheritance" },
    { textAr: "أريد نقل ملكية حصتي في التركة", textEn: "I want to transfer my inherited share", slug: "estate-inheritance" },
  ],
  document: [
    { textAr: "أريد تصديق مستند", textEn: "I want to certify a document", slug: "document-certification" },
    { textAr: "أريد استخدام مستند أجنبي في الإمارات", textEn: "I want to use a foreign document in UAE", slug: "document-certification" },
  ],
  company: [
    { textAr: "أريد تأسيس شركة", textEn: "I want to establish a company", slug: "establish-uae-company" },
    { textAr: "لدي شركة في الإمارات", textEn: "I already have a company in UAE", slug: "establish-uae-company" },
  ],
  civil_status: [
    { textAr: "أريد تحديث قيد عائلي", textEn: "I want to update a family record", slug: "civil-status-update" },
  ],
};
