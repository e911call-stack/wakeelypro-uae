import { describe, it, expect } from "vitest";
import { ROLE_PERMISSIONS, PERMISSIONS } from "@/lib/admin/permissions";
import { getTemplateDef, AGREEMENT_TEMPLATES } from "@/lib/legal-agreements/templates";
import { applyFields, shapeLineForPdf } from "@/lib/legal-agreements/render";
import { computeContentHash } from "@/lib/legal-agreements/hash";
import { isMissingTableError } from "@/lib/legal-agreements/db-errors";
import {
  sectionsSchema,
  signSchema,
  createDispatchSchema,
} from "@/lib/legal-agreements/validation";
import { formatDubaiAr } from "@/lib/legal-agreements/dates";

/**
 * Legal Agreements (Super Admin contracts control) — regression suite.
 *
 * Covers the rules that must never regress:
 *  - templates are SUPER_ADMIN-produced (contracts:manage not in ADMIN defaults)
 *  - the strategic template carries all 22 articles + annex
 *  - every {{token}} in the body maps to a defined fillable field
 *  - content hash freezes the snapshot (any edit changes it)
 *  - Arabic PDF shaping yields visual order with intact Latin tokens
 *  - signature payload validation (consent + PNG data URL)
 *  - timestamps render in Asia/Dubai
 */

describe("Legal Agreements — permissions", () => {
  it("SUPER_ADMIN gets contracts:manage (can produce/send agreements)", () => {
    expect(PERMISSIONS.CONTRACTS_MANAGE).toBe("contracts:manage");
    expect(ROLE_PERMISSIONS["SUPER_ADMIN"]).toContain("contracts:manage");
    expect(ROLE_PERMISSIONS["SUPER_ADMIN"]).toContain("contracts:read");
  });

  it("plain ADMIN can view the ledger but NOT produce/edit/send (Super Admin only)", () => {
    const admin = ROLE_PERMISSIONS["ADMIN"];
    expect(admin).toContain("contracts:read");
    expect(admin).not.toContain("contracts:manage");
  });

  it("every other staff role lacks contracts:manage by default", () => {
    for (const role of ["MODERATOR", "LEGAL_CONTENT_MANAGER", "LAWYER_MANAGER", "SUPPORT", "FINANCE", "ANALYST"]) {
      expect(ROLE_PERMISSIONS[role] ?? []).not.toContain("contracts:manage");
    }
  });
});

describe("Legal Agreements — strategic cooperation template", () => {
  const def = getTemplateDef("strategic-cooperation-operations");

  it("exists in the registry with title + parties", () => {
    expect(def).not.toBeNull();
    expect(def!.titleAr).toContain("اتفاقية تعاون استراتيجي");
    expect(def!.parties.map((p) => p.key)).toEqual(["A", "B"]);
  });

  it("contains all 22 articles in order", () => {
    const headings = def!.sections.map((s) => s.headingAr);
    for (let i = 1; i <= 22; i++) {
      expect(headings.some((h) => h.includes(`المادة (${i})`)), `article ${i}`).toBe(true);
    }
    const articleIdx = headings
      .map((h, i) => (/المادة \(\d+\)/.test(h) ? i : -1))
      .filter((i) => i >= 0);
    expect(articleIdx.length).toBe(22);
    for (let k = 1; k < articleIdx.length; k++) {
      expect(articleIdx[k]).toBeGreaterThan(articleIdx[k - 1]);
    }
  });

  it("includes the optional annex (content-review mechanism)", () => {
    expect(def!.sections.some((s) => s.headingAr.includes("ملحق (1)"))).toBe(true);
    expect(def!.sections.some((s) => s.headingAr.includes("التمهيد"))).toBe(true);
  });

  it("every {{token}} in the body resolves to a defined fillable field", () => {
    const fieldKeys = new Set(def!.fields.map((f) => f.key));
    const tokens = new Set<string>();
    for (const section of def!.sections) {
      for (const text of [section.headingAr, ...section.paragraphsAr]) {
        for (const m of text.matchAll(/\{\{([a-zA-Z0-9_.]+)\}\}/g)) tokens.add(m[1]);
      }
    }
    expect(tokens.size).toBeGreaterThan(0);
    for (const token of tokens) {
      expect(fieldKeys.has(token), `undefined field token {{${token}}}`).toBe(true);
    }
  });

  it("party B defaults model the platform owner (Hamad Hamad)", () => {
    const name = def!.fields.find((f) => f.key === "partyB.name");
    expect(name?.defaultValue).toContain("حمد");
    const signerB = def!.fields.find((f) => f.key === "partyB.signerName");
    expect(signerB?.defaultValue).toContain("حمد");
  });

  it("both signer emails are required fillable fields", () => {
    for (const key of ["partyA.signerEmail", "partyB.signerEmail"]) {
      const f = def!.fields.find((x) => x.key === key);
      expect(f?.required).toBe(true);
      expect(f?.type).toBe("email");
    }
  });

  it("annex template exists and reuses the same party fields", () => {
    const annex = getTemplateDef("agreement-annex");
    expect(annex).not.toBeNull();
    expect(annex!.sections.some((s) => s.headingAr.includes("التعديلات"))).toBe(true);
    expect(annex!.fields.map((f) => f.key)).toEqual(def!.fields.map((f) => f.key));
    expect(AGREEMENT_TEMPLATES.length).toBeGreaterThanOrEqual(2);
  });
});

