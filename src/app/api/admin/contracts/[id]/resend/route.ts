import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { guardContracts } from "@/lib/legal-agreements/admin-guard";
import { handleAgreementError } from "@/lib/legal-agreements/http";
import { resendDispatch } from "@/lib/legal-agreements/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** POST — rotate signing tokens (old links die) + re-email pending signers. */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const guard = await guardContracts("contracts:manage", req);
    if (!guard.ok) return guard.response;
    const denied = await enforceRateLimit(req, {
      bucket: "admin-contracts-resend",
      identity: guard.session.id,
      perMinute: 5,
      perHour: 30,
    });
    if (denied) return denied;
    const { id } = await params;
    const result = await resendDispatch(id, guard.actor);
    return NextResponse.json({
      ok: true,
      dispatch: result.dispatch,
      emailFailures: result.emailFailures,
      message:
        result.emailFailures.length > 0
          ? `تعذّر توصيل البريد إلى: ${result.emailFailures.join(", ")}`
          : "تمت إعادة الإرسال بروابط توقيع جديدة (الروابط القديمة أُلغيت).",
    });
  } catch (e) {
    return handleAgreementError("admin:contracts-resend", e);
  }
}
