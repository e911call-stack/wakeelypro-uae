import { describe, expect, it } from "vitest";
import {
  caseOptions,
  formatAnalysis,
  formatSummary,
  isCaseTrigger,
  matchCategory,
  parseEditCommand,
} from "@/components/concierge/case-check-ui";
import { initialCaseState, chooseCategory, type CaseState } from "@/lib/case-check/flow";
import type { CaseAnalysis } from "@/lib/case-check/analyze";

describe("case check panel helpers", () => {
  it("recognises the start phrases in Arabic and English", () => {
    expect(isCaseTrigger("افحص قضيتي")).toBe(true);
    expect(isCaseTrigger("Check my case")).toBe(true);
    expect(isCaseTrigger("ما هي مدة الإشعار؟")).toBe(false);
  });

  it("maps a typed category name to a category", () => {
    expect(matchCategory("tenancy")).toBe("tenancy");
    expect(matchCategory("مشكلة مع المالك في الإيجار")).toBe("tenancy");
    expect(matchCategory("اشتريت جهازاً معيباً من البائع")).toBe("consumer");
    expect(matchCategory("فصلني صاحب العمل")).toBe("employment");
    expect(matchCategory("hello")).toBeNull();
  });

  it("shows only the category buttons and cancel at the start", () => {
    const opts = caseOptions(initialCaseState());
    expect(opts.filter((o) => o.action.type === "category")).toHaveLength(3);
    expect(opts.some((o) => o.action.type === "cancel")).toBe(true);
    expect(caseOptions(null)).toEqual([]);
  });

  it("offers confirm, not analyse, while reviewing the summary", () => {
    const summary: CaseState = { ...chooseCategory(initialCaseState(), "consumer"), stage: "summary" };
    const types = caseOptions(summary).map((o) => o.action.type);
    expect(types).toContain("confirm");
    expect(types).not.toContain("analyze");
  });

  it("reads an edit command like '2: new answer'", () => {
    expect(parseEditCommand("2: 1500 درهم")).toEqual({ index: 2, value: "1500 درهم" });
    expect(parseEditCommand("3 - paid on 5 May")).toEqual({ index: 3, value: "paid on 5 May" });
    expect(parseEditCommand("just some text")).toBeNull();
    expect(parseEditCommand("0: nope")).toBeNull();
  });

  it("numbers the summary so the user can point at an item", () => {
    const text = formatSummary([{ label: "Q1", value: "A1" }, { label: "Q2", value: "" }], "en");
    expect(text).toContain("1. Q1");
    expect(text).toContain("2. Q2");
  });

  it("never shows an analysis without a source line for each issue", () => {
    const analysis: CaseAnalysis = {
      status: "ok",
      droppedCount: 1,
      gaps: ["payslips"],
      sources: [],
      issues: [
        {
          statement: "possible unpaid wages",
          citations: [{ lawName: "قانون العمل الإماراتي", articleNumber: "المادة 32", status: "in_force" }],
          confidence: "low",
          missingEvidence: [],
          needsStatusCheck: false,
        },
      ],
    };
    const text = formatAnalysis(analysis, "en");
    expect(text).toContain("possible unpaid wages");
    expect(text).toContain("Source: قانون العمل الإماراتي، المادة 32");
    expect(text).toContain("left out 1");
    expect(text).toContain("not legal advice");
  });

  it("says plainly when no verified source exists instead of guessing", () => {
    const text = formatAnalysis(
      { status: "no_sources", issues: [], droppedCount: 0, gaps: [], sources: [] },
      "en",
    );
    expect(text).toContain("could not find a verified legal text");
    expect(text).not.toMatch(/Article|المادة/);
  });
});

describe("client bundle safety", () => {
  it("the panel helper never imports the server-only analysis module at runtime", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("src/components/concierge/case-check-ui.ts", "utf8");
    const runtimeImports = src.split("\n").filter((l) => /^import\s/.test(l) && !/^import type\s/.test(l));
    expect(runtimeImports.join("\n")).not.toMatch(/case-check\/analyze/);
    expect(src).not.toMatch(/import\s+["']server-only["']/);
  });
});
