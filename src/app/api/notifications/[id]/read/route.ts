import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { enforceRateLimit } from "@/lib/rate-limit";
import { markRead } from "@/lib/notifications";

export const runtime = "nodejs";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSession();
    const denied = await enforceRateLimit(_req, { bucket: "notification-read", identity: session.id, perMinute: 60, perHour: 300 });
    if (denied) return denied;
    const { id } = await params;
    const n = await prisma.notification.findUnique({ where: { id }, select: { userId: true } });
    if (!n) return NextResponse.json({ error: "not_found" }, { status: 404 });
    if (n.userId !== session.id) return NextResponse.json({ error: "forbidden" }, { status: 403 });
    await markRead(id, session.id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleApiError("notifications.markRead", e);
  }
}
