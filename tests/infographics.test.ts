import { describe, it, expect } from "vitest";
import {
  INFOGRAPHIC_CATEGORIES,
  INFOGRAPHICS,
  TOPICS,
  topicKeysOf,
} from "../src/lib/infographics";

/**
 * Smoke-test the Easy Law infographic dataset.
 * Verifies unique slugs, valid image references, and consistent categories.
 */
describe("infographics", () => {
  it("exports a non-empty dataset", () => {
    expect(INFOGRAPHICS.length).toBeGreaterThan(0);
  });

  it("has unique slugs", () => {
    const slugs = INFOGRAPHICS.map((item) => item.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("references existing public assets", () => {
    for (const item of INFOGRAPHICS) {
      expect(item.image).toMatch(/^\/infographics\/.+\.(webp|svg)$/);
    }
  });

  it("uses known categories and accents", () => {
    const categoryKeys = new Set(INFOGRAPHIC_CATEGORIES.map((c) => c.key));
    const accents = new Set(["blue", "teal", "gold", "violet"]);
    for (const item of INFOGRAPHICS) {
      expect(categoryKeys.has(item.category)).toBe(true);
      expect(accents.has(item.accent)).toBe(true);
    }
  });

  it("every item has bilingual, non-empty topics", () => {
    for (const item of INFOGRAPHICS) {
      expect(item.topics.length).toBeGreaterThan(0);
      for (const topic of item.topics) {
        expect(topic.ar.length).toBeGreaterThan(0);
        expect(topic.en.length).toBeGreaterThan(0);
      }
    }
  });

  it("exposes a non-empty topic taxonomy and maps every item into it", () => {
    expect(TOPICS.length).toBeGreaterThan(0);
    for (const item of INFOGRAPHICS) {
      const keys = topicKeysOf(item);
      expect(keys.length).toBeGreaterThan(0);
      for (const key of keys) {
        expect(TOPICS.some((t) => t.key === key)).toBe(true);
      }
    }
  });

  it("does not force items onto destructively-cropped '-9x16' assets", () => {
    // The viewer renders every image with object-contain inside a unified
    // aspect-[9/16] frame (letterboxed), so items should point at their
    // native, uncropped source file rather than a center-cropped variant
    // that loses content off the edges.
    for (const item of INFOGRAPHICS) {
      expect(item.image).not.toMatch(/-9x16\.webp$/);
    }
  });
});