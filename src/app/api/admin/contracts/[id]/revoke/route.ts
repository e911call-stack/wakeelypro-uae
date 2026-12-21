import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { guardContracts } from "@/lib/legal-agreements/admin-guard";
import { handleAgreementError } from "@/lib/legal-agreements/http";
import { revokeDispatch } from "@/lib/legal-agreements/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST — revoke unsigned contract + kill all signing links. SIGNED is immutable (409). */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const guard = await guardContracts("contracts:manage", req);
    if (!guard.ok) return guard.response;
    const denied = await enforceRateLimit(req, {
      bucket: "admin-contracts-revoke",
      identity: guard.session.id,
      perMinute: 10,
      perHour: 60,
    });
    if (denied) return denied;
    const { id } = await params;
    const dispatch = await revokeDispatch(id, guard.actor);
    return NextResponse.json({ ok: true, dispatch, message: "تم إلغاء الاتفاقية وإبطال روابط التوقيع." });
  } catch (e) {
    return handleAgreementError("admin:contracts-revoke", e);
  }
}
