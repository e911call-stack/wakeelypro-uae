import { NextRequest } from "next/server";
import { clientIpFrom, enforceRateLimit } from "@/lib/rate-limit";
import { sendEmailOtp, verifyEmailOtp } from "@/lib/email-otp";
import { signingOtpPurposeKey } from "@/lib/legal-agreements/tokens";
import {
  assertSignable,
  getByToken,
  recordOtpRequested,
  recordOtpVerified,
  AgreementError,
} from "@/lib/legal-agreements/service";
import { handleAgreementError, noStoreJson } from "@/lib/legal-agreements/http";
import { otpActionSchema } from "@/lib/legal-agreements/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/esign/[token]/otp  { action: "request" | "verify", code? }
 *
 * Public by necessity (the counterparty has no account), protected by:
 *  - 256-bit single-signer token, hashed at rest, expiring, revocable
 *  - purpose-bound email OTP (proves mailbox control before signing)
 *  - fail-closed rate limits keyed by IP + token
 *  - 404 for invalid tokens — no contract data ever leaks here
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await params;
    const limited = await enforceRateLimit(req, {
      bucket: `esign-otp:${token.slice(0, 12)}`,
      perMinute: 5,
      perHour: 20,
    });
    if (limited) return limited;

    const found = await getByToken(token);
    if (!found) return noStoreJson({ error: "not_found" }, 404);
    const { signer, dispatch } = found;
    assertSignable(signer, dispatch);

    const body = otpActionSchema.parse(await req.json());
    const ip = clientIpFrom(req);
    const purposeKey = signingOtpPurposeKey(signer.id);

    if (body.action === "request") {
      const result = await sendEmailOtp(signer.signerEmail, {
        ip,
        purpose: {
          key: purposeKey,
          subject: `رمز التحقق للتوقيع الإلكتروني — ${dispatch.refNo}`,
          message: `أنت على وشكل توقيع «${dispatch.titleAr}» (${dispatch.refNo}) على منصة WakeelyPro. أدخل الرمز التالي في صفحة التوقيع لإثبات ملكية بريدك قبل التوقيع:`,
        },
      });
      if (!result.ok) {
        return noStoreJson(
          { error: result.error ?? "send_failed", message: "تعذّر إرسال رمز التحقق. حاول مجدداً بعد قليل." },
          result.error === "send_failed" ? 502 : 429,
        );
      }
      await recordOtpRequested(signer.id, ip);
      // Never return devCode on this public surface, even if misconfigured.
      return noStoreJson({ ok: true });
    }

    // action === "verify"
    if (!body.code) return noStoreJson({ error: "invalid_request", message: "الرمز مطلوب" }, 400);
    const outcome = await verifyEmailOtp(purposeKey, body.code);
    if (!outcome.ok) {
      const messages: Record<string, string> = {
        wrong_code: "الرمز غير صحيح. تحقق وحاول مجدداً.",
        expired: "انتهت صلاحية الرمز. اطلب رمزاً جديداً.",
        not_found: "لا يوجد طلب تحقق حالي. اطلب رمزاً جديداً أولاً.",
        locked: "تم قفل التحقق بعد محاولات خاطئة. اطلب رمزاً جديداً.",
        consumed: "تم استخدام هذا الرمز مسبقاً. اطلب رمزاً جديداً.",
      };
      return noStoreJson({ error: outcome.error, message: messages[outcome.error] ?? "رمز غير صالح" }, 400);
    }
    await recordOtpVerified(signer.id, ip);
    return noStoreJson({ ok: true });
  } catch (e) {
    if (e instanceof AgreementError) return handleAgreementError("esign:otp", e);
    return handleAgreementError("esign:otp", e);
  }
}
