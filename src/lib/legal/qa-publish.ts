/**
 * Idempotent publisher for the curated Arabic case-scenario Q&A
 * (`data/qa-content.ts`). Upserts public `LegalQuestion` rows, an editorial
 * `LegalAnswer` per question, and article-level `AnswerCitation` rows.
 *
 * Editorial answers are used because `LAWYER_ANSWERS_ENABLED = false` —
 * no lawyer profile is attached (`lawyerId: null`), so the answers remain
 * visible on `/questions/[slug]` under compliance flags.
 */
import type { PrismaClient } from "@prisma/client";
import { QA_SEED, type QaSeedItem } from "../../../data/qa-content";
import {
  QA_EDITORIAL_DISCLAIMER,
  buildCitationRows,
  buildEditorialAnswerBody,
  type EditorialCitationRow,
} from "./qa-editorial";

export interface PublishQaResult {
  questions: number;
  answers: number;
  citations: number;
  staleCitationsRemoved: number;
}

function validateItems(items: QaSeedItem[]): void {
  const slugs = new Set<string>();
  for (const item of items) {
    if (!item.slug || !/^qa-uae-[a-z0-9-]+$/.test(item.slug)) {
      throw new Error(`[qa-publish] invalid slug: ${item.slug}`);
    }
    if (slugs.has(item.slug)) {
      throw new Error(`[qa-publish] duplicate slug: ${item.slug}`);
    }
    slugs.add(item.slug);
    if (!item.retrievedSourceIds.length) {
      throw new Error(`[qa-publish] missing citations for ${item.slug}`);
    }
    // Fail fast before touching the DB if any source ID is invalid.
    buildCitationRows(item);
  }
}

/**
 * Publish all `QA_SEED` items. Safe to call repeatedly from `prisma/seed.ts`
 * or `npm run qa:publish` — deterministic IDs prevent duplicate rows and
 * stale citations are removed when the underlying source list changes.
 */
export async function publishQaContent(
  prisma: PrismaClient,
  adminUserId: string,
  items: QaSeedItem[] = QA_SEED,
): Promise<PublishQaResult> {
  validateItems(items);

  const [areas, jurisdictions] = await Promise.all([
    prisma.practiceArea.findMany({ select: { id: true, slug: true } }),
    prisma.jurisdiction.findMany({ select: { id: true, code: true } }),
  ]);
  const areaIds = new Map(areas.map((a) => [a.slug, a.id]));
  const jurisdictionIds = new Map(jurisdictions.map((j) => [j.code, j.id]));

  let answers = 0;
  let citations = 0;
  let staleCitationsRemoved = 0;

  for (const item of items) {
    const practiceAreaId = areaIds.get(item.practiceAreaSlug);
    const jurisdictionId = jurisdictionIds.get(item.jurisdictionCode);
    if (!practiceAreaId) {
      throw new Error(`[qa-publish] unknown practiceAreaSlug "${item.practiceAreaSlug}" in ${item.slug}`);
    }
    if (!jurisdictionId) {
      throw new Error(`[qa-publish] unknown jurisdictionCode "${item.jurisdictionCode}" in ${item.slug}`);
    }

    const citationRows = buildCitationRows(item);
    const question = await prisma.legalQuestion.upsert({
      where: { slug: item.slug },
      update: {
        title: item.title,
        originalQuestion: item.question,
        normalizedQuestion: item.question,
        language: "ar",
        visibility: "public_q",
        status: "answered",
        sourceType: "editorial",
        moderationStatus: "ok",
        practiceAreaId,
        jurisdictionId,
        country: "UAE",
        urgency: item.urgency ?? null,
        aiSummary: item.summary,
        aiDisclaimer: QA_EDITORIAL_DISCLAIMER,
        retrievedSourceIds: item.retrievedSourceIds,
        seoTitle: `${item.title} | أجوبة قانونية`,
        seoDescription: item.summary.slice(0, 155),
        answerCount: 1,
      },
      create: {
        slug: item.slug,
        title: item.title,
        originalQuestion: item.question,
        normalizedQuestion: item.question,
        language: "ar",
        visibility: "public_q",
        status: "answered",
        sourceType: "editorial",
        moderationStatus: "ok",
        publishedAt: new Date(),
        userId: adminUserId,
        practiceAreaId,
        jurisdictionId,
        country: "UAE",
        urgency: item.urgency ?? null,
        aiSummary: item.summary,
        aiDisclaimer: QA_EDITORIAL_DISCLAIMER,
        retrievedSourceIds: item.retrievedSourceIds,
        seoTitle: `${item.title} | أجوبة قانونية`,
        seoDescription: item.summary.slice(0, 155),
        answerCount: 1,
      },
    });

    const answer = await prisma.legalAnswer.upsert({
      where: { id: `qa-seed-answer-${item.slug}` },
      update: {
        body: buildEditorialAnswerBody(item),
        disclaimer: QA_EDITORIAL_DISCLAIMER,
        answerType: "editorial",
        lawyerId: null,
        reviewStatus: "approved",
        qualityLevel: "LEVEL_2",
        moderationStatus: "ok",
        isAccepted: true,
        language: "ar",
        jurisdictionId,
      },
      create: {
        id: `qa-seed-answer-${item.slug}`,
        questionId: question.id,
        body: buildEditorialAnswerBody(item),
        disclaimer: QA_EDITORIAL_DISCLAIMER,
        answerType: "editorial",
        lawyerId: null,
        userId: null,
        reviewStatus: "approved",
        qualityLevel: "LEVEL_2",
        moderationStatus: "ok",
        isAccepted: true,
        publishedAt: new Date(),
        versionNumber: 1,
        language: "ar",
        jurisdictionId,
      },
    });
    answers++;

    for (const cite of citationRows) {
      await upsertCitation(prisma, answer.id, jurisdictionId, cite);
      citations++;
    }

    const keptIds = citationRows.map((c) => c.id);
    const removed = await prisma.answerCitation.deleteMany({
      where: { answerId: answer.id, id: { notIn: keptIds } },
    });
    staleCitationsRemoved += removed.count;
  }

  return { questions: items.length, answers, citations, staleCitationsRemoved };
}

async function upsertCitation(
  prisma: PrismaClient,
  answerId: string,
  jurisdictionId: string,
  cite: EditorialCitationRow,
): Promise<void> {
  const data = {
    answerId,
    // AnswerCitation.sourceId references LegalSource (not LegalCorpus).
    // Provenance is recorded in validationNotes via `LegalCorpus:<id>`.
    sourceId: null,
    sectionId: null,
    excerpt: cite.excerpt,
    proposition: cite.proposition,
    jurisdictionId,
    sourceVersion: cite.lawNumber,
    isValidated: cite.isValidated,
    validationNotes: cite.validationNotes,
  };
  await prisma.answerCitation.upsert({
    where: { id: cite.id },
    update: data,
    create: { id: cite.id, ...data },
  });
}
