import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireVerifiedLawyer } from "@/lib/session-server";
import { enforceRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireVerifiedLawyer();
    if (guard instanceof NextResponse) return guard;
    const { session } = guard;
  const denied = await enforceRateLimit(_req, { bucket: "attorney-notif-read", identity: session.id, perMinute: 60, perHour: 300 });
  if (denied) return denied;
  const { id } = await params;
  await prisma.notification.updateMany({ where: { id, userId: session.id }, data: { readAt: new Date() } });
  return NextResponse.json({ ok: true });
}
