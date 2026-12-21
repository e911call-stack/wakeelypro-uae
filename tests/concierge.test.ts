// tests/concierge.test.ts
// Legal Aid Concierge — the Phase 2 assistant. Covers:
// - language auto-detection (per message, Arabic-first fallback)
// - reference extraction (PAY- payment refs, cuids, keyword-introduced, no false positives)
// - bilingual NLU routing: the four tools (filter / track / wizard / contact),
//   slot-filling dialog for track_case, and the Phase 1 informational layer
// - catalog drift guards (template slugs must match the real generator)
// - track result rendering (status cards, auth gate, not-found)
// - /api/concierge/track: auth 401, validation 400, scoping to own rows, not-found
import { describe, it, expect, vi, beforeEach } from "vitest";

import {
  CONCIERGE_TOOL_DECLARATIONS,
} from "../src/lib/concierge/tools";
import {
  CONTRACT_TEMPLATES,
  PRACTICE_AREAS,
  AREA_TO_SERVICE_QUERY,
} from "../src/lib/concierge/catalog";
import { contractTemplates } from "../src/lib/contracts/templates";
import { detectLanguage } from "../src/lib/concierge/language";
import {
  extractReference,
  matchPracticeArea,
  matchTemplate,
} from "../src/lib/concierge/nlu";
import {
  resolveTurn,
  buildTrackResultTurn,
  buildServicesCatalogTurn,
  buildWelcomeTurn,
  CONCIERGE_DISCLAIMER,
} from "../src/lib/concierge/engine";
import type { TrackResult } from "../src/lib/concierge/types";

/* ------------------------------------------------------------------ */
/* Language detection                                                  */
/* ------------------------------------------------------------------ */

describe("detectLanguage", () => {
  it("detects Arabic messages", () => {
    expect(detectLanguage("أبحث عن محامٍ عمالي")).toBe("ar");
    expect(detectLanguage("وين وصل طلبي؟")).toBe("ar");
  });

  it("detects English messages", () => {
    expect(detectLanguage("I need a labor lawyer")).toBe("en");
    expect(detectLanguage("Track my case please")).toBe("en");
  });

  it("resolves mixed text by majority script", () => {
    expect(detectLanguage("عندي عقد employment أريد فهمه")).toBe("ar");
    expect(detectLanguage("the عقد is ready for review now")).toBe("en");
  });

  it("falls back for letterless input (numbers, refs)", () => {
    expect(detectLanguage("PAY-20261111-AB12CD", "en")).toBe("en");
    expect(detectLanguage("cm5k2j9xq1", "ar")).toBe("ar");
  });
});

/* ------------------------------------------------------------------ */
/* Reference extraction                                                */
/* ------------------------------------------------------------------ */

describe("extractReference", () => {
  it("captures full PAY- payment references", () => {
    expect(extractReference("طلبي رقم PAY-20261111-AB12CD")).toBe("PAY-20261111-AB12CD");
    expect(extractReference("pay 20261111 AB12CD")).toBe("PAY-20261111-AB12CD");
  });

  it("captures keyword-introduced references", () => {
    expect(extractReference("رقم الطلب cm5k2j9xq1ab2c3")).toBe("CM5K2J9XQ1AB2C3");
    expect(extractReference("my reference is cm5k2j9xq1ab2c3")).toBe("CM5K2J9XQ1AB2C3");
  });

  it("captures a bare pasted cuid", () => {
    expect(extractReference("cm5k2j9xq1ab2c3d4e5f6g7h")).toBe("CM5K2J9XQ1AB2C3D4E5F6G7H");
  });

  it("never matches phone numbers or plain words", () => {
    expect(extractReference("0791234567")).toBeNull();
    expect(extractReference("اتصل بي على 0791234567")).toBeNull();
    expect(extractReference("I want to talk about international law")).toBeNull();
    expect(extractReference("")).toBeNull();
  });
});

/* ------------------------------------------------------------------ */
/* Catalog matching                                                    */
/* ------------------------------------------------------------------ */

