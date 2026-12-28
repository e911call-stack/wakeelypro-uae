// SEO topic landing pages (SEO phase 2).
//
// Guards:
// 1. Every questionSlug in every SEO topic exists in data/qa-content.ts.
// 2. Every guide/article/infographic slug exists in its data module.
// 3. relatedTopicSlugs are valid topic slugs (no dangling links).
// 3. No duplicate topic slugs (sitemap + getTopicBySlug uniqueness).
// 5. Arabic and English descriptions are both present and non-empty.

import { describe, expect, it } from "vitest";

import { QA_SEED } from "../data/qa-content";
import { SEO_TOPICS, getTopicBySlug } from "../src/lib/seo-topics";
import { GUIDES, getGuideBySlug } from "../src/lib/guides-data";
import { ARTICLES, getArticleBySlug } from "../src/lib/learn-data";
import { INFOGRAPHICS } from "../src/lib/infographics";

const qaSlugs = new Set(QA_SEED.map((q) => q.slug));
const guideSlugs = new Set(GUIDES.map((g) => g.slug));
const articleSlugs = new Set(ARTICLES.map((a) => a.slug));
const infographicSlugs = new Set(INFOGRAPHICS.map((i) => i.slug));
const topicSlugs = new Set(SEO_TOPICS.map((t) => t.slug));

describe("SEO topic landing pages (SEO phase 2)", () => {
  it("has a unique slug per topic", () => {
    expect(topicSlugs.size).toBe(SEO_TOPICS.length);
  });

  it("getTopicBySlug resolves every topic and nothing else", () => {
    for (const t of SEO_TOPICS) {
      expect(getTopicBySlug(t.slug)?.slug).toBe(t.slug);
    }
    expect(getTopicBySlug("nonexistent-topic-xyz")).toBeUndefined();
  });

  it("references only Q&A slugs that exist in qa-content.ts", () => {
    const missing: string[] = [];
    for (const t of SEO_TOPICS) {
      for (const s of t.questionSlugs) {
        if (!qaSlugs.has(s)) missing.push(`${t.slug} -> ${s}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("references only guide slugs that exist in guides-data.ts", () => {
    const missing: string[] = [];
    for (const t of SEO_TOPICS) {
      for (const s of t.guideSlugs) {
        if (!guideSlugs.has(s)) missing.push(`${t.slug} -> ${s}`);
        else expect(getGuideBySlug(s)).toBeDefined();
      }
    }
    expect(missing).toEqual([]);
  });

  it("references only article slugs that exist in learn-data.ts", () => {
    const missing: string[] = [];
    for (const t of SEO_TOPICS) {
      for (const s of t.articleSlugs) {
        if (!articleSlugs.has(s)) missing.push(`${t.slug} -> ${s}`);
        else expect(getArticleBySlug(s)).toBeDefined();
      }
    }
    expect(missing).toEqual([]);
  });

  it("references only infographic slugs that exist in infographics.ts", () => {
    const missing: string[] = [];
    for (const t of SEO_TOPICS) {
      for (const s of t.infographicSlugs) {
        if (!infographicSlugs.has(s)) missing.push(`${t.slug} -> ${s}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("has valid, non-self related topic links", () => {
    const bad: string[] = [];
    for (const t of SEO_TOPICS) {
      for (const r of t.relatedTopicSlugs) {
        if (!topicSlugs.has(r)) bad.push(`${t.slug} -> missing topic ${r}`);
        else if (r === t.slug) bad.push(`${t.slug} -> self-link`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("has complete Arabic and English SEO fields per topic", () => {
    for (const t of SEO_TOPICS) {
      expect(t.titleAr.trim().length).toBeGreaterThan(5);
      expect(t.titleEn.trim().length).toBeGreaterThan(5);
      expect(t.h1Ar.trim().length).toBeGreaterThan(5);
      expect(t.descriptionAr.trim().length).toBeGreaterThan(20);
      expect(t.descriptionEn.trim().length).toBeGreaterThan(20);
      expect(t.introAr.trim().length).toBeGreaterThan(50);
      expect(t.keywords.length).toBeGreaterThan(2);
      expect(t.keyPointsAr.length).toBeGreaterThan(2);
      expect(t.questionSlugs.length).toBeGreaterThan(0);
    }
  });
});