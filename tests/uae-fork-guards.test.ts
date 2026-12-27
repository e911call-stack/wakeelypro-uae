import { describe, it, expect } from "vitest";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { CORPUS, LAW_NUMBERS, withCorpusDefaults } from "../data/uae-corpus";
import { SERVICES } from "../data/services";
import { QA_SEED } from "../data/qa-content";
import { UAE_LAW_TOOL_NAMES } from "../src/lib/legal-corpus/types";
import { detectPii } from "../src/lib/legal/pii-client";
import { CONSULTATION_PRICE, PAYMENT_CURRENCY } from "../src/lib/payments/shared";
import { isCanonicalLawNumber } from "../src/lib/legal-corpus/law-number";
import {
  QA_EDITORIAL_DISCLAIMER,
  buildAllCitationRows,
  buildCitationRows,
  buildEditorialAnswerBody,
  corpusArticlesById,
  officialUrlFromValidationNotes,
} from "../src/lib/legal/qa-editorial";

/**
 * UAE fork guards: pin the invariants of the UAE-only rebuild so the
 * previous market's artefacts cannot creep back in.
 *  - legacy payment modules are gone (split strings keep this file
 *    itself clean under scripts/check-guards.sh)
 *  - corpus/services/Q&A are UAE-scoped (AE / AE-DU / AE-AZ only)
 *  - law tools carry UAE names only
 *  - PII detection covers UAE identifiers (+971, Emirates ID, AE IBAN)
 *  - consultation price is AED-denominated
 */
const root = join(__dirname, "..");
const legacyWord = "jorda" + "nian";
const legacyPay = "cli" + "q";

describe("UAE fork guards", () => {
  it("legacy payment modules and corpus files do not exist", () => {
    expect(existsSync(join(root, "src/lib", legacyPay + ".ts"))).toBe(false);
    expect(existsSync(join(root, "src/lib", legacyPay + "-shared.ts"))).toBe(false);
    expect(existsSync(join(root, "data", legacyWord + "-corpus.ts"))).toBe(false);
    expect(existsSync(join(root, "src/lib/legal-corpus", legacyWord + "-law.ts"))).toBe(false);
  });

  it("every corpus entry is UAE-scoped with a canonical law number where mapped", () => {
    expect(CORPUS.length).toBeGreaterThan(20);
    for (const raw of CORPUS) {
      const a = withCorpusDefaults(raw);
      expect(a.jurisdictionCode).toMatch(/^AE(-DU|-AZ)?$/);
      expect(a.lawName).not.toContain(legacyWord);
      if (a.lawNumber) expect(isCanonicalLawNumber(a.lawNumber)).toBe(true);
    }
    expect(LAW_NUMBERS["قانون تنظيم علاقات العمل الاتحادي"]).toBe("33/2021");
    expect(LAW_NUMBERS["قانون المعاملات المدنية الاتحادي"]).toBe("25/2025");
  });

  it("services and curated Q&A are UAE-scoped", () => {
    for (const s of SERVICES) {
      expect(s.jurisdictionCode ?? "AE").toMatch(/^AE(-DU|-AZ)?$/);
      expect(s.priceAed).toBeGreaterThan(0);
    }
    expect(QA_SEED.length).toBeGreaterThan(10);
    for (const q of QA_SEED) {
      expect(q.jurisdictionCode).toMatch(/^AE(-DU|-AZ)?$/);
    }
  });

  it("law tools use UAE names only", () => {
    for (const name of UAE_LAW_TOOL_NAMES) {
      expect(name).toContain("uae");
      expect(name).not.toContain(legacyWord);
    }
  });

  it("PII detection covers UAE phone, Emirates ID and AE IBAN", () => {
    expect(detectPii("Call +971501234567").hasPii).toBe(true);
    const emirates = detectPii("ID 784-2024-1234567-1");
    expect(emirates.hasPii).toBe(true);
    expect(emirates.sanitized).not.toContain("784-2024-1234567-1");
    expect(detectPii("IBAN AE070331234567890123456").hasPii).toBe(true);
    expect(detectPii("ordinary contract text with no identifiers").hasPii).toBe(false);
  });

  it("consultation price is AED-denominated", () => {
    expect(PAYMENT_CURRENCY).toBe("AED");
    expect(CONSULTATION_PRICE).toBeGreaterThan(0);
  });

  it("curated Q&A slugs are unique and every source ID resolves in CORPUS", () => {
    const slugs = QA_SEED.map((q) => q.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    const corpusIds = new Set(CORPUS.map((a) => a.id));
    for (const q of QA_SEED) {
      expect(q.slug).toMatch(/^qa-uae-[a-z0-9-]+$/);
      expect(q.retrievedSourceIds.length).toBeGreaterThan(0);
      for (const id of q.retrievedSourceIds) {
        expect(corpusIds.has(id)).toBe(true);
      }
    }
    expect(() => buildAllCitationRows()).not.toThrow();
  });

  it("curated Q&A practice areas are all seeded slugs", () => {
    // Mirrors the PASeed list in prisma/seed.ts (used to populate PracticeArea).
    const seededAreas = new Set([
      "civil", "criminal", "family", "employment", "real-estate", "landlord-tenant",
      "commercial", "corporate", "contract", "consumer", "banking", "insurance",
      "ip", "tech", "data-protection", "e-transactions", "immigration", "tax",
      "administrative", "traffic", "personal-injury", "inheritance",
      "estate-planning", "litigation", "enforcement", "foreign-judgments",
      "arbitration", "mediation",
    ]);
    for (const q of QA_SEED) {
      expect(seededAreas.has(q.practiceAreaSlug)).toBe(true);
    }
  });

  it("editorial citations carry stable IDs, article labels and official source URLs", () => {
    const byId = corpusArticlesById();
    for (const { slug, citations } of buildAllCitationRows()) {
      expect(citations.length).toBeGreaterThan(0);
      for (const cite of citations) {
        expect(cite.id).toBe(`qa-seed-cite-${slug}-${cite.corpusId}`);
        expect(cite.proposition).toContain(cite.lawName);
        expect(cite.excerpt.length).toBeGreaterThan(20);
        expect(cite.validationNotes).toContain(`LegalCorpus:${cite.corpusId}`);
        expect(QA_EDITORIAL_DISCLAIMER).toContain("النص الرسمي");
        if (cite.isValidated) {
          expect(cite.officialUrl).toMatch(/^https:\/\/uaelegislation\.gov\.ae\/en\/legislations\/\d+$/);
          expect(cite.validationNotes).toContain(cite.officialUrl!);
          expect(officialUrlFromValidationNotes(cite.validationNotes)).toBe(cite.officialUrl);
        }
      }
    }

    const sample = QA_SEED.find((q) => q.slug === "qa-uae-mediation-settlement-enforcement")!;
    const rows = buildCitationRows(sample, byId);
    expect(rows.map((r) => r.corpusId)).toEqual(sample.retrievedSourceIds);
    expect(rows[0].articleNumber).toBe("المادة 23");
    expect(rows[0].lawNumber).toBe("40/2023");
    expect(buildEditorialAnswerBody(sample)).toContain("الاستثناءات والقيود:");
    expect(buildEditorialAnswerBody(sample)).toContain("نصيحة عملية:");
  });
});
