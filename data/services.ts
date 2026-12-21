/**
 * Service Catalog Seed Data — M2 (Decision §6)
 *
 * Version-controlled definitions of the 4 initial services + their procedures.
 * Mirrors the pattern of data/uae-corpus.ts — edit this file + re-run
 * `npm run db:seed-services` to update the catalog.
 *
 * IMPORTANT: citation.corpusSlug fields reference slugs in
 * data/uae-corpus.ts. If a slug doesn't exist, the seed script logs a
 * warning but doesn't fail — the citation is silently skipped.
 */

// ── Types (mirrors the Prisma models) ───────────────────────────────────────

export type ServiceCategorySlug = "poa" | "contract_review" | "lease_drafting" | "legal_consultation" | "other";
export type ServiceDeliveryModeSlug = "fully_remote" | "hybrid" | "in_person_required" | "case_by_case" | "unknown";

export interface ServiceRequirementSeed {
  documentNameAr: string;
  documentNameEn: string;
  descriptionAr?: string;
  descriptionEn?: string;
  isRequired?: boolean;
  acceptFormats?: string[];
  maxFileSizeMb?: number;
  sortOrder: number;
}

export interface ServiceSourceCitationSeed {
  /** References a slug in data/uae-corpus.ts (resolved to corpusId at seed time) */
  corpusSlug?: string;
  /** Optional: a label like "Article 32 — Civil Code" */
  articleLabel?: string;
  contextAr?: string;
  contextEn?: string;
}

export interface ProcedureStepSeed {
  sortOrder: number;
  nameAr: string;
  nameEn: string;
  descriptionAr?: string;
  descriptionEn?: string;
  requiresDocumentUpload?: boolean;
  requiresSignature?: boolean;
  requiresNotary?: boolean;
  requiresExternalSystem?: boolean;
  externalSystem?: string;
  estimatedHours?: number;
  citations?: ServiceSourceCitationSeed[];
}

export interface ServiceSeed {
  slug: string;
  nameAr: string;
  nameEn: string;
  descriptionAr?: string;
  descriptionEn?: string;
  category: ServiceCategorySlug;
  /** PracticeArea.slug from prisma/seed.ts */
  practiceAreaSlug?: string;
  /** Jurisdiction.code from prisma/seed.ts; null = available everywhere */
  jurisdictionCode?: string;
  deliveryMode: ServiceDeliveryModeSlug;
  priceAed: number;
  estimatedHours?: number;
  isActive: boolean;
  sortOrder: number;
  requirements: ServiceRequirementSeed[];
  procedure: {
    nameAr: string;
    nameEn: string;
    descriptionAr?: string;
    descriptionEn?: string;
    steps: ProcedureStepSeed[];
  };
  /** Service-level citations (independent of any step) */
  citations?: ServiceSourceCitationSeed[];
}

// ── The 4 initial services ─────────────────────────────────────────────────

