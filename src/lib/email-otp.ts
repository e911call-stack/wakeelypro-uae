import "server-only";
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { prisma } from "./db";
import { sendEmail } from "./email";

const OTP_TTL_MINUTES = 10;
const OTP_MAX_ATTEMPTS = 5;
const OTP_DIGITS = 6;

/**
 * Self-hosted email-OTP. Codes are 6 cryptographically-random digits, stored
 * as SHA-256(code + ":" + JWT_SECRET). The pepper (JWT_SECRET) is already
 * present in the env and never exposed to the client, so a DB read does not
 * reveal usable codes.
 *
 * See the migration at prisma/migrations/20260830000000_neon_email_otp/
 * for the OtpChallenge schema used here.
 */

function codeHash(plain: string): string {
  const pepper = process.env.JWT_SECRET ?? "dev-pepper";
  return createHash("sha256")
    .update(`${plain}:${pepper}`)
    .digest("hex");
}

function generateNumericCode(digits: number): string {
  // randomInt is crypto-strong. We generate each digit independently to avoid
  // modulo bias on the leading zero (e.g. "012345" must be a valid 6-char code).
  let out = "";
  for (let i = 0; i < digits; i++) {
    out += String(randomInt(0, 10));
  }
  return out;
}

function constantTimeEqualHashes(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(Buffer.from(a, "utf-8"), Buffer.from(b, "utf-8"));
  } catch {
    return false;
  }
}

/** A code for something other than login (e.g. changing the account email). */
export interface OtpPurpose {
  /** Storage key for the challenge. Must not be a valid email address. */
  key: string;
  subject: string;
  /** Tells the recipient what entering the code will do. */
  message: string;
}

export interface SendOtpResult {
  ok: boolean;
  error?: "rate_limited" | "send_failed" | "not_configured";
  /** When EMAIL_DEV_BYPASS=true, the plain code is returned so the frontend
   * can display it (for testing without a verified email domain). */
  devCode?: string;
  /** When the email provider returns an error, the detail is surfaced
   * so the user/admin understands WHY delivery failed. */
  providerError?: string;
}

/**
 * Generate, store, and email a fresh 6-digit OTP for `email`.
 * Caller is responsible for rate-limiting by email + IP before invoking.
 */
export async function sendEmailOtp(
  email: string,
  options?: { role?: "CITIZEN" | "LAWYER"; ip?: string; purpose?: OtpPurpose },
): Promise<SendOtpResult> {
  const normalized = email.trim().toLowerCase();
  const code = generateNumericCode(OTP_DIGITS);
  const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000);

  try {
    await prisma.otpChallenge.create({
      data: {
        // A purpose-bound code is stored under its own key, so it can't be
        // used to log in and a login code can't be used in its place.
        email: options?.purpose ? options.purpose.key.toLowerCase() : normalized,
        codeHash: codeHash(code),
        expiresAt,
        attempts: 0,
        ip: options?.ip ?? null,
      },
    });
  } catch (e) {
    console.error("[email-otp:send] failed to persist challenge:", e instanceof Error ? e.message : String(e));
    return { ok: false, error: "send_failed" };
  }

  // Dev bypass: skip email delivery and return the code directly so the
  // frontend can display it. CRITICAL: only honoured outside production.
  // In production (NODE_ENV === "production") this branch is unreachable
  // regardless of the env var — a misconfigured EMAIL_DEV_BYPASS=true on
  // a production Vercel project cannot leak OTP codes to the client.
  if (process.env.EMAIL_DEV_BYPASS === "true" && process.env.NODE_ENV !== "production") {
    console.log("[email-otp:dev-bypass] code returned in response for:", normalized);
    return { ok: true, devCode: code };
  }
  if (process.env.EMAIL_DEV_BYPASS === "true" && process.env.NODE_ENV === "production") {
    // Surface the misconfiguration loudly so it gets noticed + fixed.
    console.error(
      "[email-otp:SECURITY] EMAIL_DEV_BYPASS=true is set in production — refusing to honor it. " +
      "Remove this env var from the Vercel project to silence this warning.",
    );
  }

  try {
    const purpose = options?.purpose;
    await sendEmail({
      to: normalized,
      subject: purpose?.subject ?? "رمز تسجيل الدخول — WakeelyPro / Your WakeelyPro login code",
      html: purpose ? renderPurposeEmailHtml(code, purpose) : renderOtpEmailHtml(code, options?.role),
      text: purpose
        ? `${purpose.message}\n\nCode: ${code}\nIt expires in ${OTP_TTL_MINUTES} minutes.`
        : `Your WakeelyPro login code is: ${code}\nIt expires in ${OTP_TTL_MINUTES} minutes.`,
    });
  } catch (e) {
    const errorMsg = e instanceof Error ? e.message : String(e);
    console.error("[email-otp:send] email delivery failed:", errorMsg);
    return { ok: false, error: "send_failed", providerError: errorMsg.slice(0, 300) };
  }

  return { ok: true };
}

