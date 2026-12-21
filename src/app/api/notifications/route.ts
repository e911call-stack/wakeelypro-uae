import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { enforceRateLimit } from "@/lib/rate-limit";
import { markAllRead, getUnreadCount } from "@/lib/notifications";

export const runtime = "nodejs";

// Sprint 4 (audit H4): Zod input validation
const Schema = z.object({
  action: z.literal("mark_all_read"),
});

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    const url = new URL(req.url);
    const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit") ?? 20)));
    const cursor = url.searchParams.get("cursor");
    const unreadOnly = url.searchParams.get("unread") === "true";

    const where: Record<string, unknown> = { userId: session.id };
    if (unreadOnly) where.readAt = null;

    const notifications = await prisma.notification.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });

    const nextCursor = notifications.length > limit ? notifications[limit - 1]?.id : null;
    const unreadCount = await getUnreadCount(session.id);

    return NextResponse.json({ notifications: notifications.slice(0, limit), nextCursor, unreadCount });
  } catch (e) {
    return handleApiError("notifications.list", e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();
    const denied = await enforceRateLimit(req, { bucket: "notifications-action", identity: session.id, perMinute: 30, perHour: 200 });
    if (denied) return denied;
    const parsed = Schema.safeParse(await req.json().catch(() => ({})));
    if (parsed.success && parsed.data.action === "mark_all_read") {
      await markAllRead(session.id);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "unknown_action" }, { status: 400 });
  } catch (e) {
    return handleApiError("notifications.action", e);
  }
}
