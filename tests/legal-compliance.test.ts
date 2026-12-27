// tests/legal-compliance.test.ts
// Pins the UAE Bar Association compliance rules: the directory is neutral
// (no ranking / rating / sponsored placement / subscription influence), copy
// never implies lawyer review or recommendation, and AI document processing
// requires explicit logged consent.
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";
import {
  DIRECTORY_SELECT,
  DIRECTORY_ORDER_BY,
  buildDirectoryWhere,
  findPromotionalPhrases,
  assertNoPromotionalContent,
  PromotionalContentError,
} from "../src/lib/directory";
import {
  AI_DISCLAIMER_AR,
  AI_DISCLAIMER_EN,
  COMPLIANCE_RULES_AR,
  COMPLIANCE_RULES_EN,
  aiDisclaimerFor,
} from "../src/lib/ai/compliance";
import { AI_CONSENT_TEXT, AI_CONSENT_VERSION } from "../src/lib/ai-consent";

const read = (p: string) => readFileSync(resolve(process.cwd(), p), "utf-8");

describe("directory: profile-field validator blocks promotional phrases", () => {
  const bad = [
    "Best lawyer in Dubai",
    "We offer a FREE consultation",
    "100% guaranteed results",
    "Over 200 cases won",
    "Trusted by thousands",
    "أفضل محامي في دبي",
    "استشارة مجانية لجميع العملاء",
    "نضمن لك النتيجة",
    "قضايا ناجحة أكثر من 300",
    "محامٍ موثوق",
    "اتصل الآن",
  ];
  it.each(bad)("flags: %s", (text) => {
    expect(findPromotionalPhrases({ bio: text }).length).toBeGreaterThan(0);
  });

  it("allows neutral descriptions", () => {
    expect(findPromotionalPhrases({ bio: "Licensed in Dubai. Practice areas: labour and rental law." })).toEqual([]);
    expect(findPromotionalPhrases({ bio: { ar: "مرخّص في دبي. مجالات العمل: العمل والإيجار.", en: "Licensed in Dubai." } })).toEqual([]);
  });

  it("checks nested bio objects and reports the field path", () => {
    const v = findPromotionalPhrases({ bio: { ar: "ok", en: "free consultation" } });
    expect(v[0].field).toBe("bio.en");
  });

  it("assertNoPromotionalContent throws a typed error", () => {
    expect(() => assertNoPromotionalContent({ bio: "top lawyer" })).toThrow(PromotionalContentError);
    expect(() => assertNoPromotionalContent({ bio: "Licensed lawyer" })).not.toThrow();
  });
});

describe("directory: neutral query shape", () => {
  it("never selects rating / reviews / fee / featured / subscription fields", () => {
    const keys = Object.keys(DIRECTORY_SELECT);
    for (const forbidden of ["rating", "totalReviews", "hourlyRate", "isFeatured", "subscriptionTier", "isAvailable", "successStories", "avatarUrl", "bio"]) {
      expect(keys).not.toContain(forbidden);
    }
  });

  it("orders alphabetically by name (same for every lawyer)", () => {
    expect(DIRECTORY_ORDER_BY[0]).toEqual({ user: { name: "asc" } });
    expect(JSON.stringify(DIRECTORY_ORDER_BY)).not.toMatch(/rating|review|subscription|featured|score/i);
  });

  it("where clause contains filters only", () => {
    const where = buildDirectoryWhere({ spec: ["labor"], city: ["Dubai"], language: ["ar", "xx"], q: "ahmad" });
    expect(where.verified).toBe(true);
    expect(JSON.stringify(where)).not.toMatch(/rating|subscription|featured|isAvailable|hourlyRate/i);
    expect(where.languages).toEqual({ hasSome: ["ar"] }); // unknown language values are dropped
  });
});

