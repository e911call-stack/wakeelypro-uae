// tests/law-number-search.test.ts
// Law-number search for the UAE law library: official numbers such as
// "33/2021" must match Labour Law articles whether the query is written as
// "law 33 of 2021", "مرسوم بقانون 33 لسنة 2021" or plain "33/2021".
// Prisma and the embedding matcher are mocked — no database is touched.
import { describe, it, expect, vi, beforeEach } from "vitest";

const prismaMock = vi.hoisted(() => ({
  legalCorpus: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    count: vi.fn(),
    groupBy: vi.fn(),
  },
}));
vi.mock("@/lib/db", () => ({ prisma: prismaMock }));

vi.mock("@/lib/ai-gemini", () => ({
  matchLegalCorpus: vi.fn(async () => []),
}));

import {
  extractLawNumber,
  isCanonicalLawNumber,
  normalizeArabicDigits,
} from "@/lib/legal-corpus/law-number";
import {
  searchLegislation,
  getProvision,
  validateCitation,
} from "@/lib/legal-corpus/uae-law";
import { CORPUS, LAW_NUMBERS, withCorpusDefaults } from "../data/uae-corpus";

const LABOUR_AR = "قانون تنظيم علاقات العمل الاتحادي";

function fullRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "labor-art29",
    lawName: LABOUR_AR,
    lawNameEn: "Federal Labour Law (33/2021)",
    lawNumber: "33/2021",
    lawType: "labor",
    articleNumber: "المادة 29",
    title: "Synthetic test title",
    content: "Synthetic test content for law-number search tests only.",
    status: "in_force",
    effectiveFrom: new Date("2022-02-02T00:00:00.000Z"),
    effectiveTo: null,
    amendedBy: null,
    supersededBy: null,
    sourceUrl: null,
    lastCheckedAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.legalCorpus.findMany.mockResolvedValue([]);
  prismaMock.legalCorpus.findFirst.mockResolvedValue(null);
  prismaMock.legalCorpus.findUnique.mockResolvedValue(null);
});

// ---------------------------------------------------------------------------
// extractLawNumber (pure)
// ---------------------------------------------------------------------------

