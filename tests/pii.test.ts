import { describe, it, expect } from "vitest";
import { detectPii } from "../src/lib/legal/pii";

/**
 * PII detection tests — verifies the regex patterns that scrub citizen PII
 * before document content is sent to Google Gemini.
 */

describe("detectPii", () => {
  it("detects UAE mobile numbers", () => {
    const r = detectPii("Call me at +971599123456 after 6pm");
    expect(r.hasPii).toBe(true);
    expect(r.sanitized).not.toContain("+971599123456");
  });

  it("detects email addresses", () => {
    const r = detectPii("Email: ahmad@example.com for details");
    expect(r.hasPii).toBe(true);
    expect(r.sanitized).not.toContain("ahmad@example.com");
  });

  it("detects UAE IBANs", () => {
    const r = detectPii("Transfer to AE07 0331 2345 6789 0123 456");
    expect(r.hasPii).toBe(true);
    expect(r.sanitized).not.toContain("AE07");
  });

  it("detects Emirates IDs", () => {
    const r = detectPii("Emirates ID: 784-2024-1234567-1");
    expect(r.hasPii).toBe(true);
    expect(r.sanitized).not.toContain("784-2024-1234567-1");
    expect(r.detections.some((d) => d.kind === "emirates_id")).toBe(true);
  });

  it("detects 10-12 digit national IDs", () => {
    const r = detectPii("National ID: 9991234567");
    expect(r.hasPii).toBe(true);
    expect(r.sanitized).not.toContain("9991234567");
  });

  it("detects passport numbers in passport:XXX format", () => {
    const r = detectPii("passport: AB1234567");
    expect(r.hasPii).toBe(true);
  });

  it("preserves non-PII text unchanged", () => {
    const text = "This is a normal rental contract with no PII.";
    const r = detectPii(text);
    expect(r.hasPii).toBe(false);
    expect(r.sanitized).toBe(text);
  });

  it("handles empty input", () => {
    const r = detectPii("");
    expect(r.hasPii).toBe(false);
    expect(r.sanitized).toBe("");
  });

  it("detects multiple PII kinds in one text", () => {
    const r = detectPii("Reach me at +971598765432 or ahmad.ali@example.com. My ID is 9876543210.");
    expect(r.hasPii).toBe(true);
    expect(r.sanitized).not.toContain("+971598765432");
    expect(r.sanitized).not.toContain("ahmad.ali@example.com");
    expect(r.sanitized).not.toContain("9876543210");
  });
});