describe("directory: source-level guards (no ranking can sneak back in)", () => {
  const files = [
    "src/app/lawyers/page.tsx",
    "src/app/api/lawyers/route.ts",
    "src/lib/legal/matching.ts",
    "src/lib/directory.ts",
  ];
  it.each(files)("%s has no rating/review/subscription ordering", (f) => {
    const src = read(f);
    expect(src).not.toMatch(/orderBy[^\n]*(rating|totalReviews|subscriptionTier|isFeatured|reputation)/);
    expect(src).not.toMatch(/\.sort\([^)]*(rating|matchScore|score)/);
  });

  it("directory pages do not read subscription or featured data", () => {
    for (const f of ["src/app/lawyers/page.tsx", "src/app/lawyers/[id]/page.tsx", "src/app/api/lawyers/route.ts"]) {
      expect(read(f)).not.toMatch(/subscriptionTier|isFeatured/);
    }
  });

  it("directory pages render no star ratings or fees", () => {
    for (const f of ["src/app/lawyers/page.tsx", "src/app/lawyers/[id]/page.tsx"]) {
      const src = read(f);
      expect(src).not.toMatch(/StarRating|star-rating|hourlyRate|totalReviews|successStories/);
    }
  });

  it("/find-lawyer (auto-matcher) redirects to the neutral directory", () => {
    expect(read("src/app/find-lawyer/page.tsx")).toMatch(/redirect\("\/lawyers"\)/);
  });

  it("directory page and profile show the directory disclaimer", () => {
    for (const f of ["src/app/lawyers/page.tsx", "src/app/lawyers/[id]/page.tsx"]) {
      const src = read(f);
      expect(src).toContain("لا تُوصي المنصة بأي محامٍ ولا تتبنّاه");
      expect(src).toContain("WakeelyPro does not recommend or endorse any lawyer");
      expect(src).toContain("Licensed - Bar number verified");
    }
  });

  it("footer shows the directory disclaimer, AI disclaimer and not-a-law-firm statement", () => {
    const footer = read("src/components/site-footer.tsx");
    expect(footer).toMatch(/footer\.notLawFirm/);
    expect(footer).toMatch(/footer\.disclaimerNotice/);
    expect(footer).toMatch(/footer\.directoryDisclaimer/);
    const i18n = read("src/lib/i18n.ts");
    expect(i18n).toContain(AI_DISCLAIMER_AR);
    expect(i18n).toContain(AI_DISCLAIMER_EN);
    expect(i18n).toContain("الدليل مجاني للمحامين ويعرض المحامين دون ترتيب أو تقييم أو توصية");
  });
});

describe("copy: no lawyer-review / trust / recommendation claims in public copy", () => {
  const publicCopy = ["src/lib/i18n.ts", "src/app/layout.tsx", "src/app/lawyers/page.tsx", "src/app/lawyers/[id]/page.tsx", "src/components/site-footer.tsx"];
  it.each(publicCopy)("%s", (f) => {
    const src = read(f);
    expect(src).not.toMatch(/موثوق|موثوقة|Trusted|trusted lawyer|Human review|human review|مراجعة بشرية|Lawyer reviewed|answer documented|إجابة موثّقة/);
    expect(src).not.toMatch(/free consultation|استشارة مجانية/i);
  });

  it("homepage tagline no longer claims 'trusted'/'verified answers'", () => {
    const src = read("src/app/page.tsx");
    expect(src).not.toMatch(/Trusted legal knowledge|معرفة قانونية موثوقة|أسئلة بإجابات موثّقة/);
  });

  it("lawyer plans are described as practice-management software with no featured placement", () => {
    for (const f of ["src/lib/i18n.ts", "src/app/pricing/page.tsx"]) {
      const src = read(f);
      expect(src).not.toMatch(/Featured search placement|ظهور مميّز|Get qualified clients|عملاء مؤهلين/);
    }
  });
});

