/**
 * DISABLED — Phone/SMS OTP login (verify step).
 *
 * See src/app/api/auth/otp/request/route.ts and docs/AUTH_DECISIONS.md for
 * the full explanation. Always returns 410 Gone.
 *
 * The current self-hosted email OTP verify flow lives at
 * src/app/api/auth/email-otp/verify/route.ts.
 */
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST() {
  return NextResponse.json(
    {
      error: "sms_otp_disabled",
      message:
        "Phone/SMS login was intentionally disabled — see docs/AUTH_DECISIONS.md. Use /api/auth/email-otp/verify instead.",
    },
    { status: 410 },
  );
}