describe("matchPracticeArea", () => {
  it("maps Arabic phrasing to the right area", () => {
    expect(matchPracticeArea("أبحث عن محامي عمالي")?.id).toBe("labor");
    expect(matchPracticeArea("عندي مشكلة إيجار مع المالك")?.id).toBe("rental");
    expect(matchPracticeArea("قضية طلاق وحضانة")?.id).toBe("family");
    expect(matchPracticeArea("أريد تأسيس شركة")?.id).toBe("commercial");
    expect(matchPracticeArea("مخالفة مرورية")?.id).toBe("traffic");
  });

  it("maps English phrasing to the right area", () => {
    expect(matchPracticeArea("I was fired from my job")?.id).toBe("labor");
    expect(matchPracticeArea("landlord wants to evict me")?.id).toBe("rental");
    expect(matchPracticeArea("divorce and custody")?.id).toBe("family");
    expect(matchPracticeArea("traffic ticket")?.id).toBe("traffic");
  });

  it("returns null without a legal area", () => {
    expect(matchPracticeArea("hello there")).toBeNull();
  });
});

describe("matchTemplate", () => {
  it("maps bilingual document names to wizard slugs", () => {
    expect(matchTemplate("أريد عقد عمل")?.slug).toBe("employment-contract");
    expect(matchTemplate("صياغة عقد إيجار")?.slug).toBe("rental-agreement");
    expect(matchTemplate("NDA")?.slug).toBe("non-disclosure-agreement");
    expect(matchTemplate("إيصال استلام")?.slug).toBe("receipt");
    expect(matchTemplate("إنهاء عقد")?.slug).toBe("contract-termination");
  });
});

/* ------------------------------------------------------------------ */
/* Catalog drift guards                                                 */
/* ------------------------------------------------------------------ */

describe("catalog drift", () => {
  it("every concierge template slug exists in the real generator", () => {
    const realSlugs = new Set(contractTemplates.map((t) => t.slug));
    for (const t of CONTRACT_TEMPLATES) {
      expect(realSlugs.has(t.slug), `missing template ${t.slug}`).toBe(true);
    }
  });

  it("covers every real template (no silent gaps)", () => {
    expect(CONTRACT_TEMPLATES.length).toBe(contractTemplates.length);
  });

  it("practice areas match the lawyer directory spec values", () => {
    for (const area of PRACTICE_AREAS) {
      expect(area.lawyerSpec).toBe(area.id);
    }
    expect(PRACTICE_AREAS.length).toBe(7);
  });
});

/* ------------------------------------------------------------------ */
/* Tool declarations                                                    */
/* ------------------------------------------------------------------ */

describe("tool declarations", () => {
  it("declares the four concierge tools bilingually", () => {
    const names = Object.keys(CONCIERGE_TOOL_DECLARATIONS);
    expect(names).toEqual([
      "filter_legal_services",
      "track_case",
      "open_document_wizard",
      "contact_provider",
    ]);
    for (const decl of Object.values(CONCIERGE_TOOL_DECLARATIONS)) {
      expect(decl.description.ar.length).toBeGreaterThan(10);
      expect(decl.description.en.length).toBeGreaterThan(10);
      expect(Object.keys(decl.parameters).length).toBeGreaterThan(0);
    }
  });

  it("wizard enum covers all templates plus document_analysis", () => {
    const target = CONCIERGE_TOOL_DECLARATIONS.open_document_wizard.parameters.target;
    expect(target.enum).toContain("document_analysis");
    expect(target.enum).toContain("rental-agreement");
    expect(target.enum?.length).toBe(contractTemplates.length + 1);
  });
});

/* ------------------------------------------------------------------ */
/* NLU routing + engine turns                                          */
/* ------------------------------------------------------------------ */