describe("extractLawNumber", () => {
  it("extracts canonical number/year from every common written form", () => {
    expect(extractLawNumber("33/2021")).toBe("33/2021");
    expect(extractLawNumber("Law 33/2021")).toBe("33/2021");
    expect(extractLawNumber("law 33 of 2021")).toBe("33/2021");
    expect(extractLawNumber("Law No. 33 of 2021")).toBe("33/2021");
    expect(extractLawNumber("قانون رقم 33 لسنة 2021")).toBe("33/2021");
    expect(extractLawNumber("قانون 33 لسنة 2021")).toBe("33/2021");
    expect(extractLawNumber("قانون رقم (33) لسنة (2021)")).toBe("33/2021");
    expect(extractLawNumber("قانون تنظيم علاقات العمل الاتحادي رقم 33 لسنة 2021")).toBe("33/2021");
    expect(extractLawNumber("under Civil Code 25/2025 article 685")).toBe("25/2025");
    expect(extractLawNumber("قانون رقم 42 لسنة 2022")).toBe("42/2022");
  });

  it("normalises Arabic-Indic digits and leading zeros", () => {
    expect(normalizeArabicDigits("٣٣/٢٠٢١")).toBe("33/2021");
    expect(extractLawNumber("قانون رقم ٣٣ لسنة ٢٠٢١")).toBe("33/2021");
    expect(extractLawNumber("033/2021")).toBe("33/2021");
    expect(isCanonicalLawNumber("33/2021")).toBe(true);
    expect(isCanonicalLawNumber("033/2021")).toBe(false);
  });

  it("returns null when no law number is present", () => {
    expect(extractLawNumber("قانون تنظيم علاقات العمل الاتحادي")).toBeNull();
    expect(extractLawNumber("المادة 29")).toBeNull(); // article number, not law number
    expect(extractLawNumber("Article 29")).toBeNull();
    expect(extractLawNumber("something in 2021")).toBeNull(); // bare year
    expect(extractLawNumber("maternity leave")).toBeNull();
    expect(extractLawNumber("")).toBeNull();
    expect(extractLawNumber(null)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Corpus data: lawNumber materialisation over stable IDs
// ---------------------------------------------------------------------------

describe("CORPUS lawNumber data", () => {
  it("maps verified in-force UAE laws to their official number/year (UAE Legislation Portal, 2026-12-21)", () => {
    expect(LAW_NUMBERS).toEqual({
      "قانون تنظيم علاقات العمل الاتحادي": "33/2021",
      "قانون المعاملات المدنية الاتحادي": "25/2025",
      "قانون الشركات التجارية الاتحادي": "32/2021",
      "قانون الإثبات في المعاملات المدنية والتجارية الاتحادي": "35/2022",
      "قانون الإجراءات المدنية الاتحادي": "42/2022",
      "قانون حماية المستهلك الاتحادي": "15/2020",
      "قانون تنظيم السير والمرور الاتحادي": "14/2024",
      "قانون الأحوال الشخصية الاتحادي": "41/2024",
      "قانون الأحوال الشخصية المدنية الاتحادي": "41/2022",
      "قانون حماية البيانات الشخصية الاتحادي": "45/2021",
      "قانون إيجار العقارات في إمارة دبي": "26/2007",
      "قانون الزواج المدني في أبوظبي": "14/2021",
      "قانون الوساطة والتوفيق في المنازعات المدنية والتجارية الاتحادي": "40/2023",
      "قانون المعاملات الإلكترونية وخدمات الثقة الاتحادي": "46/2021",
      "قانون العلامات التجارية الاتحادي": "36/2021",
      "قانون حقوق المؤلف والحقوق المجاورة الاتحادي": "38/2021",
      "قانون المسؤولية الطبية الاتحادي": "4/2016",
      "قانون مكافحة الشائعات والجرائم الإلكترونية الاتحادي": "34/2021",
      "قانون الإفلاس الاتحادي": "19/2019",
      "قانون التحكيم الاتحادي": "6/2018",
      "قانون إنشاء وتنظيم جمعيات ملاك العقارات الاتحادي": "14/2021",
      "قانون تنظيم الوكالات التجارية الاتحادي": "3/2022",
      "قانون مكافحة الغش التجاري الاتحادي": "42/2023",
      "قانون تنظيم الاستخدام المدني للطائرات بدون طيار والأنشطة المرتبطة بها الاتحادي": "26/2022",
      "قانون الحماية من العنف الأسري الاتحادي": "13/2024",
      "قانون العمالة المنزلية الاتحادي": "9/2022",
      "قانون دخول وإقامة الأجانب الاتحادي": "29/2021",
      "قانون الضريبة على الشركات والأعمال الاتحادي": "47/2022",
      "قانون المعاملات التجارية الاتحادي": "50/2022",
      "قانون تنظيم مهنة الكاتب بالعدل الاتحادي": "20/2022",
      "قانون تنظيم مهنة الترجمة الاتحادي": "22/2022",
    });
    // Registration-system descriptions are not numbered laws:
    expect(LAW_NUMBERS["تسجيل عقود الإيجار في دبي (إيجاري)"]).toBeUndefined();
    expect(LAW_NUMBERS["توثيق عقود الإيجار في أبوظبي"]).toBeUndefined();
  });

  it("materialises lawNumber only for mapped laws (registration systems stay null)", () => {
    for (const raw of CORPUS) {
      const a = withCorpusDefaults(raw);
      const expected = LAW_NUMBERS[raw.lawName];
      if (expected === undefined) {
        expect(a.lawNumber).toBeUndefined();
      } else {
        expect(a.lawNumber).toBe(expected);
        expect(isCanonicalLawNumber(a.lawNumber ?? "")).toBe(true);
      }
    }
  });

  it("keeps stable, unique article IDs", () => {
    const ids = CORPUS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(withCorpusDefaults(CORPUS[0]).id).toBe(CORPUS[0].id);
  });
});

// ---------------------------------------------------------------------------
// searchLegislation: law-number clause in the text search
// ---------------------------------------------------------------------------

describe("searchLegislation law-number matching", () => {
  it("adds a lawNumber clause for 'law 33 of 2021' queries", async () => {
    prismaMock.legalCorpus.findMany.mockResolvedValue([fullRow()]);
    const res = await searchLegislation("law 33 of 2021");
    expect(res.ok).toBe(true);

    const where = prismaMock.legalCorpus.findMany.mock.calls[0][0].where;
    expect(where.AND[0].OR).toContainEqual({ lawNumber: "33/2021" });
    expect(where.AND[0].OR).toContainEqual({ lawNameEn: { contains: "33/2021", mode: "insensitive" } });
    if (res.ok) {
      expect(res.value[0]?.lawNumber).toBe("33/2021");
      expect(res.value[0]?.lawName).toBe(LABOUR_AR);
    }
  });

  it("adds the clause for Arabic and bare-slash forms too", async () => {
    for (const q of ["قانون رقم 33 لسنة 2021", "33/2021"]) {
      vi.clearAllMocks();
      prismaMock.legalCorpus.findMany.mockResolvedValue([]);
      const res = await searchLegislation(q);
      expect(res.ok).toBe(true);
      const where = prismaMock.legalCorpus.findMany.mock.calls[0][0].where;
      expect(where.AND[0].OR).toContainEqual({ lawNumber: "33/2021" });
    }
  });

  it("adds no lawNumber clause for ordinary topic queries", async () => {
    prismaMock.legalCorpus.findMany.mockResolvedValue([]);
    const res = await searchLegislation("maternity leave");
    expect(res.ok).toBe(true);
    const where = prismaMock.legalCorpus.findMany.mock.calls[0][0].where;
    expect(where.AND[0].OR.some((c: Record<string, unknown>) => "lawNumber" in c)).toBe(false);
  });

  it("applies lawType and jurisdiction as AND filters, not OR-expansion", async () => {
    // Regression: lawType used to sit inside the OR (expanding results) and
    // jurisdiction was accepted but never applied to either search path.
    prismaMock.legalCorpus.findMany.mockResolvedValue([]);
    const res = await searchLegislation("annual leave", { lawType: "labor", jurisdictionCode: "AE-DU" });
    expect(res.ok).toBe(true);
    const where = prismaMock.legalCorpus.findMany.mock.calls[0][0].where;
    expect(where.AND).toContainEqual({ lawType: "labor" });
    expect(where.AND).toContainEqual({ jurisdictionCode: "AE-DU" });
    expect(where.AND[0].OR.some((c: Record<string, unknown>) => "lawType" in c || "jurisdictionCode" in c)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// getProvision: resolve law number in the lawName argument
// ---------------------------------------------------------------------------

describe("getProvision law-number resolution", () => {
  function mockResolutionByNumber() {
    prismaMock.legalCorpus.findFirst.mockImplementation(async ({ where }: any) => {
      if (where.lawNumber === "33/2021") return { lawName: LABOUR_AR };
      if (
        where.lawName?.equals === LABOUR_AR &&
        where.articleNumber?.equals === "المادة 29"
      ) {
        return fullRow();
      }
      return null;
    });
  }

  it("resolves English law-number forms to the stored law", async () => {
    mockResolutionByNumber();
    const res = await getProvision("law 33 of 2021", "29");
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value?.lawName).toBe(LABOUR_AR);
      expect(res.value?.lawNumber).toBe("33/2021");
      expect(res.value?.articleNumber).toBe("المادة 29");
    }
  });

  it("resolves the Arabic law-number form", async () => {
    mockResolutionByNumber();
    const res = await getProvision("قانون رقم 33 لسنة 2021", "29");
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.value?.lawName).toBe(LABOUR_AR);
  });

  it("falls back to lawNameEn when the lawNumber column has no match (pre-migration rows)", async () => {
    prismaMock.legalCorpus.findFirst.mockImplementation(async ({ where }: any) => {
      if (where.lawNumber) return null;
      if (where.lawNameEn?.contains === "33/2021") return { lawName: LABOUR_AR };
      if (
        where.lawName?.equals === LABOUR_AR &&
        where.articleNumber?.equals === "المادة 29"
      ) {
        return fullRow({ lawNumber: null });
      }
      return null;
    });
    const res = await getProvision("33/2021", "29");
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.value?.lawName).toBe(LABOUR_AR);
  });

  it("keeps plain Arabic law-name lookups working without a resolution query first", async () => {
    mockResolutionByNumber();
    const res = await getProvision(LABOUR_AR, "29");
    expect(res.ok).toBe(true);
    const firstWhere = prismaMock.legalCorpus.findFirst.mock.calls[0][0].where;
    expect(firstWhere.lawNumber).toBeUndefined();
    expect(firstWhere.lawName?.equals).toBe(LABOUR_AR);
  });

  it("returns ok(null) for an unknown law number instead of matching another law", async () => {
    prismaMock.legalCorpus.findFirst.mockResolvedValue(null);
    const res = await getProvision("law 99 of 2021", "29");
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.value).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// validateCitation: Arabic law-number citations resolve to the right law
// ---------------------------------------------------------------------------

describe("validateCitation law-number resolution", () => {
  it("validates 'المادة 29 من قانون رقم 33 لسنة 2021' against Labour Law art. 29", async () => {
    prismaMock.legalCorpus.findMany.mockResolvedValue([{ lawName: LABOUR_AR }]); // resolveLawName distinct list
    prismaMock.legalCorpus.findFirst.mockImplementation(async ({ where }: any) => {
      if (where.lawNumber === "33/2021") return { lawName: LABOUR_AR };
      if (
        where.lawName?.equals === LABOUR_AR &&
        where.articleNumber?.equals === "المادة 29"
      ) {
        return fullRow();
      }
      return null;
    });

    const res = await validateCitation("المادة 29 من قانون رقم 33 لسنة 2021");
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.exists).toBe(true);
      expect(res.value.lawName).toBe(LABOUR_AR);
      // fullRow() has an effectiveFrom and no unverified flag → confirmed current.
      expect(res.value.isCurrent).toBe(true);
    }
  });

  it("matches the parenthesised bulk-export article form 'Article (29)'", async () => {
    // Regression: bulk CSV rows store "Article (29)"; exact-match candidates
    // used to be only bare/المادة N/Article N, forcing the contains fallback.
    prismaMock.legalCorpus.findFirst.mockImplementation(async ({ where }: any) => {
      if (
        where.lawName?.equals === LABOUR_AR &&
        where.articleNumber?.equals === "Article (29)"
      ) {
        return fullRow({ articleNumber: "Article (29)" });
      }
      return null;
    });
    const res = await getProvision(LABOUR_AR, "29");
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.value?.articleNumber).toBe("Article (29)");
  });

  it("reports an in_force row with no effective date / verified:false as found-but-unconfirmed", async () => {
    // Regression: bulk rows defaulted to in_force with no dates and were
    // reported as confirmed current ("Citation valid … is in force").
    prismaMock.legalCorpus.findMany.mockResolvedValue([{ lawName: LABOUR_AR }]);
    prismaMock.legalCorpus.findFirst.mockImplementation(async ({ where }: any) => {
      if (where.lawNumber === "33/2021") return { lawName: LABOUR_AR };
      if (
        where.lawName?.equals === LABOUR_AR &&
        where.articleNumber?.equals === "المادة 29"
      ) {
        return fullRow({ effectiveFrom: null, metadata: { verified: false } });
      }
      return null;
    });
    const res = await validateCitation("المادة 29 من قانون رقم 33 لسنة 2021");
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.exists).toBe(true);
      expect(res.value.isCurrent).toBe(false);
      expect(res.value.warnings.join(" ")).toMatch(/verified: false/);
      expect(res.value.warnings.join(" ")).toMatch(/No effective date is recorded/);
      expect(res.value.messageEn).toMatch(/unconfirmed/);
      expect(res.value.matchedProvision?.verified).toBe(false);
    }
  });
});
