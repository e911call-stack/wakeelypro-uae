// ---------------------------------------------------------------------------
// Legal Library search engine (pure logic, no data imports).
//
// - Arabic normalization: أ/إ/آ/ٱ → ا, ى → ي, ة → ه, ؤ → و, ئ → ي, removes
//   tashkeel (diacritics) and tatweel, converts Arabic-Indic digits.
// - Prefix matching, so results appear while the user is still typing.
// - Typo tolerance scaled to word length (short words must be exact).
// - Synonym groups for common ways people describe legal problems.
// - Every query word must match (AND); titles rank above body text.
// ---------------------------------------------------------------------------

import type { TopicKey } from "@/lib/topics";

export type SearchDoc = {
  id: string;
  topic: TopicKey;
  href: string;
  title: { ar: string; en: string };
  /** Excerpt, tags and key phrases. Plain text, any language. */
  text: string;
};

export type SearchHit = { doc: SearchDoc; score: number };

/**
 * Synonym groups. Each line lists words people use for the same thing.
 * Add a line here to teach the search a new equivalence; no other change needed.
 */
export const LIBRARY_SYNONYM_GROUPS: string[][] = [
  ["إيجار", "كراء", "أجرة", "ايجار", "اجار", "rent", "lease"],
  ["إخلاء", "طرد", "تخلية", "eviction", "evict"],
  ["مستأجر", "مستاجر", "tenant"],
  ["مالك", "مؤجر", "landlord", "owner"],
  ["راتب", "معاش", "أجر", "رواتب", "salary", "wage"],
  ["فصل تعسفي", "طرد تعسفي", "إنهاء الخدمة", "فصل من العمل", "dismissal", "fired"],
  ["مستحقات", "نهاية الخدمة", "تعويض نهاية الخدمة", "end of service"],
  ["شيك راجع", "شيك مرتجع", "شيك بدون رصيد", "bounced check", "bounced cheque"],
  ["شهادة زور", "شهادة كاذبة", "false testimony", "perjury"],
  ["شكوى", "شكاية", "بلاغ", "complaint"],
  ["تبليغ", "إعلان", "اعلان", "notice", "service of process"],
  ["دين", "ديون", "مديونية", "مطالبة", "debt", "claim"],
  ["حادث سير", "حادث مروري", "مخالفة سير", "traffic accident", "traffic"],
  ["طلاق", "فرقة", "خلع", "divorce"],
  ["حضانة", "وصاية", "custody"],
  ["إرث", "ميراث", "تركة", "inheritance", "estate"],
  ["استرداد", "استرجاع", "إرجاع", "refund"],
  ["عقد", "اتفاقية", "contract", "agreement"],
  ["كفالة", "ضمان", "guarantee", "surety"],
];

/** Normalizes Arabic and Latin text for comparison. */
export function normalize(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "") // tashkeel + tatweel
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/** Drops the Arabic article "ال" so "التعسفي" and "تعسفي" compare equal. */
export function withoutArticle(word: string): string {
  return word.startsWith("ال") && word.length > 4 ? word.slice(2) : word;
}

/** Every form of a word that should be compared: as written, and without "ال". */
function wordForms(word: string): string[] {
  const stripped = withoutArticle(word);
  return stripped === word ? [word] : [word, stripped];
}

export function tokenize(input: string): string[] {
  const n = normalize(input);
  return n ? n.split(" ") : [];
}