describe("Legal Agreements — field rendering + frozen hash", () => {
  const sample = {
    "partyA.companyName": "شركة العدالة للمحاماة",
    "partyB.name": "السيد حمد حمد (Hamad Hamad)",
  };

  it("applyFields substitutes values and blanks missing ones with a dotted line", () => {
    const out = applyFields(
      "شركة {{partyA.companyName}} و{{partyB.name}} ورقمها {{partyA.registrationNo}}",
      sample,
    );
    expect(out).toContain("شركة العدالة للمحاماة");
    expect(out).toContain("حمد حمد");
    expect(out).toContain("…………");
  });

  it("content hash is deterministic and changes when any field/body changes (freeze integrity)", () => {
    const base = {
      templateSlug: "strategic-cooperation-operations",
      templateVersion: 1,
      fields: sample,
      body: [{ headingAr: "المادة (1)", paragraphsAr: ["نص"] }],
    };
    const h1 = computeContentHash(base);
    const h2 = computeContentHash(JSON.parse(JSON.stringify(base)));
    expect(h1).toBe(h2);
    expect(h1).toMatch(/^[0-9a-f]{64}$/);

    const changedField = computeContentHash({ ...base, fields: { ...sample, "partyA.companyName": "شركة أخرى" } });
    expect(changedField).not.toBe(h1);

    const changedBody = computeContentHash({
      ...base,
      body: [{ headingAr: "المادة (1)", paragraphsAr: ["نص معدّل"] }],
    });
    expect(changedBody).not.toBe(h1);
  });
});

describe("Legal Agreements — Arabic PDF shaping", () => {
  it("reverses Arabic word order (RTL visual) while keeping Latin tokens intact", () => {
    // Logical: اتفاقية تعاون عبر WakeelyPro.com اليوم
    // Visual (RTL): اليوم WakeelyPro.com عبر تعاون اتفاقية
    const shaped = shapeLineForPdf("اتفاقية تعاون عبر WakeelyPro.com اليوم");
    const words = shaped.split(" ");
    expect(words).toHaveLength(5);
    expect(words[1]).toBe("WakeelyPro.com"); // Latin token intact, internal order preserved
    expect(words[4]).not.toBe("اتفاقية"); // presentation forms, and now last visually
    expect(words[0]).not.toBe("اتفاقية"); // first logical word moved to the end
  });

  it("shapes Arabic letters into presentation forms (connected letters)", () => {
    const shaped = shapeLineForPdf("باتفاقية");
    // Presentation-form codepoints live in FB50–FDEF / FE70–FEFF ranges.
    expect([...shaped].some((c) => {
      const cp = c.codePointAt(0) ?? 0;
      return (cp >= 0xfb50 && cp <= 0xfdef) || (cp >= 0xfe70 && cp <= 0xfeff);
    })).toBe(true);
  });

  it("keeps pure-Latin lines untouched", () => {
    expect(shapeLineForPdf("node@example.com")).toBe("node@example.com");
  });

  it("strips combining marks that crash fontkit GPOS (وفقاً لأحكام repro)", () => {
    const shaped = shapeLineForPdf("وفقاً لأحكام هذه الاتفاقية");
    expect(shaped).not.toMatch(/[\u064B-\u0652\u0670]/);
    expect(shaped.length).toBeGreaterThan(10);
  });
});

