// ---------------------------------------------------------------------------
// Partner attorneys — UAE launch state.
//
// No law firm or named attorney is on boarded yet for the UAE deployment,
// so the roster is intentionally EMPTY. The /partners page explains how
// UAE-licensed attorneys join as platform partners (verification against
// the competent licensing authority in their emirate is required before
// any profile is published — no invented names, photos, or credentials).
//
// To publish a partner later: append a fully verified PartnerAttorney
// entry below (real name, licence evidence checked by operations, real
// photo with written consent) and flip PARTNER_ATTORNEYS_ENABLED on.
// ---------------------------------------------------------------------------

export interface Bilingual {
  ar: string;
  en: string;
}

export interface PartnerAttorney {
  slug: string;
  photo: string;
  gender: "male" | "female";
  name: Bilingual;
  title: Bilingual;
  firm: Bilingual;
  summary: Bilingual;
  focus: Bilingual[];
  education: { year: string; degree: Bilingual; institution: Bilingual }[];
  experience: { period: string; role: Bilingual; org: Bilingual }[];
  training: { year: string; course: Bilingual; provider: Bilingual }[];
  languages: Bilingual[];
}

export const PARTNER_FIRM = {
  name: { ar: "شركاء قانونيون في الإمارات", en: "UAE legal partners" },
};

/** Intro copy for the /partners onboarding page. */
export const PARTNER_INTRO = {
  eyebrow: { ar: "شركاء المنصة في الإمارات", en: "Platform partners in the UAE" },
  heading: { ar: "المحامون والمستشارون القانونيون", en: "Our attorneys and legal advisers" },
  body: {
    ar: "تستقبل المنصة طلبات انضمام المحامين والمستشارين القانونيين المرخصين في دولة الإمارات. يُتحقق من الترخيص أمام الجهة المختصة في إمارة ممارسة المحامي قبل نشر أي ملف مهني، ويتعاقد العميل مع المحامي مباشرةً وفق عقد مستقل بينهما.",
    en: "The platform accepts applications from attorneys and legal advisers licensed in the United Arab Emirates. Licences are verified with the competent authority in the attorney's emirate of practice before any professional profile is published, and clients engage attorneys directly under a separate contract.",
  },
};

/**
 * Published partner attorneys. Intentionally empty at UAE launch —
 * profiles are only added after licence verification and written consent.
 */
export const PARTNER_ATTORNEYS: PartnerAttorney[] = [];

export function getPartnerAttorney(slug: string): PartnerAttorney | undefined {
  return PARTNER_ATTORNEYS.find((p) => p.slug === slug);
}
