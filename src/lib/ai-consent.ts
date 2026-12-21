/**
 * Explicit consent for third-party AI processing of uploaded documents.
 *
 * Facts stated in the consent text MUST match the privacy policy
 * (src/app/legal/privacy/page.tsx) and the actual implementation:
 *  - provider: Google Gemini (third-party AI provider)
 *  - purpose: generating an AI analysis of the document for general legal education
 *  - PII such as phone numbers / national IDs is removed automatically before sending
 *  - retention: kept while the account is active; deleted with the account/data
 * If any of these change, bump AI_CONSENT_VERSION.
 */
export const AI_CONSENT_VERSION = "v1-2026-12-17";
export const AI_CONSENT_PROVIDER = "google_gemini";

export const AI_CONSENT_TEXT = {
  ar: "أوافق صراحةً على أن تتم معالجة الوثيقة التي أرفعها بواسطة مزوّد ذكاء اصطناعي خارجي (Google Gemini) بغرض توليد تحليل مولّد بالذكاء الاصطناعي للتوعية القانونية العامة. تُزال معلومات التعريف الشخصية مثل أرقام الهواتف والهويات الوطنية تلقائياً قبل الإرسال. تُحفظ الوثيقة ما دام حسابي نشطاً وتُحذف عند حذف حسابي وبياناتي. يمكنني حذف حسابي وبياناتي في أي وقت.",
  en: "I explicitly consent to the document I upload being processed by a third-party AI provider (Google Gemini) for the purpose of generating an AI-generated analysis for general legal education. Personal identifiers such as phone numbers and national IDs are removed automatically before sending. The document is kept while my account is active and is deleted when I delete my account and data. I can delete my account and data at any time.",
} as const;
