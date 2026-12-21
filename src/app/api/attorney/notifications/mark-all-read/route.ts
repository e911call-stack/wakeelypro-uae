import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireVerifiedLawyer } from "@/lib/session-server";
import { enforceRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(_req: NextRequest) {
  const guard = await requireVerifiedLawyer();
    if (guard instanceof NextResponse) return guard;
    const { session } = guard;
  const denied = await enforceRateLimit(_req, { bucket: "attorney-notif-read-all", identity: session.id, perMinute: 20, perHour: 100 });
  if (denied) return denied;
  await prisma.notification.updateMany({ where: { userId: session.id, readAt: null }, data: { readAt: new Date() } });
  return NextResponse.json({ ok: true });
}
