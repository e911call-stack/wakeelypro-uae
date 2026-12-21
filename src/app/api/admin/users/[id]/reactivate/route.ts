import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission, bumpSessionVersion } from "@/lib/session-server";
import { audit } from "@/lib/audit";
import { handleApiError } from "@/lib/api-error";
import { checkRateLimitAsync } from "@/lib/rate-limit";

export const runtime = "nodejs";

const Schema = z.object({
  reason: z.string().min(3).max(500).optional(),
});

/**
 * POST /api/admin/users/[id]/reactivate
 *
 * Clears revokedAt + bumps sessionVersion. The user can log in again via
 * email OTP. (They'll need to request a new code — old JWTs stay invalid
 * because sessionVersion was bumped on suspension.)
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { session } = await requirePermission("users:suspend");
    const { id: targetUserId } = await params;

    const rl = await checkRateLimitAsync(`admin_reactivate:${session.id}`, { perMinute: 20, perHour: 100 });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "rate_limited", retryAfter: rl.retryAfter },
        { status: 429, headers: { "Retry-After": String(rl.retryAfter ?? 60) } },
      );
    }

    const body = await req.json().catch(() => ({}));
    const parsed = Schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_request" }, { status: 400 });
    }

    const target = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, revokedAt: true, name: true },
    });
    if (!target) return NextResponse.json({ error: "not_found" }, { status: 404 });
    if (!target.revokedAt) {
      return NextResponse.json({ error: "already_done", message: "User is not suspended" }, { status: 409 });
    }

    await prisma.user.update({
      where: { id: targetUserId },
      data: { revokedAt: null },
    });
    await bumpSessionVersion(targetUserId);

    await audit("user.reactivated", "User", targetUserId, {
      actorId: session.id,
      ok: true,
      reasonCode: "admin_reactivate",
      before: { revokedAt: target.revokedAt.toISOString() },
      after: { revokedAt: null },
      metadata: { reason: parsed.data.reason, targetName: target.name },
    });

    return NextResponse.json({
      ok: true,
      message: `User ${target.name} reactivated. They can log in again via email OTP.`,
    });
  } catch (e) {
    return handleApiError("admin:user-reactivate", e);
  }
}
