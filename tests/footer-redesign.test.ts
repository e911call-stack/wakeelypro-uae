import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(f, "utf8");

describe("footer redesign: help-center layout from the approved screenshot", () => {
  const footer = read("src/components/site-footer.tsx");
  const i18n = read("src/lib/i18n.ts");

  it("renders the four-column structure: brand block, product, legal, contact", () => {
    expect(footer).toMatch(/md:grid-cols-12/);
    expect(footer).toMatch(/md:col-span-4/);
    expect(footer).toMatch(/md:col-span-3/);
    expect(footer).toMatch(/md:col-span-2/);
    expect(footer).toMatch(/t\.footer\.product/);
    expect(footer).toMatch(/t\.footer\.legal/);
    expect(footer).toMatch(/t\.footer\.contact/);
  });

  it("brand block shows the two-line description, accent dash and feature row", () => {
    expect(footer).toMatch(/t\.footer\.brandDesc1/);
    expect(footer).toMatch(/t\.footer\.brandDesc2/);
    expect(footer).toMatch(/bg-accent-500/);
    expect(footer).toMatch(/t\.footer\.features\.protection/);
    expect(footer).toMatch(/t\.footer\.features\.expertise/);
    expect(footer).toMatch(/t\.footer\.features\.speed/);
  });

  it("columns are separated by thin vertical dividers and titles carry a short dash", () => {
    expect(footer).toMatch(/md:border-s md:border-ink-200/);
    expect(footer).toMatch(/TitleDash/);
  });

  it("contact column has circular quick-action buttons, email row and made-in line", () => {
    expect(footer).toMatch(/rounded-full bg-brand-700/);
    expect(footer).toMatch(/support@wakeelypro\.ae/);
    expect(footer).toMatch(/t\.footer\.madeIn/);
  });

  it("bottom strip carries the legal-help CTA that straddles the divider", () => {
    expect(footer).toMatch(/t\.footer\.legalHelp/);
    expect(footer).toMatch(/href="\/questions"/);
    expect(footer).toMatch(/sm:-mt-8/);
    expect(footer).toMatch(/bg-brand-700/);
  });

  it("keeps the original color system (ink background, brand navy, teal accent)", () => {
    expect(footer).toMatch(/bg-ink-50\/60/);
    expect(footer).toMatch(/bg-brand-700/);
    expect(footer).toMatch(/bg-accent-500/);
    expect(footer).not.toMatch(/bg-\[#|text-\[#/);
  });

  it("i18n carries the new footer strings in both locales", () => {
    expect(i18n).toContain("brandDesc1: \"منصة رقمية متخصصة في الخدمات القانونية.\"");
    expect(i18n).toContain('brandDesc1: "A digital platform specialized in legal services."');
    expect(i18n).toContain('legalHelp: "المساعدة القانونية"');
    expect(i18n).toContain('legalHelp: "Legal Help"');
    expect(i18n).toContain('cancelSubscription: "إلغاء الاشتراك"');
    expect(i18n).toContain('aboutPlatform: "عن المنصة"');
  });

  it("does not invent contact details: no phone number and no social URLs", () => {
    expect(footer).not.toMatch(/\+966|9200\s?123|linkedin\.com|instagram\.com|youtube\.com|x\.com|twitter\.com|facebook\.com/i);
  });
});