describe("Legal Agreements — dates (Asia/Dubai stamps)", () => {
  it("formats day name + date + time in Dubai time", () => {
    // Dubai is UTC+4 year-round: 09:30Z = 13:30 Dubai (01:30 PM).
    // ar-AE uses Gregorian month names (ديسمبر = December) — normalise
    // Arabic-Indic digits before asserting the clock time.
    const out = formatDubaiAr(new Date("2026-12-19T09:30:00Z"));
    const ascii = out.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
    expect(ascii).toContain("2026");
    expect(out).toContain("ديسمبر");
    expect(out).toContain("السبت"); // 2026-12-19 is a Saturday
    expect(ascii).toContain("01:30");
  });
});

describe("Legal Agreements — validation schemas", () => {
  it("sections schema accepts the strategic template body", () => {
    const def = getTemplateDef("strategic-cooperation-operations")!;
    expect(sectionsSchema.safeParse(def.sections).success).toBe(true);
  });

  it("sections schema rejects empty paragraphs and unbounded bodies", () => {
    expect(sectionsSchema.safeParse([{ headingAr: "x", paragraphsAr: [""] }]).success).toBe(false);
    expect(sectionsSchema.safeParse([]).success).toBe(false);
  });

  it("sign schema requires explicit consent + PNG data URL", () => {
    const ok = { typedName: "حمد حمد", signatureDataUrl: "data:image/png;base64,iVBORw0KGgo=", consent: true };
    expect(signSchema.safeParse(ok).success).toBe(true);
    expect(signSchema.safeParse({ ...ok, consent: false }).success).toBe(false);
    expect(signSchema.safeParse({ ...ok, signatureDataUrl: "data:image/jpeg;base64,xxx" }).success).toBe(false);
    expect(signSchema.safeParse({ ...ok, typedName: "x" }).success).toBe(false);
  });

  it("create schema bounds expiryDays", () => {
    expect(createDispatchSchema.safeParse({ templateSlug: "s", fields: {}, expiryDays: 14 }).success).toBe(true);
    expect(createDispatchSchema.safeParse({ templateSlug: "s", fields: {}, expiryDays: 900 }).success).toBe(false);
  });
});

describe("Legal Agreements — missing-migration detection (preview DBs)", () => {
  it("detects Prisma P2021/P2022 and missing-relation messages", () => {
    expect(isMissingTableError(Object.assign(new Error("boom"), { code: "P2021" }))).toBe(true);
    expect(isMissingTableError(Object.assign(new Error("boom"), { code: "P2022" }))).toBe(true);
    expect(
      isMissingTableError(new Error("The table `public.LegalAgreementDispatch` does not exist in the current database.")),
    ).toBe(true);
    expect(
      isMissingTableError(new Error('relation "LegalAgreementTemplate" does not exist')),
    ).toBe(true);
  });

  it("does not swallow unrelated errors (redirects, validation, auth)", () => {
    expect(isMissingTableError(Object.assign(new Error("nope"), { code: "P2002" }))).toBe(false);
    expect(isMissingTableError(new Error("NEXT_REDIRECT"))).toBe(false);
    expect(isMissingTableError(new Error("NEXT_NOT_FOUND"))).toBe(false);
    expect(isMissingTableError(null)).toBe(false);
    expect(isMissingTableError("string error")).toBe(false);
    expect(isMissingTableError(undefined)).toBe(false);
  });
});

