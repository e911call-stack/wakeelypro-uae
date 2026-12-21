import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PARTNER_ATTORNEYS, getPartnerAttorney } from "../src/lib/partner-attorneys";
import { PARTNER_ATTORNEYS_ENABLED } from "../src/lib/compliance-flags";

/**
 * UAE launch state: no partner firm is on boarded or licence-verified yet,
 * so the roster is empty and profile pages stay disabled. Profiles may
 * only be added after licence verification + written consent (see the
 * header of src/lib/partner-attorneys.ts). These tests pin that state so
 * a profile cannot slip in unverified.
 */
describe("partner attorney profiles (UAE launch: none published)", () => {
  it("publishes no attorneys yet", () => {
    expect(PARTNER_ATTORNEYS).toHaveLength(0);
    expect(getPartnerAttorney("any-slug")).toBeUndefined();
  });

  it("keeps the public profiles flag OFF until a verified roster exists", () => {
    expect(PARTNER_ATTORNEYS_ENABLED).toBe(false);
  });

  it("contains no named firm or attorney from the previous market", () => {
    const src = readFileSync(path.join(__dirname, "..", "src/lib/partner-attorneys.ts"), "utf8");
    expect(src).not.toContain("Sejal");
    expect(src).not.toContain("سجال");
    expect(src).not.toContain("hidaya-alobeli");
    expect(src).not.toContain("mohammad-aldabbas");
  });
});
