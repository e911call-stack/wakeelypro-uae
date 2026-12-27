/**
 * Pure helpers for publishing the curated Arabic Q&A (`data/qa-content.ts`)
 * as editorial answers with verifiable article-level citations.
 *
 * No DB / `server-only` imports — safe to unit-test directly and to reuse
 * from `prisma/seed.ts` or `scripts/publish-qa-content.ts`.
 *
 * Sourcing policy: every `retrievedSourceIds` entry must point to a
 * `CORPUS` article. New entries summarise the official English texts on
 * uaelegislation.gov.ae; the official Arabic text prevails, so every
 * published citation carries the official `sourceUrl`.
 */
import { CORPUS, withCorpusDefaults, type CorpusArticle } from "../../../data/uae-corpus";
import { QA_SEED, type QaSeedItem } from "../../../data/qa-content";

export const QA_EDITORIAL_DISCLAIMER =
  "محتوى تحريري للتوعية القانونية العامة مستند إلى النصوص المنشورة على بوابة التشريعات الرسمية " +
  "وليس استشارة قانونية ولا يُغني عن محامٍ مرخّص. النص الرسمي المعتمد هو النص العربي المنشور " +
  "في الجريدة الرسمية؛ يُرجى التحقق من الرابط الرسمي لكل مادة قبل الاعتماد عليها.";

export interface EditorialCitationRow {
  /** Deterministic ID so the publisher is idempotent. */
  id: string;
  /** Source `LegalCorpus.id` the citation was grounded in. */
  corpusId: string;
  lawName: string;
  lawNameEn: string | null;
  lawNumber: string | null;
  articleNumber: string | null;
  title: string;
  /** Arabic summary of the official article text (stored in `AnswerCitation.excerpt`). */
  excerpt: string;
  /** Short citation label + legal proposition (stored in `AnswerCitation.proposition`). */
  proposition: string;
  /** Official UAE Legislation Portal URL. */
  officialUrl: string | null;
  /** Compact provenance string stored in `AnswerCitation.validationNotes`. */
  validationNotes: string;
  isValidated: boolean;
}

export function corpusArticlesById(): Map<string, CorpusArticle> {
  return new Map(CORPUS.map((a) => [a.id, a]));
}

/**
 * Compose the published editorial answer body: substantive analysis,
 * optional exceptions, and practical tip. Citations are rendered separately
 * from structured `AnswerCitation` rows on the public question page.
 */
export function buildEditorialAnswerBody(item: QaSeedItem): string {
  const parts: string[] = [item.answer.trim()];
  if (item.exceptions?.trim()) {
    parts.push(`الاستثناءات والقيود:\n${item.exceptions.trim()}`);
  }
  if (item.practicalTip?.trim()) {
    parts.push(`نصيحة عملية:\n${item.practicalTip.trim()}`);
  }
  return parts.join("\n\n");
}

/**
 * Build one validated citation per `retrievedSourceId`, with stable IDs.
 * Throws if an entry references an unknown corpus article — a bad source ID
 * must never silently publish an uncited answer.
 */
export function buildCitationRows(item: QaSeedItem, byId = corpusArticlesById()): EditorialCitationRow[] {
  const seen = new Set<string>();
  return item.retrievedSourceIds.map((corpusId) => {
    if (seen.has(corpusId)) {
      throw new Error(`[qa-editorial] duplicate source ${corpusId} in ${item.slug}`);
    }
    seen.add(corpusId);
    const raw = byId.get(corpusId);
    if (!raw) {
      throw new Error(`[qa-editorial] unknown corpus source ${corpusId} in ${item.slug}`);
    }
    const a = withCorpusDefaults(raw);
    const lawLabel = a.lawNumber
      ? `${a.lawName} (${a.lawNumber})`
      : a.lawName;
    const articleLabel = a.articleNumber ? ` — ${a.articleNumber}` : "";
    const proposition = `${lawLabel}${articleLabel}: ${a.title}`;
    const officialUrl = a.sourceUrl ?? (a.metadata?.url as string | undefined) ?? null;
    const validationNotes = [
      `LegalCorpus:${a.id}`,
      `verified:${a.metadata?.verified === true}`,
      officialUrl ? `officialUrl:${officialUrl}` : "",
    ]
      .filter(Boolean)
      .join(" | ");

    return {
      id: `qa-seed-cite-${item.slug}-${a.id}`,
      corpusId: a.id,
      lawName: a.lawName,
      lawNameEn: a.lawNameEn ?? null,
      lawNumber: a.lawNumber ?? null,
      articleNumber: a.articleNumber ?? null,
      title: a.title,
      excerpt: a.content,
      proposition,
      officialUrl,
      validationNotes,
      isValidated: a.metadata?.verified === true,
    };
  });
}

/** Build all citation rows for the curated Q&A set (used by guards/tests). */
export function buildAllCitationRows(): Array<{ slug: string; citations: EditorialCitationRow[] }> {
  return QA_SEED.map((item) => ({ slug: item.slug, citations: buildCitationRows(item) }));
}

/** Extract the official source URL from `validationNotes` for UI rendering. */
export function officialUrlFromValidationNotes(notes: string | null): string | null {
  if (!notes) return null;
  const match = notes.match(/https?:\/\/[^\s|]+/);
  return match ? match[0] : null;
}
