import { describe, it, expect } from "vitest";
import { decideAnalysisAccess } from "../src/lib/analysis-access-rules";

/**
 * The single rule for "who may read a saved analysis". Used by both
 * /api/analyses/[id] and the /analyses/[id] page.
 */
describe("decideAnalysisAccess", () => {
  const OWNER = "user_owner";
  const OTHER = "user_other";

  it("lets the owner read their own analysis", () => {
    expect(
      decideAnalysisAccess({ userId: OWNER, role: "CITIZEN", ownerId: OWNER, isAssignedLawyer: false }),
    ).toBe(true);
  });

  it("blocks a different citizen", () => {
    expect(
      decideAnalysisAccess({ userId: OTHER, role: "CITIZEN", ownerId: OWNER, isAssignedLawyer: false }),
    ).toBe(false);
  });

  it("lets an admin read any analysis", () => {
    expect(
      decideAnalysisAccess({ userId: OTHER, role: "ADMIN", ownerId: OWNER, isAssignedLawyer: false }),
    ).toBe(true);
  });

  it("lets a lawyer read only when assigned", () => {
    expect(
      decideAnalysisAccess({ userId: OTHER, role: "LAWYER", ownerId: OWNER, isAssignedLawyer: true }),
    ).toBe(true);
  });

  it("blocks a lawyer who is NOT assigned (the old any-lawyer leak)", () => {
    expect(
      decideAnalysisAccess({ userId: OTHER, role: "LAWYER", ownerId: OWNER, isAssignedLawyer: false }),
    ).toBe(false);
  });

  it("ignores the assigned flag for non-lawyers", () => {
    expect(
      decideAnalysisAccess({ userId: OTHER, role: "CITIZEN", ownerId: OWNER, isAssignedLawyer: true }),
    ).toBe(false);
  });

  it("denies everyone but admins when the analysis has no owner", () => {
    expect(
      decideAnalysisAccess({ userId: OTHER, role: "CITIZEN", ownerId: null, isAssignedLawyer: false }),
    ).toBe(false);
    expect(
      decideAnalysisAccess({ userId: "", role: "CITIZEN", ownerId: "", isAssignedLawyer: false }),
    ).toBe(false);
    expect(
      decideAnalysisAccess({ userId: OTHER, role: "ADMIN", ownerId: null, isAssignedLawyer: false }),
    ).toBe(true);
  });
});
