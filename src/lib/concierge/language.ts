/**
 * Legal Aid Concierge — language detection.
 *
 * Arabic-first platform: the concierge detects the language of EVERY user
 * message and replies in that language (MSA Arabic or English), so a user
 * can switch languages mid-conversation and the assistant follows. The site
 * locale (NEXT_LOCALE) only provides the fallback.
 */

import type { ConciergeLocale } from "./types";

const ARABIC_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g;
const LATIN_RE = /[A-Za-z]/g;

function countMatches(text: string, re: RegExp): number {
  const m = text.match(re);
  return m ? m.length : 0;
}

/**
 * Detects the dominant language of a message by script:
 * - Arabic script vs Latin letters.
 * - Reference tokens (mixed letters+digits, e.g. a pasted cuid or PAY ref)
 *   are EXCLUDED from the Latin count — an Arabic sentence containing a
 *   reference number is still Arabic.
 * - Mixed text resolves to the majority script; ties go to Arabic.
 * - No language signal at all (bare reference, numbers) falls back to the
 *   provided locale.
 */
export function detectLanguage(text: string, fallback: ConciergeLocale = "ar"): ConciergeLocale {
  const arabic = countMatches(text, ARABIC_RE);
  if (arabic > 0) {
    // Count Latin only inside purely alphabetic tokens (words), so reference
    // numbers never skew the language toward English.
    let latin = 0;
    for (const token of text.split(/[^\p{L}\p{N}]+/u)) {
      if (!token) continue;
      if (/[\u0600-\u06FF]/.test(token)) continue; // Arabic token
      if (/\d/.test(token)) continue; // reference-ish token (letters+digits)
      latin += countMatches(token, LATIN_RE);
    }
    return latin > arabic ? "en" : "ar";
  }

  // No Arabic at all — only treat it as English when real Latin words exist.
  for (const token of text.split(/[^\p{L}\p{N}]+/u)) {
    if (!token) continue;
    if (/\d/.test(token)) continue; // reference-ish token — no language signal
    const letters = countMatches(token, LATIN_RE);
    if (letters >= 2) return "en";
  }
  return fallback;
}
