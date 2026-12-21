import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requirePermission, revokeUserSessions } from "@/lib/session-server";
import { audit } from "@/lib/audit";
import { handleApiError } from "@/lib/api-error";
import { checkRateLimitAsync } from "@/lib/rate-limit";

export const runtime = "nodejs";

/**
 * POST /api/admin/users/[id]/revoke-sessions
 *
 * Force-logs-out a user by setting revokedAt + bumping sessionVersion.
 * Useful when you suspect a compromised account or want to force a re-login
 * without fully suspending the user (though this implementation sets
 * revokedAt too — the user will need to log in again via email OTP).
 *
 * Unlike suspend, this doesn't block future logins — the user can immediately
 * request a new OTP and log back in. It just kills all current sessions.
 */
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { session } = await requirePermission("users:suspend");
    const { id: targetUserId } = await params;

    const rl = await checkRateLimitAsync(`admin_revoke:${session.id}`, { perMinute: 20, perHour: 100 });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "rate_limited", retryAfter: rl.retryAfter },
        { status: 429, headers: { "Retry-After": String(rl.retryAfter ?? 60) } },
      );
    }

    const target = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, name: true },
    });
    if (!target) return NextResponse.json({ error: "not_found" }, { status: 404 });

    // revokeUserSessions sets revokedAt + bumps sessionVersion.
    // The user will need to log in again via email OTP (which clears revokedAt).
    await revokeUserSessions(targetUserId);

    await audit("user.sessions_revoked", "User", targetUserId, {
      actorId: session.id,
      ok: true,
      reasonCode: "admin_revoke_sessions",
      metadata: { targetName: target.name },
    });

    return NextResponse.json({
      ok: true,
      message: `All sessions for ${target.name} revoked. They'll need to log in again.`,
    });
  } catch (e) {
    return handleApiError("admin:user-revoke-sessions", e);
  }
}
