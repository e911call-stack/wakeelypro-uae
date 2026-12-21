/**
 * Admin question-review list filter.
 *
 * "الكل" (all) must NOT show questions the admin deleted (moderationStatus
 * "removed"): deletion is a soft delete kept for the audit trail, and before
 * this rule the deleted cards stayed on screen, so deleting looked broken.
 * Removed questions are only listed under the explicit "removed" tab.
 *
 * Pure helper (no Prisma import) so both the admin page and the admin list
 * API use the same rule and it can be unit-tested.
 */
/** Same values as Prisma's ModerationStatus enum (kept local so this file has no Prisma dependency). */
type ModerationStatus = "ok" | "pending_review" | "flagged" | "removed";

export const MODERATION_FILTER_STATUSES = ["pending_review", "flagged", "ok", "removed"] as const;

export function questionModerationWhere(
  status: string | null | undefined,
): { moderationStatus: ModerationStatus | { not: ModerationStatus } } {
  if (status && (MODERATION_FILTER_STATUSES as readonly string[]).includes(status)) {
    return { moderationStatus: status as ModerationStatus };
  }
  return { moderationStatus: { not: "removed" } };
}
