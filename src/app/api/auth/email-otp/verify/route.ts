/**
 * Email OTP — verify step (self-hosted).
 *
 * Reads the most recent non-consumed, non-expired `OtpChallenge` for `email`,
 * constant-time compares `sha256(code + ":" + JWT_SECRET)` to the stored
 * `codeHash`, increments `attempts` on mismatch (locks after 5), and on
 * success marks the challenge `consumed` (replay-protection), upserts the
 * Prisma `User` via `upsertUserFromEmail`, and issues the existing
 * `lnp.session` JWT cookie.
 *
 * Rate limits (compound by email + IP):
 *   - per email: 10/min, 30/hour
 *   - per IP:    30/min, 100/hour
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { cookies } from "next/headers";
import { createSessionCookie, sessionCookieOptions, SESSION_COOKIE_NAME } from "@/lib/auth";
import { upsertUserFromEmail } from "@/lib/auth-user";
import { checkRateLimitAsync } from "@/lib/rate-limit";
import { handleApiError } from "@/lib/api-error";
import { audit } from "@/lib/audit";
import { verifyEmailOtp } from "@/lib/email-otp";
import {
  verifyPendingRegistration,
  pendingRegClearCookie,
  PENDING_REG_COOKIE_NAME,
} from "@/lib/pending-registration";

export const runtime = "nodejs";

const Schema = z.object({
  // Normalize once at the edge: `A@x.com` and `a@x.com` are the same mailbox
  // and must share one rate-limit bucket (and one OTP identity).
  email: z.string().email().transform((e) => e.trim().toLowerCase()),
  token: z.string().regex(/^\d{6,8}$/),
  role: z.enum(["CITIZEN", "LAWYER"]).default("CITIZEN"),
});

function getClientIp(req: Request): string | undefined {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim() || undefined;
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim() || undefined;
  return undefined;
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = Schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_request" }, { status: 400 });
    }
    const { email, token, role } = parsed.data;
    const ip = getClientIp(req);

    // Compound rate-limit: per-IP and per-email.
    if (ip) {
      const ipRl = await checkRateLimitAsync(`email_otp_verify_ip:${ip}`, { perMinute: 30, perHour: 100 }, { onBackendError: "in_memory" });
      if (!ipRl.allowed) {
        return NextResponse.json(
          { error: "rate_limited", retryAfter: ipRl.retryAfter },
          { status: 429, headers: { "Retry-After": String(ipRl.retryAfter ?? 60) } },
        );
      }
    }
    const rl = await checkRateLimitAsync(`email_otp_verify:${email}`, { perMinute: 10, perHour: 30 }, { onBackendError: "in_memory" });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "rate_limited", retryAfter: rl.retryAfter },
        { status: 429, headers: { "Retry-After": String(rl.retryAfter ?? 60) } },
      );
    }

    const outcome = await verifyEmailOtp(email, token);
    if (!outcome.ok) {
      await audit("auth.email_otp_verify_failed", "User", email, {
        actorId: null,
        ok: false,
        ip,
        reasonCode: outcome.error,
      }).catch(() => {});

      // Map internal error to user-facing error. Avoid disclosing whether
      // the email exists in the DB (so attackers can't enumerate).
      const userError =
        outcome.error === "not_found" || outcome.error === "expired" || outcome.error === "consumed"
          ? "invalid_code"
          : outcome.error === "locked"
          ? "too_many_attempts"
          : "invalid_code";
      const status = outcome.error === "locked" ? 423 : 401;
      return NextResponse.json({ error: userError }, { status });
    }

    // Read the pending-registration cookie (if present). This carries the
    // user's name + (for LAWYER) their bar number / specialties / cities,
    // captured on the /auth/register form. If the cookie is missing (legacy
    // login flow that goes straight through /api/auth/email-otp/request),
    // `registrationData` is null and the user is created with the email-split
    // fallback name — same as before this change.
    const cookieJar = await cookies();
    const pendingToken = cookieJar.get(PENDING_REG_COOKIE_NAME)?.value;
    const registrationData = await verifyPendingRegistration(pendingToken, outcome.email);

    const payload = await upsertUserFromEmail({
      email: outcome.email,
      requestedRole: role,
      ...(registrationData ? { registrationData } : {}),
    });
    const token_ = await createSessionCookie(payload);
    if (!token_) {
      return NextResponse.json({ error: "not_configured" }, { status: 500 });
    }

    await audit("auth.login_succeeded", "User", payload.id, {
      actorId: payload.id,
      ok: true,
      ip,
      reasonCode: registrationData ? "email_otp_register" : "email_otp_login",
      ...(registrationData ? { isNewRegistration: true, role: registrationData.role } : {}),
    }).catch(() => {});

    const res = NextResponse.json({
      ok: true,
      // Include phone + isVerified so client session stores (login/register/
      // gate pages) seed localStorage with the full shape — missing fields
      // previously made verified users look unverified to UI gates.
      user: {
        id: payload.id,
        name: payload.name,
        role: payload.role,
        email: payload.email,
        phone: payload.phone,
        lawyerId: payload.lawyerId,
        isVerified: payload.isVerified === true,
      },
      isNewRegistration: !!registrationData,
    });
    res.cookies.set(SESSION_COOKIE_NAME, token_, sessionCookieOptions());
    // Clear the pending-registration cookie — it's served its purpose and
    // shouldn't linger (10-minute TTL would eventually clear it, but explicit
    // is better for security).
    res.headers.append("Set-Cookie", pendingRegClearCookie());
    return res;
  } catch (e: unknown) {
    return handleApiError("email-otp:verify", e);
  }
}