export const SERVICES: ServiceSeed[] = [
  // ── 1. POA Drafting & Notarization ────────────────────────────────────────
  {
    slug: "poa-drafting",
    nameAr: "صياغة وتوثيق الوكالة",
    nameEn: "POA Drafting & Notarization",
    descriptionAr:
      "صياغة وكالة قانونية مخصصة لوضعك. يشمل توليد المستند، التوقيع، والتحضير للتسليم. الخدمة عن بُعد بالكامل دون الحاجة لزيارة المكتب.",
    descriptionEn:
      "Drafting of a customized power of attorney. Includes document generation, signing, and delivery preparation. Fully remote — no office visit required.",
    category: "poa",
    practiceAreaSlug: "civil",
    jurisdictionCode: "AE",
    deliveryMode: "fully_remote",
    priceAed: 450,
    estimatedHours: 48,
    isActive: true,
    sortOrder: 1,
    requirements: [
      {
        documentNameAr: "الهوية الشخصية للمالك (الموكل)",
        documentNameEn: "Personal ID of the Principal",
        descriptionAr: "صورة عن بطاقة الهوية الإماراتية أو جواز السفر للموكل.",
        descriptionEn: "Photo of the principal's Emirates ID or passport.",
        isRequired: true,
        acceptFormats: ["pdf", "jpg", "png"],
        maxFileSizeMb: 10,
        sortOrder: 1,
      },
      {
        documentNameAr: "الهوية الشخصية للممثل (الوكيل)",
        documentNameEn: "Personal ID of the Representative (Agent)",
        descriptionAr: "صورة عن بطاقة الهوية الإماراتية أو جواز السفر للوكيل.",
        descriptionEn: "Photo of the agent's Emirates ID or passport.",
        isRequired: true,
        acceptFormats: ["pdf", "jpg", "png"],
        maxFileSizeMb: 10,
        sortOrder: 2,
      },
    ],
    procedure: {
      nameAr: "إجراءات صياغة وتوثيق الوكالة",
      nameEn: "POA Drafting & Notarization Procedure",
      descriptionAr: "الخطوات الكاملة لصياغة وتوثيق الوكالة بدءاً من رفع المستندات وحتى التسليم.",
      descriptionEn: "Complete procedure for drafting + notarizing a POA, from document upload through delivery.",
      steps: [
        {
          sortOrder: 1,
          nameAr: "رفع الهويات",
          nameEn: "Upload IDs",
          descriptionAr: "يرفع الموكل والوكيل نسخاً من بطاقات هوياتهم الإماراتية أو جوازات سفرهم.",
          descriptionEn: "The principal and agent upload copies of their Emirates IDs or passports.",
          requiresDocumentUpload: true,
          estimatedHours: 1,
        },
        {
          sortOrder: 2,
          nameAr: "تعبئة بيانات الوكالة",
          nameEn: "Fill POA details",
          descriptionAr: "يحدد الموكل: نطاق الوكالة، صلاحيات الوكيل، مدة الوكالة، والقيود.",
          descriptionEn: "The principal specifies: POA scope, agent's authorities, duration, and restrictions.",
          estimatedHours: 1,
        },
        {
          sortOrder: 3,
          nameAr: "توليد مستند الوكالة",
          nameEn: "Generate POA document",
          descriptionAr: "يقوم النظام بصياغة مسودة الوكالة بناءً على البيانات المُدخلة.",
          descriptionEn: "The system drafts the POA based on the entered data.",
          estimatedHours: 24,
        },
        {
          sortOrder: 4,
          nameAr: "توقيع الوكالة",
          nameEn: "Sign the POA",
          descriptionAr: "يوقع الموكل على الوكالة إلكترونياً (التوقيع الإلكتروني الكامل سيُضاف في مرحلة لاحقة).",
          descriptionEn: "The principal signs the POA electronically (full e-sign integration is deferred to a later milestone).",
          requiresSignature: true,
          estimatedHours: 1,
          citations: [
            {
              corpusSlug: "civil-art868-agency-validity",
              articleLabel: "المادة 868 — قانون المعاملات المدنية الاتحادي (25/2025)",
              contextAr: "تشترط المادة 868 لصحة الوكالة أهلية الموكل للتصرف وأهلية الوكيل وقابلية الموضوع للإنابة.",
              contextEn: "Article 868 requires the principal's capacity to dispose, the agent's eligibility, and a delegable subject matter.",
            },
          ],
        },
        {
          sortOrder: 5,
          nameAr: "تسليم الوكالة",
          nameEn: "Deliver the POA",
          descriptionAr: "يتم تسليم الوكالة النهائية للموكل بتنسيق PDF جاهز للاستخدام.",
          descriptionEn: "The final POA is delivered to the principal as a ready-to-use PDF.",
          estimatedHours: 24,
        },
      ],
    },
    citations: [
      {
        corpusSlug: "civil-art867-agency-form",
        articleLabel: "المادة 867 — قانون المعاملات المدنية الاتحادي (25/2025)",
        contextAr: "تخضع الوكالة وفق المادة 867 لشكل التصرف موضوعها؛ وتستلزم أعمالها الجوهرية وكالة خاصة وفق المادة 870.",
        contextEn: "Under Article 867 the POA follows the form of its subject act; substantive dispositions need a special POA (Article 870).",
      },
    ],
  },

  // ── 2. Contract Review ────────────────────────────────────────────────────
  {
    slug: "contract-review",
    nameAr: "مراجعة العقد",
    nameEn: "Contract Review",
    descriptionAr:
      "مراجعة قانونية لعقد عمل أو إيجار أو عقد تجاري. يحدد المحامي المخاطر، يقترح تعديلات، ويعطي توصيات. خدمة عن بُعد بالكامل.",
    descriptionEn:
      "Legal review of an employment, lease, or commercial contract. A lawyer identifies risks, suggests edits, and provides recommendations. Fully remote.",
    category: "contract_review",
    practiceAreaSlug: "contract",
    jurisdictionCode: "AE",
    deliveryMode: "fully_remote",
    priceAed: 350,
    estimatedHours: 24,
    isActive: true,
    sortOrder: 2,
    requirements: [
      {
        documentNameAr: "نسخة عن العقد",
        documentNameEn: "Contract document",
        descriptionAr: "نسخة PDF عن العقد الذي ترغب بمراجعته.",
        descriptionEn: "A PDF copy of the contract you want reviewed.",
        isRequired: true,
        acceptFormats: ["pdf"],
        maxFileSizeMb: 10,
        sortOrder: 1,
      },
      {
        documentNameAr: "وصف السياق (اختياري)",
        documentNameEn: "Context description (optional)",
        descriptionAr: "نبذة عن دورك في العقد وأي مخاوف محددة لديك.",
        descriptionEn: "Brief note about your role in the contract and any specific concerns.",
        isRequired: false,
        sortOrder: 2,
      },
    ],
    procedure: {
      nameAr: "إجراءات مراجعة العقد",
      nameEn: "Contract Review Procedure",
      descriptionAr: "الخطوات الكاملة لمراجعة العقد من الرفع حتى التسليم.",
      descriptionEn: "Complete procedure for reviewing a contract, from upload through delivery.",
      steps: [
        {
          sortOrder: 1,
          nameAr: "رفع العقد",
          nameEn: "Upload contract",
          descriptionAr: "يرفع المستخدم نسخة PDF عن العقد المراد مراجعته.",
          descriptionEn: "The user uploads a PDF copy of the contract to be reviewed.",
          requiresDocumentUpload: true,
          estimatedHours: 1,
        },
        {
          sortOrder: 2,
          nameAr: "مراجعة المحامي",
          nameEn: "Lawyer review",
          descriptionAr: "يراجع المحامي العقد، يحدد المخاطر، يقترح تعديلات، ويضيف ملاحظات.",
          descriptionEn: "The lawyer reviews the contract, identifies risks, suggests edits, and adds comments.",
          estimatedHours: 24,
        },
        {
          sortOrder: 3,
          nameAr: "تسليم المراجعة",
          nameEn: "Deliver review",
          descriptionAr: "يقدم المحامي تقريراً مفصلاً بالمخاطر والتوصيات والتعديلات المقترحة.",
          descriptionEn: "The lawyer delivers a detailed report with risks, recommendations, and suggested edits.",
          estimatedHours: 1,
        },
      ],
    },
    citations: [
      {
        corpusSlug: "civil-art125-offer-acceptance",
        articleLabel: "المادة 125 — قانون المعاملات المدنية الاتحادي (25/2025)",
        contextAr: "تنظم المادة 125 انعقاد العقد بالإيجاب والقبول.",
        contextEn: "Article 125 governs contract conclusion by offer and acceptance.",
      },
    ],
  },

  // ── 3. Lease Drafting ─────────────────────────────────────────────────────
  {
    slug: "lease-drafting",
    nameAr: "صياغة عقد الإيجار",
    nameEn: "Lease Drafting",
    descriptionAr:
      "صياغة عقد إيجار سكني أو تجاري مخصص لاحتياجاتك. يغطي الأطراف، الإيجار، المدة، والشروط الخاصة. خدمة عن بُعد بالكامل.",
    descriptionEn:
      "Drafting of a residential or commercial lease agreement tailored to your needs. Covers parties, rent, duration, and special clauses. Fully remote.",
    category: "lease_drafting",
    practiceAreaSlug: "landlord-tenant",
    jurisdictionCode: "AE",
    deliveryMode: "fully_remote",
    priceAed: 450,
    estimatedHours: 48,
    isActive: true,
    sortOrder: 3,
    requirements: [
      {
        documentNameAr: "تفاصيل العقار",
        documentNameEn: "Property details",
        descriptionAr: "العنوان، النوع (سكني/تجاري)، المساحة، وأي تفاصيل خاصة بالعقار.",
        descriptionEn: "Address, type (residential/commercial), size, and any special property details.",
        isRequired: true,
        sortOrder: 1,
      },
      {
        documentNameAr: "هوية المالك",
        documentNameEn: "Landlord ID",
        descriptionAr: "صورة عن بطاقة الهوية الإماراتية أو جواز السفر للمالك.",
        descriptionEn: "Photo of the landlord's Emirates ID or passport.",
        isRequired: true,
        acceptFormats: ["pdf", "jpg", "png"],
        maxFileSizeMb: 10,
        sortOrder: 2,
      },
      {
        documentNameAr: "هوية المستأجر",
        documentNameEn: "Tenant ID",
        descriptionAr: "صورة عن بطاقة الهوية الإماراتية أو جواز السفر للمستأجر.",
        descriptionEn: "Photo of the tenant's Emirates ID or passport.",
        isRequired: true,
        acceptFormats: ["pdf", "jpg", "png"],
        maxFileSizeMb: 10,
        sortOrder: 3,
      },
    ],
    procedure: {
      nameAr: "إجراءات صياغة عقد الإيجار",
      nameEn: "Lease Drafting Procedure",
      descriptionAr: "الخطوات الكاملة لصياغة عقد الإيجار من رفع المستندات حتى التسليم.",
      descriptionEn: "Complete procedure for drafting a lease, from document upload through delivery.",
      steps: [
        {
          sortOrder: 1,
          nameAr: "رفع المستندات",
          nameEn: "Upload documents",
          descriptionAr: "يرفع المالك والمستأجر هوياتهم + تفاصيل العقار.",
          descriptionEn: "Landlord and tenant upload their IDs + property details.",
          requiresDocumentUpload: true,
          estimatedHours: 1,
        },
        {
          sortOrder: 2,
          nameAr: "جمع شروط الإيجار",
          nameEn: "Collect lease terms",
          descriptionAr: "يحدد المستخدم: مبلغ الإيجار، مدة العقد، الأطراف، وأي شروط خاصة.",
          descriptionEn: "The user specifies: rent amount, lease duration, parties, and any special clauses.",
          estimatedHours: 1,
        },
        {
          sortOrder: 3,
          nameAr: "صياغة المحامي للعقد",
          nameEn: "Lawyer drafts the lease",
          descriptionAr: "يصوغ المحامي عقد الإيجار بناءً على الشروط المُدخلة.",
          descriptionEn: "The lawyer drafts the lease agreement based on the entered terms.",
          estimatedHours: 24,
        },
        {
          sortOrder: 4,
          nameAr: "تسليم العقد",
          nameEn: "Deliver lease",
          descriptionAr: "يتم تسليم عقد الإيجار النهائي للمستخدم بتنسيق PDF.",
          descriptionEn: "The final lease agreement is delivered to the user as a PDF.",
          estimatedHours: 24,
        },
      ],
    },
    citations: [
      {
        corpusSlug: "civil-art685-lease-definition",
        articleLabel: "المادة 685 — قانون المعاملات المدنية الاتحادي (25/2025)",
        contextAr: "تعرّف المادة 685 الإيجار بأنه تمكين المستأجر من الانتفاع بشيء معين لمدة معينة مقابل أجرة معلومة، ويُستكمل التنظيم المحلي بالتسجيل (إيجاري/توثيق).",
        contextEn: "Article 685 defines a lease as enabling the lessee to benefit from a specific thing for a specific period for a known rent; local registration (Ejari/Tawtheeq) completes the regime.",
      },
    ],
  },

  // ── 4. Legal Consultation ──────────────────────────────────────────────────
  {
    slug: "legal-consultation",
    nameAr: "استشارة قانونية",
    nameEn: "Legal Consultation",
    descriptionAr:
      "استشارة قانونية مدتها ساعة واحدة عبر الهاتف أو الفيديو مع محامٍ مختص. تناقش فيها وضعك القانوني وتحصل على توصيات مبدئية.",
    descriptionEn:
      "1-hour legal consultation via phone or video with a qualified lawyer. Discuss your legal situation and get initial recommendations.",
    category: "legal_consultation",
    practiceAreaSlug: "civil",
    jurisdictionCode: "AE",
    deliveryMode: "fully_remote",
    priceAed: 300,
    estimatedHours: 2,
    isActive: true,
    sortOrder: 4,
    requirements: [],
    procedure: {
      nameAr: "إجراءات الاستشارة القانونية",
      nameEn: "Legal Consultation Procedure",
      descriptionAr: "الخطوات الكاملة للاستشارة من الجدولة حتى الحضور.",
      descriptionEn: "Complete procedure for a consultation, from scheduling through attendance.",
      steps: [
        {
          sortOrder: 1,
          nameAr: "جدولة الاستشارة",
          nameEn: "Schedule consultation",
          descriptionAr: "يختار المستخدم موعداً مناسباً من أوقات توفّر المحامي.",
          descriptionEn: "The user picks a convenient time from the lawyer's availability.",
          estimatedHours: 1,
        },
        {
          sortOrder: 2,
          nameAr: "حضور الاستشارة",
          nameEn: "Attend consultation",
          descriptionAr: "تجري الاستشارة عبر الهاتف أو الفيديو لمدة ساعة. يسجل المحامي التوصيات في الملف.",
          descriptionEn: "The consultation takes place via phone or video for 1 hour. The lawyer records recommendations in the matter.",
          estimatedHours: 1,
        },
      ],
    },
    citations: [],
  },
];
