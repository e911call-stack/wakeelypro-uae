import { convertArabic } from "arabic-reshaper";
import type {
  AgreementFieldValues,
  AgreementSection,
} from "./types";

/**
 * Pure text rendering for legal agreements:
 *  - applyFields: {{partyA.x}} token substitution (blank → dotted line)
 *  - canonical hash of the frozen snapshot (fields + body)
 *  - Arabic PDF shaping: presentation forms + visual (RTL) word order
 */

const TOKEN_RE = /\{\{([a-zA-Z0-9_.]+)\}\}/g;
const BLANK = "……………………";

export function applyFields(text: string, fields: AgreementFieldValues): string {
  return text.replace(TOKEN_RE, (_m, key: string) => {
    const v = fields[key];
    return v && v.trim().length > 0 ? v : BLANK;
  });
}

export function applyFieldsToSections(
  sections: AgreementSection[],
  fields: AgreementFieldValues,
): AgreementSection[] {
  return sections.map((s) => ({
    headingAr: applyFields(s.headingAr, fields),
    paragraphsAr: s.paragraphsAr.map((p) => applyFields(p, fields)),
  }));
}

/* The frozen-snapshot SHA-256 helpers live in ./hash (server-only,
 * node:crypto). This module stays client-safe: pure text only. */

/* ── Arabic shaping for pdf-lib ────────────────────────────────────────────
 * pdf-lib draws LTR strings with raw codepoints. Arabic needs:
 *  1. presentation forms (letters take initial/medial/final shapes), and
 *  2. visual order (right-to-left word sequence), while Latin words
 *     (emails, WakeelyPro.com, numbers) keep their internal LTR order.
 * convertArabic produces presentation forms in logical order per word;
 * we then reverse word order + codepoints inside Arabic words.
 */

const ARABIC_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDCF\uFE70-\uFEFF]/;

function hasArabic(word: string): boolean {
  return ARABIC_RE.test(word);
}

/**
 * Arabic combining marks (tashkeel: vowel signs ً ٌ ٍ َ ُ ِ ّ ْ …).
 * Stripped for PDF ONLY: @pdf-lib/fontkit's GPOS engine crashes
 * ("reading 'xCoordinate'") when a tanwin/diacritic precedes a lam-alef
 * ligature in presentation-form text (minimal repro: «وفقاً لأحكام»).
 * The HTML contract keeps the canonical marked text; the PDF delivery
 * copy drops vowel marks, which preserves meaning in Arabic legal prose.
 */
const COMBINING_MARKS_RE = /[\u064B-\u0652\u0670\u06D6-\u06ED]/g;

/** Shape ONE logical line into visual order, ready to hand to drawText. */
export function shapeLineForPdf(line: string): string {
  const words = line.split(/\s+/).filter((w) => w.length > 0);
  const visualWords = words.map((word) => {
    const clean = word.replace(COMBINING_MARKS_RE, "");
    const shaped = convertArabic(clean);
    return hasArabic(word) ? [...shaped].reverse().join("") : shaped;
  });
  return visualWords.reverse().join(" ");
}
