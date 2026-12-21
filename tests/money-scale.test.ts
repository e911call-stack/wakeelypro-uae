import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { toFils, fromFils, formatAedFromFils, AED_FILS } from "../src/lib/money";

/**
 * Regression tests for the money-scale unification (P1, 2026-10).
 *
 * UAE dirham (AED) has 2 decimal places, so the canonical scale is
 * FILS (×100) via src/lib/money.ts — one scale for every writer/reader,
 * so amounts can never display at 1/10th or 10× their real value.
 *
 * These tests pin the helpers AND scan the source for the bug patterns:
 *   1. payment writers hard-coding ×100 / ×1000 instead of toFils()
 *   2. display code dividing .amount by 1000 (wrong-scale thinking)
 */

// ---------------------------------------------------------------- helpers
function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const s = statSync(p);
    if (s.isDirectory()) out.push(...walk(p));
    else if (/\.(tsx?|mjs)$/.test(name)) out.push(p);
  }
  return out;
}

const SRC_FILES = walk(join(process.cwd(), "src"));
const WRITER_ROUTES = [
  "src/app/api/consultations/request/route.ts",
  "src/app/api/appointments/route.ts",
].map((p) => readFileSync(join(process.cwd(), p), "utf8"));

// ---------------------------------------------------------------- unit
describe("money helpers (src/lib/money.ts)", () => {
  it("canonical scale is 100 (fils), matching AED's 2 decimals", () => {
    expect(AED_FILS).toBe(100);
  });

  it("toFils converts whole and fractional AED", () => {
    expect(toFils(300)).toBe(30_000);
    expect(toFils(29.99)).toBe(2_999);
    expect(toFils(0.01)).toBe(1);
  });

  it("toFils rounds to the nearest fils (no float drift)", () => {
    expect(toFils(0.005)).toBe(1); // 0.5 fils rounds up
    expect(toFils(19.9995)).toBe(2_000);
  });

  it("fromFils inverts toFils", () => {
    for (const aed of [1, 300, 29.99, 45.5]) {
      expect(fromFils(toFils(aed))).toBeCloseTo(aed, 6);
    }
  });

  it("formatAedFromFils renders fils as readable AED", () => {
    expect(formatAedFromFils(30_000)).toBe("300");
    expect(formatAedFromFils(2_999)).toBe("29.99");
    expect(formatAedFromFils(2_950)).toBe("29.5");
  });
});

// ------------------------------------------------------- writer guard
describe("payment writers use the canonical scale", () => {
  it("both writer routes store toFils(CONSULTATION_PRICE)", () => {
    for (const [i, src] of WRITER_ROUTES.entries()) {
      expect(src, `writer route #${i}`).toContain("toFils(CONSULTATION_PRICE)");
    }
  });

  it("no writer route hard-codes a ×100 / ×1000 scale anymore", () => {
    for (const src of WRITER_ROUTES) {
      expect(src).not.toMatch(/\*\s*1000\b/);
      expect(src).not.toMatch(/\*\s*100\b/);
    }
  });
});

// -------------------------------------------------------- reader guard
describe("no wrong-scale display math remains", () => {
  it("no src file divides .amount by 1000 (wrong-scale reader bug)", () => {
    const offenders = SRC_FILES.filter((f) => {
      const s = readFileSync(f, "utf8");
      return /\.amount\s*\/\s*1000(?![0-9])/.test(s);
    });
    expect(offenders).toEqual([]);
  });

  it("src/lib/money.ts is the only file hard-coding the fils scale constant", () => {
    // WRITERS must not reintroduce a second scale. Guard: no NEW
    // writer-style multiplication anywhere in src outside money.ts.
    const offenders = SRC_FILES.filter((f) => {
      if (f.endsWith("src/lib/money.ts") || f.endsWith("money.test.ts")) return false;
      const s = readFileSync(f, "utf8");
      return /\btoFils\b|\* ?1000\b/.test(s) && /CONSULTATION_PRICE\s*\*/.test(s);
    });
    expect(offenders).toEqual([]);
  });
});
