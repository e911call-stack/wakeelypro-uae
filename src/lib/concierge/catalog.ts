/**
 * Legal Aid Concierge — platform catalog (pure, bilingual).
 *
 * A SLIM view of the platform's legal taxonomy, kept in one place so the NLU,
 * the reply builder and the cards all speak the same vocabulary:
 *
 * - PRACTICE_AREAS mirrors the LawyerProfile specialties consumed by
 *   /lawyers?spec=… (src/lib/mock-data.ts specialtyLabels) — family law,
 *   labor disputes, commercial contracts, tenancy rights, etc.
 * - CONTRACT_TEMPLATES mirrors the template slugs in
 *   src/lib/contracts/templates.ts (the drafting wizard targets at
 *   /contracts/[slug]/generate). tests/concierge.test.ts asserts the slugs
 *   cannot drift from the real template file.
 * - SERVICE_CATEGORIES maps the concierge's practice areas onto the seeded
 *   service catalog (data/services.ts → /api/services?practiceAreaSlug=…).
 *
 * Prices are NEVER hard-coded here: service cards fetch /api/services live so
 * the concierge can not quote a stale price.
 */

import type { Bilingual } from "./types";

/* ------------------------------------------------------------------ */
/* Routes                                                              */
/* ------------------------------------------------------------------ */

export const ROUTES = {
  learn: "/library",
  intake: "/intake",
  lawyers: "/lawyers",
  findLawyer: "/find-lawyer",
  contracts: "/contracts",
  services: "/services",
  expats: "/expats",
  pricing: "/pricing",
  ask: "/questions/ask",
  questions: "/questions",
  matters: "/matters",
  messages: "/app/messages",
  appointments: "/appointments",
  analyses: "/analyses",
  login: "/auth/login",
  legalDisclaimer: "/legal/disclaimer",
} as const;

/* ------------------------------------------------------------------ */
/* Practice areas (what /lawyers?spec= actually accepts)               */
/* ------------------------------------------------------------------ */

export type PracticeAreaId =
  | "labor"
  | "rental"
  | "family"
  | "criminal"
  | "commercial"
  | "traffic"
  | "consumer";

export interface PracticeAreaEntry {
  id: PracticeAreaId;
  /** Value accepted by /lawyers?spec=… */
  lawyerSpec: string;
  label: Bilingual;
  /** NLU synonyms (written naturally; normalized at match time). */
  keywords: { ar: string[]; en: string[] };
}

export const PRACTICE_AREAS: PracticeAreaEntry[] = [
  {
    id: "labor",
    lawyerSpec: "labor",
    label: { ar: "قانون العمل والنزاعات العمالية", en: "Labor law & disputes" },
    keywords: {
      ar: ["عمالي", "قانون العمل", "عمل", "موظف", "صاحب عمل", "فصل من العمل", "مستحقات", "راتب", "رواتب", "اجازة", "تعسفي"],
      en: ["labor", "labour", "employment", "employee", "employer", "work", "fired", "dismissal", "wages", "salary"],
    },
  },
  {
    id: "rental",
    lawyerSpec: "rental",
    label: { ar: "الإيجارات وحقوق المستأجر والمالك", en: "Tenancy & rental rights" },
    keywords: {
      ar: ["ايجار", "إيجار", "مستأجر", "مالك العقار", "اخلاء", "عقار", "بدل ايجار", "عقد ايجار"],
      en: ["rental", "rent", "tenant", "landlord", "lease", "eviction", "tenancy"],
    },
  },
  {
    id: "family",
    lawyerSpec: "family",
    label: { ar: "الأحوال الشخصية والأسرة", en: "Family & personal status" },
    keywords: {
      ar: ["احوال شخصيه", "الأحوال الشخصية", "اسره", "الأسرة", "طلاق", "حضانه", "نفقه", "زواج", "خلاف", "ميراث", "ارث"],
      en: ["family", "divorce", "custody", "alimony", "marriage", "inheritance", "estate"],
    },
  },
  {
    id: "criminal",
    lawyerSpec: "criminal",
    label: { ar: "القضايا الجنائية", en: "Criminal cases" },
    keywords: {
      ar: ["جنائي", "جريمه", "جرائم", "سرقه", "تهديد", "نصب", "شكوى جزائيه", "حبس"],
      en: ["criminal", "crime", "theft", "felony", "assault", "fraud"],
    },
  },
  {
    id: "commercial",
    lawyerSpec: "commercial",
    label: { ar: "العقود التجارية وقانون الشركات", en: "Commercial contracts & companies" },
    keywords: {
      ar: ["تجاري", "تجارية", "شركه", "الشركة", "مؤسسه", "مقاولات", "تأسيس شركة", "تاجر"],
      en: ["commercial", "company", "companies", "business", "corporate", "contractor"],
    },
  },
  {
    id: "traffic",
    lawyerSpec: "traffic",
    label: { ar: "المخالفات المرورية والحوادث", en: "Traffic violations & accidents" },
    keywords: {
      ar: ["مرور", "مرورية", "مخالفه", "مخالفة مرورية", "سياره", "حادث", "رخصه سواقه", "سحب الرخصة"],
      en: ["traffic", "speeding", "ticket", "car accident", "driving license"],
    },
  },
  {
    id: "consumer",
    lawyerSpec: "consumer",
    label: { ar: "حماية المستهلك", en: "Consumer protection" },
    keywords: {
      ar: ["مستهلك", "شراء", "متجر", "ضمان", "استرجاع", "غش تجاري", "بضاعه"],
      en: ["consumer", "purchase", "refund", "warranty", "shop"],
    },
  },
];

