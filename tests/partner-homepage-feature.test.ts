import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PARTNER_ATTORNEYS, PARTNER_INTRO, getPartnerAttorney } from "@/lib/partner-attorneys";
import { PARTNER_ATTORNEYS_ENABLED } from "@/lib/compliance-flags";

const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

/**
 * UAE launch: the homepage partner banner and hero attorney slide from
 * the previous market are removed (no on-boarded firm). The homepage must
 * not reference them, and /partners is an onboarding page instead.
 */
describe("homepage partner feature (UAE launch: removed)", () => {
  it("homepage renders no partner banner section", () => {
    const homepage = read("src/app/page.tsx");
    expect(homepage).not.toContain("PartnerAttorneysSection");
    expect(homepage).not.toContain("Sejal");
  });

  it("hero slider has no attorney slide or deleted photo", () => {
    const hero = read("src/components/hero-slider.tsx");
    expect(hero).not.toContain("AttorneySlide");
    expect(hero).not.toContain("/partners/mohammad-aldabbas.jpg");
    expect(hero).not.toContain("SEJAL");
  });

  it("roster is empty and profiles are disabled", () => {
    expect(PARTNER_ATTORNEYS).toHaveLength(0);
    expect(getPartnerAttorney("hidaya-alobeli")).toBeUndefined();
    expect(PARTNER_ATTORNEYS_ENABLED).toBe(false);
  });

  it("intro copy is bilingual UAE onboarding text", () => {
    for (const field of [PARTNER_INTRO.eyebrow, PARTNER_INTRO.heading, PARTNER_INTRO.body]) {
      expect(field.ar.trim().length).toBeGreaterThan(0);
      expect(field.en.trim().length).toBeGreaterThan(0);
    }
    expect(PARTNER_INTRO.body.en).toContain("United Arab Emirates");
  });
});

describe("partners onboarding page", () => {
  it("is live (not gated off) and does not name a firm", () => {
    const page = read("src/app/partners/page.tsx");
    expect(page).toContain("PARTNER_INTRO");
    expect(page).not.toContain("Sejal");
    expect(page).not.toContain("notFound()");
  });

  it("slug page still builds the consultation title for future verified profiles", () => {
    const page = read("src/app/partners/[slug]/page.tsx");
    expect(page).toContain("استشارة مع المحامي ");
    expect(page).toContain("Consultation with Attorney ");
  });
});
