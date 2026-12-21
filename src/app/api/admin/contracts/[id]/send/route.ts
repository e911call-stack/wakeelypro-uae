import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { guardContracts } from "@/lib/legal-agreements/admin-guard";
import { handleAgreementError } from "@/lib/legal-agreements/http";
import { sendDispatch } from "@/lib/legal-agreements/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// PDF rendering + 2 emails can exceed the default function window on slow
// cold starts; give the send action a generous budget.
export const maxDuration = 60;

/** POST — freeze (hash) + generate unsigned PDF + email signers. DRAFT only. */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const guard = await guardContracts("contracts:manage", req);
    if (!guard.ok) return guard.response;
    const denied = await enforceRateLimit(req, {
      bucket: "admin-contracts-send",
      identity: guard.session.id,
      perMinute: 5,
      perHour: 30,
    });
    if (denied) return denied;
    const { id } = await params;
    const result = await sendDispatch(id, guard.actor);
    return NextResponse.json({
      ok: true,
      dispatch: result.dispatch,
      emailFailures: result.emailFailures,
      message:
        result.emailFailures.length > 0
          ? `تم الإرسال مع فشل توصيل البريد إلى: ${result.emailFailures.join(", ")}. استخدم «إعادة إرسال» لإصدار رابط جديد.`
          : "تم إرسال الاتفاقية إلى الطرفين مع نسخة PDF مرفقة.",
    });
  } catch (e) {
    return handleAgreementError("admin:contracts-send", e);
  }
}
