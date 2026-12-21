import { NextRequest } from "next/server";
import { clientIpFrom, enforceRateLimit } from "@/lib/rate-limit";
import {
  AgreementError,
  signByToken,
} from "@/lib/legal-agreements/service";
import { handleAgreementError, noStoreJson } from "@/lib/legal-agreements/http";
import { signSchema } from "@/lib/legal-agreements/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function decodeSignaturePng(dataUrl: string): Uint8Array {
  const comma = dataUrl.indexOf(",");
  const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : "";
  let bytes: Buffer;
  try {
    bytes = Buffer.from(base64, "base64");
  } catch {
    throw new AgreementError("invalid_signature", "صورة التوقيع غير صالحة", 422);
  }
  // PNG magic bytes + size bound (defense against arbitrary uploads).
  const isPng =
    bytes.length > 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  if (!isPng) throw new AgreementError("invalid_signature", "صورة التوقيع يجب أن تكون PNG", 422);
  if (bytes.length > 512 * 1024) {
    throw new AgreementError("invalid_signature", "صورة التوقيع كبيرة جداً", 422);
  }
  return new Uint8Array(bytes);
}

/**
 * POST /api/esign/[token]/sign
 * Requires (enforced in service): valid token + OTP proof ≤15min same IP.
 * On the final signature the sealed PDF is generated + emailed to both.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await params;
    const limited = await enforceRateLimit(req, {
      bucket: `esign-sign:${token.slice(0, 12)}`,
      perMinute: 5,
      perHour: 20,
    });
    if (limited) return limited;

    const body = signSchema.parse(await req.json());
    const signaturePng = decodeSignaturePng(body.signatureDataUrl);

    const result = await signByToken(
      token,
      { typedName: body.typedName, signaturePng },
      { ip: clientIpFrom(req), userAgent: req.headers.get("user-agent") },
    );
    return noStoreJson({
      ok: true,
      complete: result.complete,
      message: result.complete
        ? "اكتمل توقيع الطرفين. تم إرسال النسخة الموقّعة والمختومة إلى بريديك الطرفين."
        : "تم تسجيل توقيعك بنجاح. بانتظار توقيع الطرف الآخر لاكتمال الاتفاقية.",
    });
  } catch (e) {
    return handleAgreementError("esign:sign", e);
  }
}