/** Levenshtein distance with an early exit once it exceeds `max`. */
export function editDistance(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      rowMin = Math.min(rowMin, cur[j]);
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** How many typos a word may contain, by length. Short words must be exact. */
export function allowedTypos(word: string): number {
  if (word.length <= 3) return 0;
  if (word.length <= 6) return 1;
  return 2;
}

/**
 * Score of one query word against one document word, 0 when they don't match.
 * - exact word: 1
 * - the document word starts with the query word (typing in progress): 0.9
 * - close spelling (within the typo allowance): 0.6
 */
export function wordScore(queryWord: string, docWord: string): number {
  if (docWord === queryWord) return 1;
  if (docWord.startsWith(queryWord)) return 0.9;
  const typos = allowedTypos(queryWord);
  if (typos === 0) return 0;
  const sameLength = docWord.slice(0, queryWord.length);
  const d = Math.min(
    editDistance(queryWord, docWord, typos),
    editDistance(queryWord, sameLength, typos),
  );
  return d <= typos ? 0.6 : 0;
}

/** Synonym alternatives for one normalized query word (the word itself included). */
function alternativesFor(queryWord: string): string[] {
  const alts = new Set<string>(wordForms(queryWord));
  for (const group of LIBRARY_SYNONYM_GROUPS) {
    const normalized = group.map(normalize);
    const hit = normalized.some(
      (term) => term.split(" ").some((w) => wordForms(w).includes(queryWord)) || term === queryWord,
    );
    if (hit) normalized.forEach((term) => alts.add(term));
  }
  return [...alts];
}

type IndexedDoc = SearchDoc & { normText: string; titleText: string; words: string[]; titleWords: string[] };

function indexDoc(doc: SearchDoc): IndexedDoc {
  const titleText = normalize(`${doc.title.ar} ${doc.title.en}`);
  const normText = normalize(`${titleText} ${doc.text}`);
  return {
    ...doc,
    titleText,
    normText,
    titleWords: titleText ? titleText.split(" ").flatMap(wordForms) : [],
    words: normText ? normText.split(" ").flatMap(wordForms) : [],
  };
}

/** Best score for one query word (or its synonyms) against one document. */
function scoreQueryWord(queryWord: string, doc: IndexedDoc): number {
  let best = 0;
  for (const alt of alternativesFor(queryWord)) {
    if (alt.includes(" ")) {
      // Multi-word synonym: match as a phrase.
      if (doc.normText.includes(alt)) best = Math.max(best, 0.8);
      continue;
    }
    for (const w of doc.words) {
      const s = wordScore(alt, w);
      if (s > best) best = s;
      if (best === 1) return 1;
    }
  }
  return best;
}

/**
 * Searches documents. Every query word must match something in the document;
 * matches in the title count extra. Returns best matches first.
 */
export function searchLibrary(docs: SearchDoc[], query: string, limit = 50): SearchHit[] {
  const words = tokenize(query);
  if (words.length === 0) return [];
  const indexed = docs.map(indexDoc);
  const hits: SearchHit[] = [];
  for (const doc of indexed) {
    let total = 0;
    let allMatched = true;
    for (const w of words) {
      const s = scoreQueryWord(w, doc);
      if (s === 0) {
        allMatched = false;
        break;
      }
      // A word that also appears in the title is a stronger match.
      const inTitle = doc.titleWords.some((tw) => wordScore(w, tw) > 0);
      total += s * (inTitle ? 1.5 : 1);
    }
    if (allMatched) {
      const { normText: _n, titleText: _t, words: _w, titleWords: _tw, ...plain } = doc;
      hits.push({ doc: plain, score: total });
    }
  }
  hits.sort((a, b) => b.score - a.score || a.doc.title.ar.localeCompare(b.doc.title.ar, "ar"));
  return hits.slice(0, limit);
}

/** Plain-text match used by the in-tab filters: same normalization and typo rules. */
export function matchesText(text: string, query: string): boolean {
  const words = tokenize(query);
  if (words.length === 0) return true;
  const docWords = tokenize(text).flatMap(wordForms);
  const normText = normalize(text);
  return words.every((w) => {
    for (const alt of alternativesFor(w)) {
      if (alt.includes(" ")) {
        if (normText.includes(alt)) return true;
        continue;
      }
      if (docWords.some((dw) => wordScore(alt, dw) > 0)) return true;
    }
    return false;
  });
}
