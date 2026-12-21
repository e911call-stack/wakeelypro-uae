import { describe, it, expect } from "vitest";
import { questionModerationWhere } from "@/lib/admin/question-moderation-filter";

/**
 * Regression: deleting a question on /admin/questions only marked it
 * "removed", and the "all" view kept showing it, so deletes looked broken.
 * The "all" view must exclude removed questions; the "removed" tab still lists them.
 */
describe("admin question review filter", () => {
  it("the 'all' view (no status) excludes removed questions", () => {
    expect(questionModerationWhere(undefined)).toEqual({ moderationStatus: { not: "removed" } });
    expect(questionModerationWhere("")).toEqual({ moderationStatus: { not: "removed" } });
  });

  it("the 'removed' tab lists only removed questions", () => {
    expect(questionModerationWhere("removed")).toEqual({ moderationStatus: "removed" });
  });

  it("other tabs filter by their own status", () => {
    expect(questionModerationWhere("ok")).toEqual({ moderationStatus: "ok" });
    expect(questionModerationWhere("flagged")).toEqual({ moderationStatus: "flagged" });
    expect(questionModerationWhere("pending_review")).toEqual({ moderationStatus: "pending_review" });
  });

  it("unknown status values fall back to the 'all' view", () => {
    expect(questionModerationWhere("bogus")).toEqual({ moderationStatus: { not: "removed" } });
  });
});