export type VerifyOtpOutcome =
  | { ok: true; email: string }
  | { ok: false; error: "not_found" | "expired" | "consumed" | "locked" | "wrong_code" };

/**
 * Verify a code submitted by the user.
 * Caller is responsible for rate-limiting by email + IP before invoking.
 *
 * On a wrong code: increments `attempts`. After OTP_MAX_ATTEMPTS the
 * challenge is locked (consumedAt set) and the user must request a new one.
 *
 * On a correct code: marks consumedAt so the same code can never be reused
 * (replay-protection), even if the JWT issuance step that follows fails.
 */
export async function verifyEmailOtp(email: string, submittedCode: string): Promise<VerifyOtpOutcome> {
  const normalized = email.trim().toLowerCase();
  const now = new Date();

  // Load the most recent non-consumed, non-expired challenge for this email.
  const challenge = await prisma.otpChallenge.findFirst({
    where: {
      email: normalized,
      consumedAt: null,
      expiresAt: { gt: now },
    },
    orderBy: { createdAt: "desc" },
  });

  if (!challenge) return { ok: false, error: "not_found" };
  if (challenge.attempts >= OTP_MAX_ATTEMPTS) {
    // Lock the challenge so the user has to request a new one.
    await prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: now },
    });
    return { ok: false, error: "locked" };
  }

  // M5: claim an attempt ATOMICALLY *before* comparing. The `attempts >= MAX`
  // check above reads a snapshot; N parallel requests can all pass it with the
  // same stale value and each test a different guess, multiplying the attempt
  // budget. The conditional updateMany makes the budget a hard limit: only the
  // requests that actually win an increment (attempts < MAX at write time) get
  // to compare a code.
  const claimed = await prisma.otpChallenge.updateMany({
    where: { id: challenge.id, consumedAt: null, attempts: { lt: OTP_MAX_ATTEMPTS } },
    data: { attempts: { increment: 1 } },
  });
  if (claimed.count === 0) {
    await prisma.otpChallenge.updateMany({
      where: { id: challenge.id, consumedAt: null },
      data: { consumedAt: now },
    });
    return { ok: false, error: "locked" };
  }

  const expected = codeHash(submittedCode.trim());
  if (!constantTimeEqualHashes(expected, challenge.codeHash)) {
    return { ok: false, error: "wrong_code" };
  }

  // Success — consume so the code can't be replayed. Conditional on
  // consumedAt: null so two parallel correct submissions can't both succeed.
  const consumed = await prisma.otpChallenge.updateMany({
    where: { id: challenge.id, consumedAt: null },
    data: { consumedAt: now },
  });
  if (consumed.count === 0) return { ok: false, error: "consumed" };

  return { ok: true, email: normalized };
}

/**
 * Best-effort cleanup of expired OTP challenges. Safe to call periodically.
 * Returns the number of rows deleted.
 */
export async function cleanupExpiredOtpChallenges(): Promise<number> {
  try {
    const r = await prisma.otpChallenge.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
    return r.count;
  } catch {
    return 0;
  }
}

// ── Email template ────────────────────────────────────────────────────────

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function renderPurposeEmailHtml(code: string, purpose: OtpPurpose): string {
  return `<!doctype html>
<html lang="en">
  <body style="font-family:sans-serif;background:#f8fafc;padding:24px;color:#0f172a;">
    <div style="max-width:480px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;">
      <p style="margin:0 0 24px;line-height:1.6;white-space:pre-line;">${escapeHtml(purpose.message)}</p>
      <div style="font-size:36px;font-weight:700;letter-spacing:8px;text-align:center;background:#f1f5f9;border-radius:8px;padding:20px 0;">${code}</div>
      <p style="margin:24px 0 0;color:#94a3b8;font-size:13px;">It expires in ${OTP_TTL_MINUTES} minutes.</p>
    </div>
  </body>
</html>`;
}

function renderOtpEmailHtml(code: string, role?: string): string {
  const roleHint = role === "LAWYER"
    ? "<p style=\"color:#64748b;font-size:13px;\">You requested a lawyer login. If this wasn't you, ignore this email.</p>"
    : "";
  return `<!doctype html>
<html lang="en">
  <body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f8fafc;padding:24px;margin:0;color:#0f172a;">
    <div style="max-width:480px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;box-shadow:0 1px 3px rgba(0,0,0,.05);">
      <h1 style="font-size:20px;margin:0 0 16px;font-weight:600;">WakeelyPro login code</h1>
      <p style="margin:0 0 24px;color:#475569;line-height:1.5;">Use the code below to sign in. It expires in ${OTP_TTL_MINUTES} minutes.</p>
      <div style="font-size:36px;font-weight:700;letter-spacing:8px;text-align:center;background:#f1f5f9;border-radius:8px;padding:20px 0;font-variant-numeric:tabular-nums;">${code}</div>
      <p style="margin:24px 0 0;color:#94a3b8;font-size:13px;">If you didn't request this code, you can safely ignore this email.</p>
      ${roleHint}
    </div>
  </body>
</html>`;
}