describe("resolveTurn routing", () => {
  it("routes an explicit reference to track_case", () => {
    const turn = resolveTurn({ text: "تتبع طلبي cm5k2j9xq1ab2c3", context: {} });
    expect(turn.locale).toBe("ar");
    expect(turn.toolCall?.name).toBe("track_case");
    expect(turn.toolCall && turn.toolCall.name === "track_case" ? turn.toolCall.args.reference : "").toBe(
      "CM5K2J9XQ1AB2C3",
    );
    expect(turn.context.pendingTool).toBeUndefined();
  });

  it("asks for the reference and keeps the slot pending", () => {
    const turn = resolveTurn({ text: "وين وصل طلبي؟", context: {} });
    expect(turn.toolCall).toBeUndefined();
    expect(turn.context.pendingTool).toBe("track_case");
    expect(turn.text).toContain("الرقم المرجعي");
  });

  it("completes the pending slot from a bare reference on the next turn", () => {
    const asked = resolveTurn({ text: "track my request", context: {} });
    expect(asked.locale).toBe("en");
    expect(asked.context.pendingTool).toBe("track_case");
    const done = resolveTurn({
      text: "cm5k2j9xq1ab2c3",
      fallbackLocale: "en",
      context: asked.context,
    });
    expect(done.toolCall?.name).toBe("track_case");
    expect(done.context.pendingTool).toBeUndefined();
  });

  it("cancels a pending slot on cancel words", () => {
    const turn = resolveTurn({ text: "الغي الأمر", context: { pendingTool: "track_case" } });
    expect(turn.toolCall).toBeUndefined();
    expect(turn.context.pendingTool).toBeUndefined();
  });

  it("routes drafting requests to the wizard tool with the right template", () => {
    const ar = resolveTurn({ text: "أريد صياغة عقد عمل", context: {} });
    expect(ar.toolCall?.name).toBe("open_document_wizard");
    if (ar.toolCall?.name === "open_document_wizard") {
      expect(ar.toolCall.args.target).toBe("employment-contract");
      expect(ar.toolCall.args.mode).toBe("draft");
    }
    const en = resolveTurn({ text: "I need to draft an NDA", fallbackLocale: "en", context: {} });
    expect(en.locale).toBe("en");
    expect(en.toolCall?.name).toBe("open_document_wizard");
    if (en.toolCall?.name === "open_document_wizard") {
      expect(en.toolCall.args.target).toBe("non-disclosure-agreement");
    }
  });

  it("routes review requests to the document analysis flow", () => {
    const turn = resolveTurn({ text: "راجع لي هذا العقد", context: {} });
    expect(turn.toolCall?.name).toBe("open_document_wizard");
    if (turn.toolCall?.name === "open_document_wizard") {
      expect(turn.toolCall.args.target).toBe("document_analysis");
      expect(turn.toolCall.args.mode).toBe("review");
    }
    expect(turn.text).toContain("تحليل الوثائق");
  });

  it("routes booking requests to contact_provider", () => {
    const turn = resolveTurn({ text: "أريد حجز استشارة مع محامي", context: {} });
    expect(turn.toolCall?.name).toBe("contact_provider");
    if (turn.toolCall?.name === "contact_provider") {
      expect(turn.toolCall.args.channel).toBe("booking");
    }
  });

  it("routes free/pro-bono wording to the honest free Q&A channel", () => {
    const turn = resolveTurn({ text: "أبحث عن محامي مجاني", context: {} });
    expect(turn.toolCall?.name).toBe("contact_provider");
    if (turn.toolCall?.name === "contact_provider") {
      expect(turn.toolCall.args.channel).toBe("qa");
    }
  });

  it("routes lawyer browsing with area + city to a filtered directory link", () => {
    const turn = resolveTurn({ text: "I need a labor lawyer in Dubai", fallbackLocale: "en", context: {} });
    expect(turn.locale).toBe("en");
    expect(turn.toolCall?.name).toBe("filter_legal_services");
    if (turn.toolCall?.name === "filter_legal_services") {
      expect(turn.toolCall.args.kind).toBe("lawyers");
      expect(turn.toolCall.args.practiceArea).toBe("labor");
      expect(turn.toolCall.args.city).toBe("Dubai");
    }
    const card = turn.cards?.[0];
    expect(card?.type).toBe("catalog");
    if (card?.type === "catalog") {
      const href = card.items[0]?.href;
      expect(href).toContain("/lawyers?");
      expect(href).toContain("spec=labor");
      expect(href).toContain("city=Dubai");
    }
  });

  it("routes template browsing to the templates filter", () => {
    const turn = resolveTurn({ text: "شو في نماذج عقود جاهزة؟", context: {} });
    expect(turn.toolCall?.name).toBe("filter_legal_services");
    if (turn.toolCall?.name === "filter_legal_services") {
      expect(turn.toolCall.args.kind).toBe("templates");
    }
  });

  it("honestly reports areas with no seeded managed service", () => {
    const turn = resolveTurn({ text: "أريد خدمات في قضايا الطلاق", context: {} });
    // family has no seeded service → the engine must not emit a services fetch
    if (turn.toolCall?.name === "filter_legal_services") {
      expect(turn.toolCall.args.kind).not.toBe("services");
    } else {
      expect(turn.toolCall).toBeUndefined();
    }
    expect(AREA_TO_SERVICE_QUERY.family).toBeUndefined();
    expect(turn.cards?.[0]?.type).toBe("catalog");
  });

  it("keeps the Phase 1 informational layer for greetings and pricing", () => {
    const hi = resolveTurn({ text: "مرحبا", context: {} });
    expect(hi.toolCall).toBeUndefined();
    expect(hi.text).toContain("أهلا");
    const price = resolveTurn({ text: "how much does it cost?", fallbackLocale: "en", context: {} });
    expect(price.locale).toBe("en");
    expect(price.toolCall).toBeUndefined();
    expect(price.text.length).toBeGreaterThan(10);
  });

  it("falls back with capability suggestions", () => {
    const turn = resolveTurn({ text: "zzz qqq", context: {} });
    expect(turn.toolCall).toBeUndefined();
    expect(turn.actions && turn.actions.length).toBeGreaterThan(2);
  });

  it("always carries the disclaimer and bilingual welcome", () => {
    const welcomeAr = buildWelcomeTurn("ar");
    const welcomeEn = buildWelcomeTurn("en");
    expect(welcomeAr.text).toContain("تتبّع");
    expect(welcomeEn.text).toContain("Track");
    expect(CONCIERGE_DISCLAIMER.ar).toContain("لا يشكّل");
    expect(CONCIERGE_DISCLAIMER.en).toContain("not");
  });
});

