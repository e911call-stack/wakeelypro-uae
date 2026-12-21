import { NextRequest } from "next/server";
import { clientIpFrom, enforceRateLimit } from "@/lib/rate-limit";
import { declineByToken } from "@/lib/legal-agreements/service";
import { handleAgreementError, noStoreJson } from "@/lib/legal-agreements/http";
import { declineSchema } from "@/lib/legal-agreements/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/esign/[token]/decline — signer refuses; contract stops, links die. */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await params;
    const limited = await enforceRateLimit(req, {
      bucket: `esign-decline:${token.slice(0, 12)}`,
      perMinute: 5,
      perHour: 20,
    });
    if (limited) return limited;
    const body = declineSchema.parse(await req.json().catch(() => ({})));
    await declineByToken(
      token,
      { reason: body.reason },
      { ip: clientIpFrom(req), userAgent: req.headers.get("user-agent") },
    );
    return noStoreJson({ ok: true, message: "تم تسجيل رفضك. لن يتم إتمام هذه الاتفاقية." });
  } catch (e) {
    return handleAgreementError("esign:decline", e);
  }
}
