import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Regression guard: legal-gate acknowledgments must be server-provable.
 *
 * Before 2026-10, disclaimer acceptance lived ONLY in localStorage — the
 * /api/disclaimer-audit endpoint existed but nothing called it. The wiring
 * now lives in setDisclaimerAccepted() (single choke point covering both
 * the LegalEntryGate and DisclaimerAcceptButton).
 *
 * These are source-scan assertions (same style as admin-security.test.ts):
 * they pin the wiring, not runtime behavior.
 */

const disclaimerLib = readFileSync(
  join(process.cwd(), "src/lib/disclaimer.ts"),
  "utf8",
);
const auditRoute = readFileSync(
  join(process.cwd(), "src/app/api/disclaimer-audit/route.ts"),
  "utf8",
);
const gate = readFileSync(
  join(process.cwd(), "src/components/legal-entry-gate.tsx"),
  "utf8",
);
const acceptButton = readFileSync(
  join(process.cwd(), "src/components/disclaimer-accept-button.tsx"),
  "utf8",
);

describe("disclaimer audit wiring", () => {
  it("setDisclaimerAccepted() fires the audit POST (single choke point)", () => {
    const fn = disclaimerLib.slice(
      disclaimerLib.indexOf("export function setDisclaimerAccepted"),
    );
    expect(fn).toContain("auditDisclaimerAcceptance()");
  });

  it("the audit call POSTs to /api/disclaimer-audit with version, language and pagePath", () => {
    const fn = disclaimerLib.slice(
      disclaimerLib.indexOf("function auditDisclaimerAcceptance"),
    );
    expect(fn).toContain('"/api/disclaimer-audit"');
    expect(fn).toContain("disclaimerVersion: DISCLAIMER_VERSION");
    expect(fn).toContain("pagePath");
  });

  it("the audit call is fire-and-forget (never blocks or throws to the UI)", () => {
    const fn = disclaimerLib.slice(
      disclaimerLib.indexOf("function auditDisclaimerAcceptance"),
    );
    expect(fn).toMatch(/void fetch\(/);
    expect(fn).toContain(".catch(() => undefined)");
  });

  it("both acceptance surfaces go through setDisclaimerAccepted (no direct localStorage writes)", () => {
    for (const [name, src] of [
      ["legal-entry-gate", gate],
      ["disclaimer-accept-button", acceptButton],
    ] as const) {
      expect(src, name).toContain("setDisclaimerAccepted()");
      expect(src, name).not.toContain('localStorage.setItem');
    }
  });

  it("the endpoint persists the acknowledgment with compliance metadata", () => {
    expect(auditRoute).toContain("action: 'disclaimer.acknowledged'");
    expect(auditRoute).toContain("disclaimerVersion: body.disclaimerVersion");
    expect(auditRoute).toContain("reasonCode: 'legal_compliance'");
    expect(auditRoute).toContain("pagePath");
  });
});
