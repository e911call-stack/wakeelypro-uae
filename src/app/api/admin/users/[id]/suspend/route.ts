import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission, bumpSessionVersion } from "@/lib/session-server";
import { audit } from "@/lib/audit";
import { handleApiError } from "@/lib/api-error";
import { checkRateLimitAsync } from "@/lib/rate-limit";

export const runtime = "nodejs";

const Schema = z.object({
  reason: z.string().min(3).max(500),
});

/**
 * POST /api/admin/users/[id]/suspend
 *
 * Suspends a user by setting revokedAt = now() and bumping sessionVersion.
 * This immediately invalidates all their outstanding JWTs — they can't
 * access the platform until an admin reactivates them.
 *
 * The reason is required + audited. Never suspend without a documented reason.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { session } = await requirePermission("users:suspend");
    const { id: targetUserId } = await params;

    const rl = await checkRateLimitAsync(`admin_suspend:${session.id}`, { perMinute: 20, perHour: 100 });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "rate_limited", retryAfter: rl.retryAfter },
        { status: 429, headers: { "Retry-After": String(rl.retryAfter ?? 60) } },
      );
    }

    const body = await req.json();
    const parsed = Schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "invalid_request", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    // Don't allow suspending yourself or other admins.
    if (targetUserId === session.id) {
      return NextResponse.json({ error: "cannot_suspend_self" }, { status: 400 });
    }

    const target = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, role: true, revokedAt: true, name: true },
    });
    if (!target) return NextResponse.json({ error: "not_found" }, { status: 404 });
    if (target.role === "ADMIN") {
      return NextResponse.json({ error: "cannot_suspend_admin" }, { status: 400 });
    }
    if (target.revokedAt) {
      return NextResponse.json({ error: "already_done", message: "Already suspended" }, { status: 409 });
    }

    await prisma.user.update({
      where: { id: targetUserId },
      data: { revokedAt: new Date() },
    });
    await bumpSessionVersion(targetUserId);

    await audit("user.suspended", "User", targetUserId, {
      actorId: session.id,
      ok: true,
      reasonCode: "admin_suspend",
      before: { revokedAt: null },
      after: { revokedAt: new Date().toISOString() },
      metadata: { reason: parsed.data.reason, targetName: target.name },
    });

    return NextResponse.json({
      ok: true,
      message: `User ${target.name} suspended. All sessions revoked.`,
    });
  } catch (e) {
    return handleApiError("admin:user-suspend", e);
  }
}
