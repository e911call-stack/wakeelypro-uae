import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

describe("hero slider attorney slide (UAE launch: removed)", () => {
  const tsx = read("src/components/hero-slider.tsx");

  it("has no attorney slide, no named-firm branding, and no deleted photo", () => {
    expect(tsx).not.toContain("AttorneySlide");
    expect(tsx).not.toContain("ATTORNEY_SLIDE");
    expect(tsx).not.toContain("SEJAL");
    expect(tsx).not.toContain("/partners/mohammad-aldabbas.jpg");
    expect(tsx).not.toContain("/partners/mohammad-aldabbas");
    expect(tsx).not.toContain("/hero/attorney-portrait.jpg");
  });

  it("runs on the base slides only", () => {
    expect(tsx).toContain("const slides = BASE_SLIDES;");
    expect(tsx).not.toContain("PARTNER_ATTORNEYS_ENABLED");
  });

  it("does not use 'legal supervision' wording or the training list", () => {
    expect(tsx).not.toContain("supervision");
    expect(tsx).not.toContain("إشراف");
    expect(tsx).not.toContain("دورات");
  });
});

describe("request-service page", () => {
  const page = read("src/app/request-service/page.tsx");

  it("never shows a dead-end 'choose a service' message instead of the form", () => {
    expect(page).not.toContain("اختر خدمة من صفحة الخدمات أولاً");
    expect(page).not.toContain("Choose a service from the services page first");
  });

  it("falls back to a general request title and reference when none are given", () => {
    expect(page).toContain("طلب استشارة قانونية عامة");
    expect(page).toContain('|| "general"');
  });
});

describe("partner consultation button", () => {
  const profile = read("src/app/partners/[slug]/page.tsx");
  const css = read("src/components/partners/consult-cta.css");

  it("uses the prominent ConsultCta component", () => {
    expect(profile).toContain("ConsultCta");
    expect(profile).toContain("requestHref");
  });

  it("animates, and turns the animation off for reduced motion", () => {
    expect(css).toContain("@keyframes consult-cta-pulse");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
  });
});