describe("Legal Agreements — signing tokens", () => {
  it("generate → hash → verify round-trips; wrong/null tokens never verify", async () => {
    const { generateSigningToken, verifySigningToken } = await import(
      "@/lib/legal-agreements/tokens"
    );
    const { raw, hash } = generateSigningToken();
    expect(raw.length).toBeGreaterThanOrEqual(40); // 32 bytes, base64url
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain(raw);
    expect(verifySigningToken(raw, hash)).toBe(true);
    expect(verifySigningToken(`${raw}x`, hash)).toBe(false);
    expect(verifySigningToken(raw, null)).toBe(false);
    expect(verifySigningToken("", hash)).toBe(false);
    const other = generateSigningToken();
    expect(other.raw).not.toBe(raw);
    expect(verifySigningToken(other.raw, hash)).toBe(false);
  });
});

describe("Legal Agreements — PDF generation smoke", () => {
  it("builds a valid Arabic PDF with signature block + evidence hash", async () => {
    const { buildContractPdf } = await import("@/lib/legal-agreements/pdf");
    const bytes = await buildContractPdf({
      titleAr: "اتفاقية اختبار",
      refNo: "WAQ-20261219-001",
      fields: { "partyA.companyName": "شركة الاختبار" },
      sections: [
        {
          headingAr: "المادة (1): التمهيد",
          paragraphsAr: [
            "اتفق الطرفان على التعاون المشترك في مجال المعرفة القانونية عبر منصة WakeelyPro.com وفقاً لأحكام هذه الاتفاقية.",
          ],
        },
      ],
      signers: [
        {
          partyLabelAr: "الفريق الأول",
          partyName: "شركة الاختبار",
          signerName: "أحمد أحمد",
          signerEmail: "a@example.com",
          signedAt: null,
        },
      ],
      contentHash: "a".repeat(64),
      sentAt: new Date(),
      signed: false,
      watermarkAwaitingSignature: true,
    });
    expect(bytes.length).toBeGreaterThan(5000);
    expect(new TextDecoder("latin1").decode(bytes.slice(0, 5))).toBe("%PDF-");
  }, 30000);

  it("renders the FULL strategic template (22 articles) without crashing", async () => {
    const { buildContractPdf } = await import("@/lib/legal-agreements/pdf");
    const def = getTemplateDef("strategic-cooperation-operations")!;
    const fields: Record<string, string> = {
      "partyA.companyName": "شركة العدالة للممارسة القانونية",
      "partyA.representativeName": "محمد محمد",
      "partyA.representativeTitle": "الشريك المدير",
      "partyA.address": "دبي — شارع مكة",
      "partyA.registrationNo": "123456",
      "partyA.email": "firm@example.com",
      "partyB.name": "السيد حمد حمد (Hamad Hamad)",
      "partyB.address": "دبي",
      "partyB.email": "owner@wakeelypro.ae",
    };
    const bytes = await buildContractPdf({
      titleAr: def.titleAr,
      refNo: "WAQ-20261219-002",
      fields,
      sections: def.sections,
      signers: [
        { partyLabelAr: "الفريق الأول", partyName: fields["partyA.companyName"], signerName: "محمد محمد", signerEmail: "firm@example.com", signedAt: null },
        { partyLabelAr: "الفريق الثاني", partyName: fields["partyB.name"], signerName: "حمد حمد", signerEmail: "owner@wakeelypro.ae", signedAt: null },
      ],
      contentHash: "b".repeat(64),
      sentAt: new Date(),
      signed: false,
      watermarkAwaitingSignature: true,
    });
    expect(bytes.length).toBeGreaterThan(30000);
    expect(new TextDecoder("latin1").decode(bytes.slice(0, 5))).toBe("%PDF-");
  }, 60000);
});
