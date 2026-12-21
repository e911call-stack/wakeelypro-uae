/**
 * Matter workflow step status transitions.
 *
 * Previously the PATCH step route accepted any status jump (e.g.
 * pending → completed without doing the work, or completed → pending
 * silently erasing a finished step). These are the allowed transitions.
 * Reopening a finished step is still possible, but only back to active
 * work (in_progress / pending), never directly to another terminal state.
 * Same-status updates (e.g. notes-only edits) are allowed.
 */

export type MatterStepStatus =
  | "pending"
  | "in_progress"
  | "blocked"
  | "completed"
  | "skipped"
  | "failed";

export const ALLOWED_STEP_TRANSITIONS: Record<MatterStepStatus, readonly MatterStepStatus[]> = {
  pending: ["in_progress", "blocked", "skipped", "failed"],
  in_progress: ["pending", "blocked", "completed", "skipped", "failed"],
  blocked: ["pending", "in_progress", "skipped", "failed"],
  completed: ["pending", "in_progress"],
  skipped: ["pending", "in_progress"],
  failed: ["pending", "in_progress"],
};

export function isAllowedStepTransition(
  from: MatterStepStatus,
  to: MatterStepStatus,
): boolean {
  if (from === to) return true;
  return ALLOWED_STEP_TRANSITIONS[from]?.includes(to) ?? false;
}