/* ------------------------------------------------------------------ */
/* Cities (what /lawyers?city= accepts — mirrors mock-data cityLabels) */
/* ------------------------------------------------------------------ */

export interface CityEntry {
  id: string;
  label: Bilingual;
  keywords: string[];
}

export const CITIES: CityEntry[] = [
  { id: "Dubai", label: { ar: "دبي", en: "Dubai" }, keywords: ["دبي", "dubai"] },
  { id: "Abu Dhabi", label: { ar: "أبوظبي", en: "Abu Dhabi" }, keywords: ["ابوظبي", "أبو ظبي", "abu dhabi"] },
  { id: "Sharjah", label: { ar: "الشارقة", en: "Sharjah" }, keywords: ["الشارقه", "sharjah"] },
  { id: "Ajman", label: { ar: "عجمان", en: "Ajman" }, keywords: ["عجمان", "ajman"] },
  { id: "Fujairah", label: { ar: "الفجيرة", en: "Fujairah" }, keywords: ["الفجيره", "fujairah"] },
  { id: "Ras Al Khaimah", label: { ar: "رأس الخيمة", en: "Ras Al Khaimah" }, keywords: ["راس الخيمه", "ras al khaimah", "rak"] },
  { id: "Umm Al Quwain", label: { ar: "أم القيوين", en: "Umm Al Quwain" }, keywords: ["ام القيوين", "umm al quwain"] },
  { id: "Al Ain", label: { ar: "العين", en: "Al Ain" }, keywords: ["العين", "al ain"] },
];

/* ------------------------------------------------------------------ */
/* Contract templates (drafting wizard targets)                        */
/* ------------------------------------------------------------------ */

export interface TemplateEntry {
  slug: string;
  label: Bilingual;
  /** Practice areas this template is relevant to. */
  areas: PracticeAreaId[];
  keywords: { ar: string[]; en: string[] };
}

export const CONTRACT_TEMPLATES: TemplateEntry[] = [
  {
    slug: "rental-agreement",
    label: { ar: "عقد إيجار", en: "Rental agreement" },
    areas: ["rental"],
    keywords: { ar: ["عقد ايجار", "صياغة عقد إيجار", "عقد ايجار جديد"], en: ["rental agreement", "lease agreement", "lease contract"] },
  },
  {
    slug: "employment-contract",
    label: { ar: "عقد عمل", en: "Employment contract" },
    areas: ["labor"],
    keywords: { ar: ["عقد عمل", "صياغة عقد عمل", "عقد موظف"], en: ["employment contract", "work contract"] },
  },
  {
    slug: "contracting-agreement",
    label: { ar: "عقد مقاولة", en: "Contracting agreement" },
    areas: ["commercial"],
    keywords: { ar: ["عقد مقاولة", "مقاول"], en: ["contracting agreement", "contractor agreement"] },
  },
  {
    slug: "service-agreement",
    label: { ar: "عقد تقديم خدمات", en: "Service agreement" },
    areas: ["commercial"],
    keywords: { ar: ["عقد خدمات", "عقد تقديم خدمات"], en: ["service agreement", "services agreement"] },
  },
  {
    slug: "loan-agreement",
    label: { ar: "اتفاقية قرض", en: "Loan agreement" },
    areas: ["commercial"],
    keywords: { ar: ["عقد قرض", "اتفاقية إقراض", "سلفة"], en: ["loan agreement", "lending agreement"] },
  },
  {
    slug: "non-disclosure-agreement",
    label: { ar: "اتفاقية عدم إفصاح", en: "Non-disclosure agreement" },
    areas: ["commercial"],
    keywords: { ar: ["عدم إفصاح", "سرية", "اتفاقية سرية"], en: ["nda", "non disclosure", "non-disclosure", "confidentiality"] },
  },
  {
    slug: "receipt",
    label: { ar: "إيصال استلام", en: "Receipt" },
    areas: ["commercial", "consumer"],
    keywords: { ar: ["إيصال استلام", "سند استلام"], en: ["receipt", "proof of receipt"] },
  },
  {
    slug: "late-payment-notice",
    label: { ar: "إشعار تأخر عن الدفع", en: "Late-payment notice" },
    areas: ["commercial", "consumer"],
    keywords: { ar: ["إشعار تأخر", "إنذار تأخر", "تأخر عن الدفع"], en: ["late payment notice", "payment reminder"] },
  },
  {
    slug: "contract-amendment",
    label: { ar: "ملحق تعديل عقد", en: "Contract amendment" },
    areas: ["commercial", "rental", "labor"],
    keywords: { ar: ["ملحق تعديل", "تعديل عقد", "إضافة بند"], en: ["contract amendment", "amend contract"] },
  },
  {
    slug: "contract-termination",
    label: { ar: "إشعار إنهاء عقد", en: "Contract termination notice" },
    areas: ["rental", "labor", "commercial"],
    keywords: { ar: ["إنهاء عقد", "إشعار إنهاء", "فسخ عقد"], en: ["termination notice", "terminate contract", "cancel contract"] },
  },
];