describe("AI prompts carry the compliance rules", () => {
  it("rule blocks forbid lawyer review claims, lawyer recommendations and require the disclaimer", () => {
    expect(COMPLIANCE_RULES_EN).toMatch(/Never recommend, name, rank or compare any lawyer/);
    expect(COMPLIANCE_RULES_EN).toMatch(/Never state or imply that a lawyer/);
    expect(COMPLIANCE_RULES_EN).toContain(AI_DISCLAIMER_EN);
    expect(COMPLIANCE_RULES_AR).toContain(AI_DISCLAIMER_AR);
  });
  it("disclaimer follows the user's language", () => {
    expect(aiDisclaimerFor("ما هي حقوقي؟")).toBe(AI_DISCLAIMER_AR);
    expect(aiDisclaimerFor("What are my rights?")).toBe(AI_DISCLAIMER_EN);
  });
  it("the main system prompts include the compliance block", () => {
    expect(read("src/lib/ai-gemini.ts")).toContain("COMPLIANCE_RULES_AR");
    expect(read("src/lib/legal/intake.ts")).toContain("COMPLIANCE_RULES_EN");
    expect(read("src/lib/concierge/llm-brain.ts")).toMatch(/never state or imply a lawyer reviewed/);
    expect(read("src/lib/voice-live/config.ts")).toMatch(/Never recommend, name or rank a lawyer/);
  });
  it("intake no longer stores lawyer recommendations", () => {
    expect(read("src/app/api/legal/intake/[id]/finalize/route.ts")).not.toMatch(/findMatchingLawyers\(/);
  });
});

describe("document upload: explicit, logged consent to third-party AI processing", () => {
  it("consent text names the provider, purpose and retention in both languages", () => {
    for (const t of [AI_CONSENT_TEXT.ar, AI_CONSENT_TEXT.en]) expect(t).toMatch(/Gemini/);
    expect(AI_CONSENT_TEXT.en).toMatch(/purpose of generating/);
    expect(AI_CONSENT_TEXT.en).toMatch(/kept while my account is active/);
    expect(AI_CONSENT_TEXT.ar).toMatch(/ما دام حسابي نشطاً/);
    expect(AI_CONSENT_VERSION).toMatch(/^v\d/);
  });
  it("/api/analyze refuses without consent and audit-logs it with a timestamp", () => {
    const src = read("src/app/api/analyze/route.ts");
    expect(src).toMatch(/consent_required/);
    expect(src).toMatch(/audit\("document\.ai_consent"/);
    expect(src).toMatch(/consentedAt: new Date\(\)\.toISOString\(\)/);
    // The gate must come BEFORE the paid AI call.
    expect(src.indexOf("consent_required")).toBeLessThan(src.indexOf("generateAnalysis({"));
  });
  it("the upload UI requires the checkbox and sends the flag", () => {
    const ui = read("src/components/user/document-upload.tsx");
    expect(ui).toMatch(/type="checkbox"/);
    expect(ui).toMatch(/!aiConsent/);
    expect(ui).toMatch(/formData\.append\("aiConsent", "true"\)/);
  });
  it("privacy policy states consent-gated processing", () => {
    const p = read("src/app/legal/privacy/page.tsx");
    expect(p).toMatch(/explicit consent/);
    expect(p).toMatch(/موافقتك الصريحة/);
  });
});

describe("compliance switches and public Q&A", () => {
  it("lawyer-review add-on and lawyer answers are OFF", () => {
    const f = read("src/lib/compliance-flags.ts");
    expect(f).toMatch(/LAWYER_REVIEW_ADDON_ENABLED = false/);
    expect(f).toMatch(/LAWYER_ANSWERS_ENABLED = false/);
  });
  it("question page hides lawyer answers and always shows the AI disclaimer", () => {
    const q = read("src/app/questions/[slug]/page.tsx");
    expect(q).toMatch(/LAWYER_ANSWERS_ENABLED \|\| !a\.lawyer/);
    expect(q).toContain("هذه الإجابة مولّدة بالذكاء الاصطناعي لأغراض التوعية القانونية العامة");
    expect(q).not.toMatch(/سمعة:|تقييم:/);
  });
  it("About page states the platform is not a law firm", () => {
    const a = read("src/app/about/page.tsx");
    expect(a).toContain("WakeelyPro is not a law firm");
    expect(a).toContain("ليست مكتب محاماة");
    expect(read("src/components/site-footer.tsx")).toMatch(/href="\/about"/);
  });
  it("no public page or AI string still says 'trusted lawyers' or 'documented answer'", () => {
    for (const f of ["src/app/questions/page.tsx", "src/app/services/page.tsx", "src/app/intake/layout.tsx", "src/lib/concierge/engine.ts", "src/lib/concierge/tools.ts", "src/lib/assistant.ts", "src/components/hero-situations.tsx"]) {
      expect(read(f)).not.toMatch(/موثوق|Trusted|إجابة موثّقة|Documented answer|verified answer/);
    }
  });
});

describe("pre-launch cleanup: no fake lawyers, no WhatsApp number, construction banner", () => {
  it("no fictional lawyers in mock data or fallbacks", () => {
    const m = read("src/lib/mock-data.ts");
    expect(m).toMatch(/export const mockLawyers: LawyerProfile\[\] = \[\];/);
    expect(m).not.toMatch(/Attorney ABDC/);
    expect(read("prisma/seed.ts")).toMatch(/SEED_DEMO_LAWYER === "true"/);
  });
  it("/expats no longer lists featured lawyers ranked by rating", () => {
    const e = read("src/app/expats/page.tsx");
    expect(e).not.toMatch(/getFeaturedLawyers|orderBy: \[\{ rating/);
  });
  it("WhatsApp number and button are gone from the UI", () => {
    for (const f of ["src/app/expats/page.tsx", "src/components/site-header.tsx", "src/components/site-footer.tsx", "src/app/lawyers/page.tsx"]) {
      expect(read(f)).not.toMatch(/wa\.me|WhatsApp|واتساب/);
    }
  });
  it("red under-construction banner stays mounted site-wide but is HIDDEN unless explicitly enabled", () => {
    expect(read("src/app/layout.tsx")).toMatch(/<ConstructionBanner \/>/);
    const b = read("src/components/construction-banner.tsx");
    expect(b).toMatch(/bg-red-600/);
    expect(b).toMatch(/under construction and not active yet/);
    expect(b).toMatch(/Join to be notified when we are online/);
    // Post-launch default: banner hidden. It only renders when the env var
    // is explicitly "true" (launch/maintenance window).
    expect(b).toMatch(/NEXT_PUBLIC_UNDER_CONSTRUCTION !== "true"/);
    expect(b).not.toMatch(/=== "false"/);
  });
});
