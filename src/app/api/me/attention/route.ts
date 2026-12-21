import { NextResponse } from "next/server";
import { requireSession } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { getUserAttentionFeed } from "@/lib/user/attention";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/me/attention
 *
 * Returns the user's "Needs Your Attention" feed — a unified, prioritized
 * list of items requiring action, aggregated from:
 *   - AI analyses (ready or under review)
 *   - Pending attorney inquiries
 *   - Upcoming appointments (next 7 days)
 *   - Unread messages from attorneys
 *   - Documents that finished processing
 *
 * Scoped to the authenticated user via requireSession().
 */
export async function GET() {
  try {
    const session = await requireSession();
    const feed = await getUserAttentionFeed(session.id);
    return NextResponse.json(feed);
  } catch (e: unknown) {
    return handleApiError("me:attention", e);
  }
}
