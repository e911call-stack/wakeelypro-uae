/**
 * Pure splitter: turns the full text of an official UAE law into articles.
 *
 * No network, no database, no embeddings. The output is only a candidate list;
 * it goes through the admin import preview (dry run) before anything is saved,
 * and a reviewer checks the preview against the official text.
 *
 * Recognised article headings (at the start of a line):
 *   English:  "Article 1", "Article (1)", "Article 9 bis", "Article 9/3", "Article 12-1"
 *   Arabic:   "المادة 1", "المادة (1)", "المادة 9 مكرر", "المادة ١٢" (Arabic-Indic digits)
 *
 * Anything before the first heading is kept as a preamble warning, not an article.
 * Gaps and duplicate numbers are reported as warnings, never silently fixed.
 */

export interface SplitArticle {
  /** Canonical article number, e.g. "1", "9 bis", "9/3", "12-1". */
  articleNumber: string;
  /** Heading title if the text gives one on the same line (after a dash); else null. */
  title: string | null;
  /** Article body, without the heading line. Whitespace-normalised. */
  content: string;
}

export interface SplitResult {
  articles: SplitArticle[];
  warnings: string[];
}

const ARABIC_INDIC = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN_INDIC = "۰۱۲۳۴۵۶۷۸۹";

/** Invisible bidi/format characters that break heading matches if left in place. */
const INVISIBLE_MARKS = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;

/** Converts Arabic-Indic and Persian digits to ASCII. */
export function normaliseDigits(s: string): string {
  let out = "";
  for (const ch of s) {
    const a = ARABIC_INDIC.indexOf(ch);
    const p = PERSIAN_INDIC.indexOf(ch);
    out += a >= 0 ? String(a) : p >= 0 ? String(p) : ch;
  }
  return out;
}

// Number part: digits, optionally followed by a suffix such as "bis", "مكرر",
// or a sub-number after "/" or "-". Captured as the article number.
const NUM = String.raw`(\d+(?:\s*(?:\/|-)\s*\d+)?(?:\s+(?:bis|ter|quater))?)`;
const AR_NUM = String.raw`(\d+(?:\s*(?:\/|-)\s*\d+)?(?:\s*مكرر(?:اً|ا)?)?)`;

const EN_HEADING = new RegExp(String.raw`^\s*article\s*\(?\s*${NUM}\s*\)?\s*(?:[-–—:.]\s*(.*))?$`, "i");
const AR_HEADING = new RegExp(String.raw`^\s*المادة\s*\(?\s*${AR_NUM}\s*\)?\s*(?:[-–—:.]\s*(.*))?$`);

/**
 * Arabic ordinal article words used in decree preambles ("المادة الأولى").
 * Keys are written without hamza/madda (see normaliseArabic) so that
 * "الأولى" and "الاولى" both match.
 */
const AR_ORDINALS: Array<[string, number]> = [
  ["الحادية عشرة", 11], ["الثانية عشرة", 12], ["الثالثة عشرة", 13], ["الرابعة عشرة", 14],
  ["الخامسة عشرة", 15], ["السادسة عشرة", 16], ["السابعة عشرة", 17], ["الثامنة عشرة", 18],
  ["التاسعة عشرة", 19], ["العشرون", 20],
  ["الاولى", 1], ["الثانية", 2], ["الثالثة", 3], ["الرابعة", 4], ["الخامسة", 5],
  ["السادسة", 6], ["السابعة", 7], ["الثامنة", 8], ["التاسعة", 9], ["العاشرة", 10],
];
const AR_ORDINAL_HEADING = new RegExp(
  String.raw`^\s*المادة\s+(${AR_ORDINALS.map(([w]) => w).join("|")})\s*(?:[-–—:.]\s*(.*))?$`,
);

/** Removes hamza/madda from alef and tatweel so ordinal words match regardless of OCR spelling. */
export function normaliseArabic(s: string): string {
  return s.replace(/[أإآ]/g, "ا").replace(/ـ/g, "");
}

/** Canonical form: collapse spaces, "مكرر" → "bis", strip the parentheses. */
function canonicalNumber(raw: string): string {
  return raw
    .replace(/\s*مكرر(?:اً|ا)?/, " bis")
    .replace(/\s*(\/|-)\s*/, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function matchHeading(line: string): { number: string; title: string | null } | null {
  const normalised = normaliseDigits(line);
  const en = normalised.match(EN_HEADING);
  if (en) {
    return { number: canonicalNumber(en[1]), title: en[2]?.trim() || null };
  }
  const ar = normalised.match(AR_HEADING);
  if (ar) {
    return { number: canonicalNumber(ar[1]), title: ar[2]?.trim() || null };
  }
  const ord = normaliseArabic(normalised).match(AR_ORDINAL_HEADING);
  if (ord) {
    const word = ord[1];
    const entry = AR_ORDINALS.find(([w]) => w === word);
    if (entry) {
      return { number: String(entry[1]), title: ord[2]?.trim() || null };
    }
  }
  return null;
}

/** Splits law text into articles. */
export function splitLawText(text: string): SplitResult {
  const warnings: string[] = [];
  const lines = text.replace(/\r\n?/g, "\n").split("\n");

  type Open = { number: string; title: string | null; body: string[] };
  const found: Open[] = [];
  let current: Open | null = null;
  let preambleLines = 0;

  for (const rawLine of lines) {
    // Remove invisible directional marks that PDFs and OCR add around Arabic text.
    const line = rawLine.replace(INVISIBLE_MARKS, "").trim();
    if (line === "") {
      if (current) current.body.push("");
      continue;
    }
    const heading = matchHeading(line);
    if (heading) {
      current = { number: heading.number, title: heading.title, body: [] };
      found.push(current);
      continue;
    }
    if (current) {
      current.body.push(line);
    } else {
      preambleLines++;
    }
  }

  if (preambleLines > 0) {
    warnings.push(`${preambleLines} line(s) before the first article heading were ignored (title, preamble or contents page).`);
  }
  if (found.length === 0) {
    warnings.push("No article headings were recognised. Check that the text is the law body, not a scan or an empty page.");
  }

  const seen = new Map<string, number>();
  const articles: SplitArticle[] = [];
  for (const f of found) {
    const count = (seen.get(f.number) ?? 0) + 1;
    seen.set(f.number, count);
    const content = f.body
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    if (content.length === 0) {
      warnings.push(`Article ${f.number} has no body text.`);
    }
    articles.push({ articleNumber: f.number, title: f.title, content });
  }

  for (const [num, count] of seen) {
    if (count > 1) {
      warnings.push(`Article ${num} appears ${count} times. Check whether the source repeats it or the split is wrong.`);
    }
  }

  // Gap check on plain integer numbers only (suffixed articles are not part of the sequence).
  const plain = [...new Set(articles.map((a) => a.articleNumber))]
    .filter((n) => /^\d+$/.test(n))
    .map(Number)
    .sort((a, b) => a - b);
  const gaps: number[] = [];
  for (let i = 1; i < plain.length; i++) {
    for (let n = plain[i - 1] + 1; n < plain[i]; n++) gaps.push(n);
  }
  if (gaps.length > 0) {
    const shown = gaps.slice(0, 20).join(", ");
    warnings.push(
      `Numbers missing from the sequence: ${shown}${gaps.length > 20 ? ` (+${gaps.length - 20} more)` : ""}. Some articles may have been repealed, or the split missed headings.`,
    );
  }

  return { articles, warnings };
}
