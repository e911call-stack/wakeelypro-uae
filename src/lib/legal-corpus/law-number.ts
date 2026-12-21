/**
 * Official law-number ("number/year", e.g. "33/2021") extraction and
 * normalisation for the UAE law library.
 *
 * Pure helpers (no DB / server-only imports) so they can be unit-tested in
 * isolation and reused by the search layer in
 * `src/lib/legal-corpus/uae-law.ts`.
 *
 * Recognised forms (Arabic-Indic digits are normalised first):
 *   - "33/2021", "25/2025", "8 / 1996"
 *   - "law 33 of 2021", "Law No. 8 of 1996", "law رقم 8 لسنة 1996"
 *   - "قانون رقم 33 لسنة 2021", "قانون 8 لسنة 1996", "قانون رقم (8) لسنة (1996)"
 *
 * Deliberately NOT recognised: a bare year ("1996"), a bare article number
 * ("المادة 32" / "Article 32") — those are not law numbers.
 */

/** Convert Arabic-Indic digits (٠-٩, ۰-۹) to Western digits. */
export function normalizeArabicDigits(input: string): string {
  return input
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

const YEAR = String.raw`\(?\s*(\d{4})\s*\)?`;
const NUMBER = String.raw`\(?\s*(\d{1,3})\s*\)?`;

/** "33/2021" style — the canonical written form itself. */
const SLASH_RE = new RegExp(`\\b${NUMBER}\\s*[/⁄]\\s*${YEAR}`);

/**
 * "law 33 of 2021" / "Law No. 8 of 1996" / "قانون رقم 33 لسنة 2021".
 * No \b around the Arabic keyword (JS \w is ASCII-only, so \b would not
 * match next to Arabic letters); up to 40 non-digit chars may sit between
 * the keyword and the number ("قانون العمل الإماراتي رقم 8 لسنة 1996").
 */
const WORDY_RE = new RegExp(
  `(?:law|قانون)(?:\\s+(?:no\\.?|رقم))?[^\\d]{0,40}?${NUMBER}\\s*(?:of|لسنة|سنة)\\s*${YEAR}`,
  "i",
);

function canonical(num: string, year: string): string {
  const n = parseInt(num, 10);
  return `${n}/${year}`;
}

/**
 * Extract the canonical official law number ("33/2021") from free text, or
 * null when the text carries no recognisable law number.
 */
export function extractLawNumber(text: string | null | undefined): string | null {
  if (!text) return null;
  const normalized = normalizeArabicDigits(text);

  const wordy = normalized.match(WORDY_RE);
  if (wordy) return canonical(wordy[1], wordy[2]);

  const slash = normalized.match(SLASH_RE);
  if (slash) return canonical(slash[1], slash[2]);

  return null;
}

/**
 * True when `value` is already in canonical "number/year" form
 * (used to validate stored law numbers).
 */
export function isCanonicalLawNumber(value: string): boolean {
  return /^\d{1,3}\/\d{4}$/.test(value) && extractLawNumber(value) === value;
}
