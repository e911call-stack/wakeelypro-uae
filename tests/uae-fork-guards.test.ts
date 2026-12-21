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
});
