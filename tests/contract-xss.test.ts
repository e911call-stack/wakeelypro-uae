import { describe, it, expect } from "vitest";
import { getTemplateBySlug } from "../src/lib/contracts/templates";
import { generateContract, buildFullContractHtml } from "../src/lib/contracts/generate";
import { sanitizeAnswers, buildSavedContract } from "../src/lib/contracts/save";
import { sanitizeContractHtml } from "../src/lib/contracts/sanitize";

/**
 * Regression tests for the stored-XSS fix in the contract pipeline (2026-10).
 *
 * Before the fix:
 *  1. generateContract interpolated raw user answers into the HTML.
 *  2. POST /api/user/contracts stored the client-supplied `html` verbatim.
 *  3. Contract detail pages rendered stored HTML with dangerouslySetInnerHTML.
 *
 * A user could type `<img src=x onerror=...>` into any wizard field and the
 * payload would execute in the browser of anyone viewing the saved contract.
 *
 * The fix has three layers, each covered here:
 *  A. Escape at the source (generate.ts) — server-generated HTML is safe.
 *  B. Regenerate on save (save.ts + /api/user/contracts) — stored HTML is
 *     always server-produced; client html is ignored.
 *  C. Sanitize at render (sanitize.ts) — legacy rows are neutralized.
 */

const RENTAL = getTemplateBySlug("rental-agreement")!;

// Answers that satisfy required fields but carry payloads in every slot.
function maliciousAnswers(): Record<string, string> {
  return {
    property_type: "residential",
    property_use: "residential_use",
    property_address: `<img src=x onerror="alert('address')">`,
    property_description: `<script>alert('description')</script>`,
    landlord_name: `"><svg onload=alert('landlord')>`,
    landlord_id: `123&456`,
    landlord_phone: `079'999'999`,
    tenant_name: `<iframe src="javascript:alert('tenant')"></iframe>`,
    tenant_id: `999`,
    tenant_phone: `078000000`,
    start_date: "2026-01-15",
    duration_months: "12",
    monthly_rent: `500"><script>alert('rent')</script>`,
    payment_day: "1",
    payment_method: "cash",
    notice_period: "2",
    maintenance_responsibility: "landlord",
    sublease_allowed: "false",
    modifications_allowed: "false",
    late_penalty: `<b onmouseover=alert('late')>1</b>`,
    additional_terms: `<a href="javascript:alert('terms')">click</a>`,
    auto_renew: "false",
    has_guarantor: "true",
    guarantor_name: `<img src=x onerror=alert('guarantor')>`,
    guarantor_id: `555`,
    deposit_amount: "100",
  };
}

function findRawMarkup(html: string): string[] {
  // Raw tag openings that must NEVER appear in escaped output. Note:
  // substrings like `onerror=` appearing inside fully-escaped text
  // (`&lt;img src=x onerror=&quot;...`) are inert — the browser renders
  // them as text, not attributes — so only raw tag openings are checked.
  // The unquoted-attribute payload (`<b onmouseover=...>` in late_penalty)
  // is covered by the raw `<b ` tag check.
  const forbidden = [
    "<script",
    "<iframe",
    "<svg",
    "<img",
    "<a ",
    "<b ",
    'onerror="',
    'onload="',
  ];
  return forbidden.filter((f) => html.toLowerCase().includes(f));
}

describe("layer A — escape at the source (generate.ts)", () => {
  it("escapes every malicious answer in the generated rental contract", () => {
    const { html } = generateContract(RENTAL, maliciousAnswers());
    const raw = findRawMarkup(html);
    expect(raw).toEqual([]);
  });

  it("renders escaped entities for tag payloads", () => {
    const { html } = generateContract(RENTAL, maliciousAnswers());
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("&lt;img");
    // The apartment address payload, neutralized:
    expect(html).toContain("onerror=&quot;alert");
  });

  it("escapes quotes and ampersands in plain text answers", () => {
    const answers = maliciousAnswers();
    const { html } = generateContract(RENTAL, answers);
    expect(html).toContain("123&amp;456");
    expect(html).toContain("079&#39;999&#39;999");
  });

  it("keeps legitimate values intact (numbers, dates, Arabic text)", () => {
    const answers: Record<string, string> = {
      property_type: "residential",
      property_use: "residential_use",
      property_address: "دبي - شارع الملكة رانيا، بناية 12",
      property_description: "شقة ثلاث غرف",
      landlord_name: "أحمد محمد",
      tenant_name: "سارة علي",
      start_date: "2026-01-15",
      duration_months: "12",
      monthly_rent: "500",
      payment_day: "1",
      payment_method: "cash",
      notice_period: "2",
      maintenance_responsibility: "landlord",
      sublease_allowed: "false",
      modifications_allowed: "false",
      late_penalty: "5",
      auto_renew: "false",
      has_guarantor: "false",
    };
    const { html, riskLevel } = generateContract(RENTAL, answers);
    expect(html).toContain("أحمد محمد");
    expect(html).toContain("دبي - شارع الملكة رانيا، بناية 12");
    // Rent may render with Arabic-Indic (٥٠٠) or Latin (500) digits
    // depending on the runtime ICU — normalise before asserting:
    const asciiHtml = html.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
    expect(asciiHtml).toContain("500");
    expect(html).toContain("درهم");
    expect(["low", "medium", "high"]).toContain(riskLevel);
    // Conditional clauses driven by "true"/"false" logic still work:
    expect(html).not.toContain("الكفيل"); // guarantor block absent
  });

  it("conditional clauses still fire for boolean answers after escaping", () => {
    const answers = maliciousAnswers(); // has_guarantor: "true"
    const { html } = generateContract(RENTAL, answers);
    expect(html).toContain("الكفيل");
  });

  it("buildFullContractHtml escapes the template title and embeds the disclaimer", () => {
    const result = generateContract(RENTAL, maliciousAnswers());
    const full = buildFullContractHtml(result, `عقد <b>"test"</b>`, "ar");
    expect(full).toContain("<!DOCTYPE html>");
    expect(full).toContain("&lt;b&gt;&quot;test&quot;&lt;/b&gt;");
    expect(full).toContain("تحذير مهم");
    // No raw user markup even in the full document:
    const raw = findRawMarkup(full);
    expect(raw).toEqual([]);
  });
});

