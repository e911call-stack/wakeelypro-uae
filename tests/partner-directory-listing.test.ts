import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

/**
 * UAE launch: the previous market's partner cards block is removed from
 * the lawyers directory (no on-boarded firm, empty roster). The directory
 * itself (DB-backed, verified lawyers only) is unaffected.
 */
describe("lawyers directory without partner cards (UAE launch)", () => {
  const page = read("src/app/lawyers/page.tsx");

  it("does not render a partner attorneys block", () => {
    expect(page).not.toContain("PartnerDirectoryCards");
    expect(page).not.toContain("partner-directory-cards");
  });

  it("does not reference the previous firm's attorneys anywhere in the directory page", () => {
    expect(page).not.toContain("Sejal");
    expect(page).not.toContain("hidaya-alobeli");
    expect(page).not.toContain("mohammad-aldabbas");
  });
});
