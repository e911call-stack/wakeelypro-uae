import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/session-server";
import { audit } from "@/lib/audit";
import { handleApiError } from "@/lib/api-error";
import { checkRateLimitAsync } from "@/lib/rate-limit";

export const runtime = "nodejs";

/**
 * DELETE /api/admin/reviews/[id]
 *
 * Deletes a lawyer review. This is a destructive action — the review is
 * permanently removed. Use this only for reviews that violate policy
 * (spam, abuse, fake). For legitimate negative reviews, consider hiding
 * instead (not yet implemented — Phase 11+ enhancement).
 *
 * The delete is audited with the full review content in the audit log's
 * `before` field, so the historical record is preserved even after deletion.
 */
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { session } = await requirePermission("moderation:write");
    const { id } = await params;

    const rl = await checkRateLimitAsync(`admin_delete_review:${session.id}`, { perMinute: 10, perHour: 50 });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "rate_limited", retryAfter: rl.retryAfter },
        { status: 429, headers: { "Retry-After": String(rl.retryAfter ?? 60) } },
      );
    }

    const review = await prisma.review.findUnique({
      where: { id },
      select: { id: true, rating: true, comment: true, userId: true, lawyerId: true, createdAt: true },
    });
    if (!review) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    await prisma.review.delete({ where: { id } });

    await audit("review.deleted", "Review", id, {
      actorId: session.id,
      ok: true,
      reasonCode: "admin_delete_review",
      before: {
        rating: review.rating,
        comment: review.comment,
        userId: review.userId,
        lawyerId: review.lawyerId,
        createdAt: review.createdAt.toISOString(),
      },
      after: undefined,
    });

    return NextResponse.json({
      ok: true,
      message: `Review (rating: ${review.rating}) deleted. Recalculate the lawyer's average rating if needed.`,
    });
  } catch (e) {
    return handleApiError("admin:review-delete", e);
  }
}