describe("resolveTurn escalation flags (LLM brain)", () => {
  it("marks the nothing-matched fallback as escalatable", () => {
    const turn = resolveTurn({ text: "zzz qqq vvv", context: {} });
    expect(turn.toolCall).toBeUndefined();
    expect(turn.escalatable).toBe(true);
    // The deterministic fallback reply stays in place for when the brain is off.
    expect(turn.text.length).toBeGreaterThan(10);
    expect(turn.actions && turn.actions.length).toBeGreaterThan(2);
  });

  it("marks long free-form legal questions as escalatable, keeping the deterministic turn as fallback", () => {
    // Long + question-shaped + a practice-area keyword → a real question the
    // brain may answer better than the directory card.
    const longLaborQuestion =
      "عندي سؤال قانوني مهم جدا بخصوص حقوقي تجاه صاحب العمل الذي لم يدفع راتبي منذ ثلاثة أشهر وما هي الإجراءات المتاحة أمامي";
    const turn = resolveTurn({ text: longLaborQuestion, context: {} });
    expect(turn.escalatable).toBe(true);
    expect(turn.text.length).toBeGreaterThan(10); // fallback copy stays in place

    // The same message WITHOUT a question shape is a browse → stays deterministic.
    const browse = resolveTurn({
      text: "أبحث عن محامي عمالي جيد جدا ومحترف وموثوق في دبي العاصمة لمساعدتي في مشكلتي الحالية هذه",
      context: {},
    });
    expect(browse.escalatable).toBeUndefined();

    // Short chip-style questions stay deterministic (no brain latency).
    const chip = resolveTurn({ text: "عندي سؤال قانوني", context: {} });
    expect(chip.escalatable).toBeUndefined();
  });

  it("never marks matched intents, tools or slot flows as escalatable", () => {
    const tool = resolveTurn({ text: "I need a labor lawyer in Dubai", fallbackLocale: "en", context: {} });
    expect(tool.toolCall).toBeDefined();
    expect(tool.escalatable).toBeUndefined();

    const greeting = resolveTurn({ text: "مرحبا", context: {} });
    expect(greeting.escalatable).toBeUndefined();

    const slot = resolveTurn({ text: "تتبع طلبي", context: {} });
    expect(slot.context.pendingTool).toBe("track_case");
    expect(slot.escalatable).toBeUndefined();

    const withRef = resolveTurn({
      text: "cm3x8r2k5q",
      context: { pendingTool: "track_case" },
    });
    expect(withRef.toolCall?.name).toBe("track_case");
    expect(withRef.escalatable).toBeUndefined();
  });
});

