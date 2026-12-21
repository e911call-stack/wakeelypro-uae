/**
 * DISABLED — Phone/SMS OTP login (request step).
 *
 * Phone/SMS OTP was disabled on 2026-08-21 because:
 *   1. The login page's SMS-code input only accepted 4 digits while this
 *      route generated 6-digit codes — verification could never succeed.
 *   2. No SMS provider (Twilio/Vonage/etc.) was ever wired up — codes were
 *      only ever logged to the server console, never actually texted.
 *   3. Email OTP (src/app/api/auth/email-otp/*) replaces this using a
 *      self-hosted code-issuance + email-delivery flow.
 *
 * Kept in the repo (rather than deleted) so the OtpChallenge table history
 * stays understandable to whoever reads this next. Always returns 410 Gone.
 */
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST() {
  return NextResponse.json(
    {
      error: "sms_otp_disabled",
      message:
        "Phone/SMS login was intentionally disabled — see docs/AUTH_DECISIONS.md. Use /api/auth/email-otp/request instead.",
    },
    { status: 410 },
  );
}