describe("layer B — save pipeline (save.ts)", () => {
  it("sanitizeAnswers coerces to plain string map with size caps", () => {
    const raw = {
      ok: "value",
      num: 42,
      flag: true,
      nested: { drop: "me" },
      arr: [1, 2],
      nil: null,
      ["".padEnd(150, "k")]: "too-long-key",
      long: "x".repeat(20_000),
    };
    const out = sanitizeAnswers(raw);
    expect(out).toEqual({ ok: "value", num: "42", flag: "true", long: "x".repeat(10_000) });
  });

  it("sanitizeAnswers returns {} for non-object payloads", () => {
    expect(sanitizeAnswers(null)).toEqual({});
    expect(sanitizeAnswers("injected")).toEqual({});
    expect(sanitizeAnswers(["injected"])).toEqual({});
    expect(sanitizeAnswers(undefined)).toEqual({});
  });

  it("sanitizeAnswers caps the number of keys", () => {
    const raw: Record<string, string> = {};
    for (let i = 0; i < 500; i++) raw[`k${i}`] = "v";
    expect(Object.keys(sanitizeAnswers(raw)).length).toBe(200);
  });

  it("buildSavedContract output contains no raw user markup", () => {
    const saved = buildSavedContract(RENTAL, maliciousAnswers(), "ar");
    const raw = findRawMarkup(saved.html);
    expect(raw).toEqual([]);
    expect(["low", "medium", "high"]).toContain(saved.riskLevel);
    expect(typeof saved.lawyerReviewRecommended).toBe("boolean");
  });

  it("buildSavedContract produces a full standalone print document", () => {
    const saved = buildSavedContract(RENTAL, maliciousAnswers(), "ar");
    expect(saved.html.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(saved.html).toContain('dir="rtl"');
    expect(saved.html).toContain("disclaimer");
  });

  it("two saves from identical answers produce structurally identical documents", () => {
    // The regeneration must not depend on client state — same answers in,
    // same (modulo random contract number) document out.
    const a1 = buildSavedContract(RENTAL, maliciousAnswers(), "ar");
    const a2 = buildSavedContract(RENTAL, maliciousAnswers(), "ar");
    // Strip the random contract number line before comparing.
    const norm = (h: string) => h.replace(/CT-\d{4}-\d{4}/g, "CT-X");
    expect(norm(a1.html)).toBe(norm(a2.html));
  });
});

describe("layer C — render-time sanitizer (sanitize.ts)", () => {
  it("strips scripts, event handlers, iframes and javascript: URLs", () => {
    const dirty = [
      "<p onclick=\"alert('x')\">hello</p>",
      "<script>alert('y')</script>",
      "<iframe src=\"https://evil.example\"></iframe>",
      "<a href=\"javascript:alert('z')\">link</a>",
      "<img src=x onerror=alert('w')>",
    ].join("");
    const clean = sanitizeContractHtml(dirty);
    expect(clean.toLowerCase()).not.toContain("script");
    expect(clean.toLowerCase()).not.toContain("onclick");
    expect(clean.toLowerCase()).not.toContain("onerror");
    expect(clean.toLowerCase()).not.toContain("iframe");
    expect(clean.toLowerCase()).not.toContain("javascript:");
    expect(clean).toContain("hello");
  });

  it("keeps the legitimate contract markup (structure, classes, style block)", () => {
    const legit = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head><meta charset="UTF-8"><title>عقد إيجار</title><style>.contract-page{font-size:13pt}</style></head>
<body><div class="contract-page" dir="rtl" lang="ar"><div class="contract-header"><h1>عقد إيجار</h1></div>
<div class="contract-section"><p><strong>أحمد محمد</strong></p></div></div></body></html>`;
    const clean = sanitizeContractHtml(legit);
    expect(clean).toContain('<div class="contract-page" dir="rtl" lang="ar">');
    expect(clean).toContain("<h1>عقد إيجار</h1>");
    expect(clean).toContain("<strong>أحمد محمد</strong>");
    expect(clean).toContain("contract-page{font-size:13pt}");
  });

  it("handles empty and null input", () => {
    expect(sanitizeContractHtml("")).toBe("");
    expect(sanitizeContractHtml(null)).toBe("");
    expect(sanitizeContractHtml(undefined)).toBe("");
  });
});