/* ------------------------------------------------------------------ */
/* Tool result rendering                                               */
/* ------------------------------------------------------------------ */

describe("buildTrackResultTurn", () => {
  it("renders a matter status card with bilingual labels", () => {
    const result: TrackResult = {
      kind: "matter",
      id: "cm5k2j9xq1ab2c3",
      status: "lawyer_assigned",
      title: "نزاع عقد عمل",
      updatedAt: "2026-12-01T10:00:00.000Z",
      lawyerName: "أحمد المحامي",
    };
    const turn = buildTrackResultTurn(result, "cm5k2j9xq1ab2c3", "ar");
    expect(turn.cards?.[0]?.type).toBe("case_status");
    if (turn.cards?.[0]?.type === "case_status") {
      expect(turn.cards[0].statusLabel.ar).toContain("محامٍ");
      expect(turn.cards[0].statusTone).toBe("info");
      expect(turn.cards[0].href).toContain("/matters/");
    }
    const turnEn = buildTrackResultTurn(result, "cm5k2j9xq1ab2c3", "en");
    if (turnEn.cards?.[0]?.type === "case_status") {
      expect(turnEn.cards[0].statusLabel.en).toContain("assigned");
    }
  });

  it("guides unauthenticated users to sign in", () => {
    const turn = buildTrackResultTurn({ kind: "auth_required" }, "X", "ar");
    expect(turn.cards).toBeUndefined();
    expect(turn.actions?.[0]?.href).toContain("/auth/login");
  });

  it("handles not-found honestly", () => {
    const turn = buildTrackResultTurn({ kind: "not_found", reference: "ABC123" }, "ABC123", "en");
    expect(turn.text).toContain("ABC123");
  });
});

describe("buildServicesCatalogTurn", () => {
  it("renders live services with AED prices and deep links", () => {
    const turn = buildServicesCatalogTurn(
      [
        {
          id: "s1",
          slug: "poa-drafting",
          nameAr: "صياغة وتوثيق الوكالة",
          nameEn: "POA Drafting",
          category: "poa",
          deliveryMode: "fully_remote",
          priceAed: 50,
          estimatedHours: 48,
        },
      ],
      "ar",
    );
    const card = turn.cards?.[0];
    expect(card?.type).toBe("catalog");
    if (card?.type === "catalog") {
      expect(card.items[0]?.title.ar).toContain("الوكالة");
      expect(card.items[0]?.meta?.ar).toContain("50 درهم");
      expect(card.items[0]?.href).toBe("/services/poa-drafting");
    }
  });

  it("degrades gracefully to alternatives when the catalog is empty", () => {
    const turn = buildServicesCatalogTurn([], "en");
    expect(turn.cards).toBeUndefined();
    expect(turn.actions && turn.actions.length).toBeGreaterThan(0);
  });
});

