/**
 * Compliance switches (UAE advocacy-profession rules; see src/lib/directory.ts).
 *
 * LAWYER_REVIEW_ADDON_ENABLED
 *   The paid "lawyer reviews your AI analysis" add-on contradicts the product
 *   facts (no lawyer answers, reviews or approves answers; platform is not an
 *   intermediary). It is OFF until the owner decides how to treat it. The code
 *   path is kept (not deleted) so the decision is reversible.
 */
export const LAWYER_REVIEW_ADDON_ENABLED = false;

/**
 * LAWYER_ANSWERS_ENABLED
 *   Public Q&A pages must not show lawyer-authored answers (product fact: no
 *   lawyer answers, reviews or approves answers; answers are AI-generated).
 *   While OFF: lawyer answers are hidden on public pages and the lawyer
 *   answer form is not rendered. Stored answers are NOT deleted.
 */
export const LAWYER_ANSWERS_ENABLED = false;

/**
 * PARTNER_ATTORNEYS_ENABLED
 *   Public partner-attorney profiles (/partners/[slug]).
 *   UAE launch state: OFF — no firm has been on boarded or licence-verified
 *   yet, and the roster in src/lib/partner-attorneys.ts is empty, so every
 *   slug correctly returns 404. The /partners index page itself is NOT
 *   gated by this flag: it is the onboarding page for UAE-licensed
 *   attorneys. Flip ON only after a verified profile (licence checked,
 *   written consent, real photo) is added to the roster.
 */
export const PARTNER_ATTORNEYS_ENABLED = false;
