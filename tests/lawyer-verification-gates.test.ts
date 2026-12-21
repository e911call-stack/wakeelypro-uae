// Regression guards: an unverified lawyer must not be able to do any business
// with the platform. Only the profile (to finish the application) and the
// settings page stay open. If one of these checks is removed, this test fails.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), "utf8");

function walk(dir: string): string[] {
  return readdirSync(join(root, dir)).flatMap((name) => {
    // Normalise to forward slashes so the OPEN_TO_UNVERIFIED allowlist
    // matches on Windows (path.join produces backslashes there) too.
    const rel = join(dir, name).replaceAll("\\", "/");
    return statSync(join(root, rel)).isDirectory() ? walk(rel) : [rel];
  });
}

// Lawyer-only pages/routes that intentionally stay open to unverified lawyers.
const OPEN_TO_UNVERIFIED = new Set([
  "src/app/attorney/layout.tsx", // login gate for the whole area
  "src/app/attorney/profile/page.tsx", // finish the application
  "src/app/attorney/settings/page.tsx", // account settings
  "src/app/api/attorney/profile/route.ts", // save the application
]);

describe("unverified lawyers are blocked from business", () => {
  it("attorney pages use the verified guard unless they are open to unverified lawyers", () => {
    const pages = walk("src/app/attorney").filter((f) => f.endsWith("page.tsx"));
    const offenders = pages.filter(
      (f) => !OPEN_TO_UNVERIFIED.has(f) && /\brequireLawyer\(\)/.test(read(f)),
    );
    expect(offenders).toEqual([]);
  });

  it("attorney API routes use the verified guard unless they are open to unverified lawyers", () => {
    const routes = [...walk("src/app/api/attorney"), ...walk("src/app/api/lawyers")].filter((f) =>
      f.endsWith("route.ts"),
    );
    const offenders = routes.filter(
      (f) => !OPEN_TO_UNVERIFIED.has(f) && /\b(requireLawyer|guardLawyerApi)\(/.test(read(f)),
    );
    expect(offenders).toEqual([]);
  });

  it("public availability hides unverified lawyers", () => {
    expect(read("src/app/api/lawyers/[id]/availability/route.ts")).toMatch(/!lawyer\.verified/);
  });

  it("legal Q&A answers and matter assignment refuse unverified lawyers", () => {
    expect(read("src/app/api/legal/questions/[id]/answers/route.ts")).toContain('"lawyer_not_verified"');
    expect(read("src/app/api/legal/questions/[id]/convert/route.ts")).toContain('"lawyer_not_verified"');
    expect(read("src/app/api/legal/matters/[id]/route.ts")).toContain('"lawyer_not_verified"');
  });

  it("documents, consultations and matters for lawyers require verification", () => {
    expect(read("src/app/api/matters/[id]/documents/[docId]/download/route.ts")).toMatch(/profile\.verified/);
    expect(read("src/app/api/consultations/[id]/route.ts")).toMatch(/profile\?\.verified/);
    expect(read("src/app/api/legal/matters/route.ts")).toContain("isLawyerVerified");
    expect(read("src/app/api/leads/[id]/route.ts")).toMatch(/!lawyerProfile\.verified/);
  });
});