/* ------------------------------------------------------------------ */
/* /api/concierge/track route                                          */
/* ------------------------------------------------------------------ */

const prismaMock = vi.hoisted(() => ({
  legalMatter: { findFirst: vi.fn() },
  appointment: { findFirst: vi.fn() },
  consultation: { findFirst: vi.fn() },
  lawyerProfile: { findUnique: vi.fn() },
  // The route re-checks the user's live state (verifySessionStrict). The test
  // user is an active, non-revoked CITIZEN with matching sessionVersion.
  user: {
    findUnique: vi.fn(async () => ({
      role: "CITIZEN",
      sessionVersion: 0,
      revokedAt: null,
      twoFactorEnabled: false,
    })),
  },
}));

const authMock = vi.hoisted(() => ({ verifySession: vi.fn() }));

vi.mock("@/lib/db", () => ({ prisma: prismaMock }));
vi.mock("@/lib/auth", () => ({ verifySession: authMock.verifySession }));
vi.mock("@/lib/rate-limit", () => ({
  enforceRateLimit: vi.fn(async () => null),
}));

import { POST } from "../src/app/api/concierge/track/route";
import { NextRequest } from "next/server";

function trackReq(body: unknown) {
  return new NextRequest("http://localhost:3000/api/concierge/track", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/concierge/track", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMock.verifySession.mockResolvedValue({ id: "user-1", role: "CITIZEN" });
    prismaMock.legalMatter.findFirst.mockResolvedValue(null);
    prismaMock.appointment.findFirst.mockResolvedValue(null);
    prismaMock.consultation.findFirst.mockResolvedValue(null);
  });

  it("rejects malformed references", async () => {
    const res = await POST(trackReq({ reference: "!!!" }));
    expect(res.status).toBe(400);
  });

  it("returns 401 auth_required when signed out", async () => {
    authMock.verifySession.mockResolvedValue(null);
    const res = await POST(trackReq({ reference: "cm5k2j9xq1ab2c3" }));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "auth_required" });
  });

  it("scopes matter lookups to the caller's own rows", async () => {
    prismaMock.legalMatter.findFirst.mockResolvedValue({
      id: "cm5k2j9xq1ab2c3",
      status: "lawyer_assigned",
      title: "نزاع عقد عمل",
      updatedAt: new Date("2026-12-01T10:00:00Z"),
      practiceArea: { nameAr: "قانون العمل", nameEn: "Labor" },
      lawyer: { user: { name: "أحمد المحامي" } },
    });
    const res = await POST(trackReq({ reference: "cm5k2j9xq1ab2c3" }));
    expect(res.status).toBe(200);
    const body = (await res.json()) as TrackResult;
    expect(body.kind).toBe("matter");
    const where = prismaMock.legalMatter.findFirst.mock.calls[0][0].where;
    expect(where.clientId).toBe("user-1");
  });

  it("finds appointments by PAY- payment reference", async () => {
    prismaMock.appointment.findFirst.mockResolvedValue({
      id: "appt-1",
      status: "CONFIRMED",
      startAt: new Date("2026-12-20T09:00:00Z"),
      paymentRef: "PAY-20261111-AB12CD",
      lawyer: { user: { name: "Adv. Smith" } },
    });
    const res = await POST(trackReq({ reference: "PAY-20261111-AB12CD" }));
    expect(res.status).toBe(200);
    const body = (await res.json()) as TrackResult;
    expect(body.kind).toBe("appointment");
    if (body.kind === "appointment") {
      expect(body.paymentRef).toBe("PAY-20261111-AB12CD");
      expect(body.lawyerName).toBe("Adv. Smith");
    }
  });

  it("returns not_found when nothing of the caller's matches", async () => {
    const res = await POST(trackReq({ reference: "cm5k2j9xq1ab2c3" }));
    expect(res.status).toBe(200);
    const body = (await res.json()) as TrackResult;
    expect(body.kind).toBe("not_found");
  });
});
