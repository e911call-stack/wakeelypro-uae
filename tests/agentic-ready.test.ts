// tests/agentic-ready.test.ts
// Regression guards for agentic discovery + SEO surfaces:
//   - canonical production domain is uae.wakeelypro.com
//   - /llms.txt, /llms-full.txt and the read-only public Q&A feed bypass the
//     verified-email site gate (AI agents and answer engines have no session)
//   - robots.txt explicitly allows AI crawlers while keeping private routes blocked
//   - QAPage JSON-LD carries canonical URL, language and dates
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { SignJWT } from "jose";

const REAL_SECRET = "real-production-secret-value-32-chars-min!!";
const savedEnv = { ...process.env };

beforeEach(() => {
  vi.resetModules();
  (process.env as Record<string, string | undefined>).NODE_ENV = "production";
  process.env.JWT_SECRET = REAL_SECRET;
  delete process.env.NEXT_PUBLIC_SITE_URL;
  delete process.env.NEXT_PHASE;
  delete process.env.VERCEL_ENV;
});

afterEach(() => {
  process.env = { ...savedEnv };
});

describe("agentic-ready canonical domain", () => {
  it("defaults to https://uae.wakeelypro.com when NEXT_PUBLIC_SITE_URL is unset", async () => {
    const { SITE_URL } = await import("../src/lib/site-url");
    expect(SITE_URL).toBe("https://uae.wakeelypro.com");
  });
});

describe("agentic discovery allowlist", () => {
  it.each([
    "https://uae.wakeelypro.com/llms.txt",
    "https://uae.wakeelypro.com/llms-full.txt",
    "https://uae.wakeelypro.com/api/public/questions",
    "https://uae.wakeelypro.com/sitemap.xml",
    "https://uae.wakeelypro.com/questions/qa-uae-musataha-holder-obligations",
  ])("%s passes the site gate without a session", async (url) => {
    const { NextRequest } = await import("next/server");
    const { middleware } = await import("../src/middleware");
    const res = await middleware(new NextRequest(url));
    expect(res.headers.get("location")).toBeNull();
    expect(res.status).toBe(200);
  });

  it("llms.txt serves a discovery manifest with the canonical site and public feed", async () => {
    const { GET } = await import("../src/app/llms.txt/route");
    const res = GET();
    const text = await res.text();
    expect(res.headers.get("content-type")).toContain("text/plain");
    expect(text).toContain("# WakeelyPro UAE");
    expect(text).toContain("https://uae.wakeelypro.com/questions");
    expect(text).toContain("https://uae.wakeelypro.com/api/public/questions");
    expect(text.toLowerCase()).toContain("not a law firm");
  });
});

describe("agentic crawler policy", () => {
  it("allows AI crawlers on public content and disallows private routes", async () => {
    const { default: robotsFn } = await import("../src/app/robots");
    const robots = robotsFn();
    expect(robots.sitemap).toBe("https://uae.wakeelypro.com/sitemap.xml");
    const rules = Array.isArray(robots.rules) ? robots.rules : [robots.rules];
    const bots = rules.filter((r: any) => r.userAgent !== "*");
    expect(bots.length).toBeGreaterThanOrEqual(5);
    for (const bot of bots) {
      const allow = bot.allow as string[];
      const disallow = bot.disallow as string[];
      expect(allow).toContain("/questions");
      expect(allow).toContain("/llms.txt");
      expect(allow).toContain("/api/public/questions");
      expect(disallow).toContain("/api/");
      expect(disallow).toContain("/admin/");
      expect(disallow).toContain("/app/");
    }
  });
});

describe("QAPage structured data", () => {
  it("includes canonical URL, language, dates and answers", async () => {
    const { buildQuestionJsonLd } = await import("../src/lib/legal/qa");
    const ld: any = buildQuestionJsonLd({
      title: "سؤال تجريبي",
      body: "نص السؤال",
      slug: "qa-uae-sample",
      answers: [
        { body: "الإجابة الأولى", authorName: "WakeelyPro", upvoteCount: 0 },
        { body: "الإجابة الثانية", authorName: "WakeelyPro", upvoteCount: 1 },
      ],
      siteUrl: "https://uae.wakeelypro.com",
      dateCreated: "2026-01-01T00:00:00.000Z",
      dateModified: "2026-01-02T00:00:00.000Z",
    });
    expect(ld["@type"]).toBe("QAPage");
    expect(ld["@id"]).toBe("https://uae.wakeelypro.com/questions/qa-uae-sample");
    expect(ld.inLanguage).toBe("ar");
    expect(ld.mainEntity.acceptedAnswer.text).toBe("الإجابة الأولى");
    expect(ld.mainEntity.suggestedAnswer).toHaveLength(1);
  });
});
