// Guards for the curated scenario Q&A series (data/qa-case-scenarios.ts).
// These scenarios are published verbatim on /questions by
// scripts/seed-qa-scenarios.ts, so the invariants matter beyond this repo:
//   - exactly 50 items, unique slugs (also unique vs the older QA_SEED),
//   - UAE-only jurisdictions and valid practice-area slugs,
//   - every scenario grounded in real corpus article ids,
//   - Arabic, PII-free content,
//   - cited article numbers must exist in the referenced corpus entries
//     (anti-hallucination: no invented "المادة N"),
//   - the governing law is named in the answer,
//   - entries grounded in unverified local/personal-status sources must
//     point the reader to the official text.
import { describe, it, expect } from "vitest";
import { QA_CASE_SCENARIOS, type QaScenarioItem } from "../data/qa-case-scenarios";
import { QA_SEED } from "../data/qa-content";
import { CORPUS } from "../data/uae-corpus";
import { detectPii } from "../src/lib/legal/pii-client";
import { buildCitationRows } from "../src/lib/legal/qa-editorial";

// Practice-area slugs seeded by prisma/seed.ts (seedLegalIntelligenceLayer).
const PRACTICE_AREA_SLUGS = new Set([
  "civil",
  "criminal",
  "family",
  "employment",
  "real-estate",
  "landlord-tenant",
  "commercial",
  "corporate",
  "contract",
  "consumer",
  "banking",
  "insurance",
  "ip",
  "tech",
  "data-protection",
  "e-transactions",
  "immigration",
  "tax",
  "administrative",
  "traffic",
  "personal-injury",
  "inheritance",
  "estate-planning",
  "litigation",
  "enforcement",
  "foreign-judgments",
  "arbitration",
  "mediation",
]);

const corpusById = new Map(CORPUS.map((a) => [a.id, a]));
const ARABIC_RE = /[\u0600-\u06FF]/;
const ARTICLE_RE = /المادة\s+[\d/\-]+/g;
// Words that indicate the answer points to the official text / competent
// authority — required for unverified (local, personal-status, PDPL) sources.
const OFFICIAL_CAVEAT_RE =
  /النص الرسمي|رسمي|رسمية|مختص|تختص|تحقق|تحقّق|بوابة التشريعات/;

function fullText(item: QaScenarioItem): string {
  return [
    item.summary,
    item.answer,
    item.exceptions ?? "",
    item.practicalTip ?? "",
  ].join(" ");
}

describe("qa-case-scenarios data guards", () => {
  it("publishes exactly 50 scenarios with unique slugs", () => {
    expect(QA_CASE_SCENARIOS.length).toBe(50);
    const slugs = QA_CASE_SCENARIOS.map((i) => i.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("slugs do not collide with the older QA_SEED series", () => {
    const existing = new Set(QA_SEED.map((q) => q.slug));
    for (const item of QA_CASE_SCENARIOS) {
      expect(existing.has(item.slug)).toBe(false);
    }
  });

  it("every scenario is UAE-scoped with a valid practice area and urgency", () => {
    for (const item of QA_CASE_SCENARIOS) {
      expect(item.jurisdictionCode).toMatch(/^AE(-DU|-AZ)?$/);
      expect(PRACTICE_AREA_SLUGS.has(item.practiceAreaSlug)).toBe(true);
      if (item.urgency != null) {
        expect(["low", "medium", "high"]).toContain(item.urgency);
      }
    }
  });

  it("every scenario is grounded in real corpus article ids", () => {
    for (const item of QA_CASE_SCENARIOS) {
      expect(item.retrievedSourceIds.length).toBeGreaterThan(0);
      for (const id of item.retrievedSourceIds) {
        expect(corpusById.has(id)).toBe(true);
      }
    }
  });

  it("scenario content is Arabic and PII-free", () => {
    for (const item of QA_CASE_SCENARIOS) {
      expect(ARABIC_RE.test(item.title)).toBe(true);
      expect(ARABIC_RE.test(item.question)).toBe(true);
      expect(item.normalizedQuestion.length).toBeGreaterThan(0);
      for (const field of [
        item.title,
        item.question,
        item.normalizedQuestion,
        item.summary,
        item.answer,
        item.practicalTip ?? "",
      ]) {
        const { hasPii, detections } = detectPii(field);
        expect(hasPii, `${item.slug}: ${JSON.stringify(detections)}`).toBe(false);
      }
    }
  });

  it("never cites an article number that is absent from the referenced corpus entries", () => {
    for (const item of QA_CASE_SCENARIOS) {
      const cited = fullText(item).match(ARTICLE_RE) ?? [];
      const groundedText = item.retrievedSourceIds
        .map((id) => corpusById.get(id))
        .filter((a) => a != null)
        .map((a) => `${a!.articleNumber ?? ""} ${a!.title} ${a!.content}`)
        .join(" ");
      for (const citation of cited) {
        expect(
          groundedText.includes(citation.trim()),
          `${item.slug} cites "${citation}" which is not in its grounded sources`,
        ).toBe(true);
      }
    }
  });

  it("names the governing law referenced in its grounding sources", () => {
    for (const item of QA_CASE_SCENARIOS) {
      const text = fullText(item);
      const namesNamed = item.retrievedSourceIds.some((id) =>
        text.includes(corpusById.get(id)!.lawName),
      );
      expect(namesNamed, `${item.slug}: none of its grounded law names appear`).toBe(true);
    }
  });

  it("points unverified local/personal-status/PDPL sources to the official text", () => {
    for (const item of QA_CASE_SCENARIOS) {
      const hasUnverified = item.retrievedSourceIds.some((id) =>
        Boolean(corpusById.get(id)!.metadata?.verified === false),
      );
      if (hasUnverified) {
        expect(
          OFFICIAL_CAVEAT_RE.test(fullText(item)),
          `${item.slug}: unverified sources without an official-text caveat`,
        ).toBe(true);
      }
    }
  });

  it("builds valid article-level citation rows through the shared engine", () => {
    for (const item of QA_CASE_SCENARIOS) {
      const rows = buildCitationRows(item);
      expect(rows.length).toBe(item.retrievedSourceIds.length);
      for (const row of rows) {
        // One citation per grounded corpus article, with the official
        // legislation-portal provenance recorded.
        expect(item.retrievedSourceIds).toContain(row.corpusId);
        expect(row.excerpt.length).toBeGreaterThan(0);
        expect(row.proposition).toContain(row.lawName);
        expect(row.validationNotes).toContain(`LegalCorpus:${row.corpusId}`);
      }
    }
  });
});