/* ------------------------------------------------------------------ */
/* Practice area → seeded service categories (data/services.ts)        */
/* ------------------------------------------------------------------ */

/**
 * The seeded service catalog is small (POA, contract review, lease drafting,
 * consultation) and keyed by its OWN taxonomy. This maps the concierge's
 * practice areas onto /api/services?practiceAreaSlug=… values; areas with no
 * seeded service get `null` and the engine answers honestly (no service yet)
 * instead of showing an empty list.
 */
export const AREA_TO_SERVICE_QUERY: Partial<Record<PracticeAreaId, string>> = {
  rental: "landlord-tenant",
  commercial: "contract",
};

/** Practice areas the drafting wizard has a template for. */
export function templatesForArea(area: PracticeAreaId): TemplateEntry[] {
  return CONTRACT_TEMPLATES.filter((t) => t.areas.includes(area));
}

/* ------------------------------------------------------------------ */
/* Human status labels (bilingual) for /api/concierge/track results     */
/* ------------------------------------------------------------------ */

export type StatusLabelMap = Record<string, Bilingual>;

export const MATTER_STATUS_LABELS: StatusLabelMap = {
  new_matter: { ar: "طلب جديد — بانتظار المراجعة", en: "New matter — awaiting review" },
  intake: { ar: "جارٍ جمع المعلومات الأولية", en: "Intake — collecting details" },
  awaiting_documents: { ar: "بانتظار مستندات منك", en: "Awaiting your documents" },
  lawyer_requested: { ar: "تم طلب محامٍ لطلبك", en: "A lawyer has been requested" },
  lawyer_assigned: { ar: "تم إسناد الطلب إلى محامٍ", en: "A lawyer has been assigned" },
  consultation_scheduled: { ar: "تم تحديد موعد الاستشارة", en: "Consultation scheduled" },
  active: { ar: "الطلب قيد المعالجة", en: "Actively in progress" },
  resolved: { ar: "تم إنجاز الطلب", en: "Resolved" },
  closed: { ar: "مُغلق", en: "Closed" },
};

export const APPOINTMENT_STATUS_LABELS: StatusLabelMap = {
  PENDING_PAYMENT: { ar: "بانتظار إتمام الدفع", en: "Awaiting payment" },
  PAID: { ar: "تم الدفع — بانتظار تأكيد المحامي", en: "Paid — awaiting lawyer confirmation" },
  CONFIRMED: { ar: "مؤكَّد", en: "Confirmed" },
  IN_PROGRESS: { ar: "الموعد قائم الآن", en: "In progress" },
  COMPLETED: { ar: "منتهٍ", en: "Completed" },
  CANCELLED: { ar: "ملغى", en: "Cancelled" },
  NO_SHOW: { ar: "لم يحضر الطرفان/عدم حضور", en: "No-show" },
};

export const CONSULTATION_STATUS_LABELS: StatusLabelMap = {
  REQUESTED: { ar: "طلب استشارة مسجَّل", en: "Consultation requested" },
  PAID: { ar: "مدفوع — بانتظار إسناد محامٍ", en: "Paid — awaiting assignment" },
  ASSIGNED: { ar: "أُسند إلى محامٍ مرخّص", en: "Assigned to a lawyer" },
  COMPLETED: { ar: "أُنجزت — راجع إجابة المحامي", en: "Completed — read the lawyer's answer" },
};

/** Status tone for the card UI (square status dot color, AA contrast). */
export function statusToneFor(status: string): "info" | "success" | "warning" | "danger" {
  switch (status) {
    case "resolved":
    case "COMPLETED":
    case "CONFIRMED":
      return "success";
    case "awaiting_documents":
    case "lawyer_requested":
    case "PENDING_PAYMENT":
    case "PAID":
    case "REQUESTED":
    case "intake":
    case "new_matter":
      return "warning";
    case "CANCELLED":
    case "NO_SHOW":
      return "danger";
    default:
      return "info";
  }
}
