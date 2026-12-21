/**
 * Email OTP — request step (self-hosted).
 *
 * Generates a 6-digit cryptographically-random code, stores its SHA-256 hash
 * in the `OtpChallenge` table (peppered with JWT_SECRET), and emails the
 * plain code to the user via Resend (preferred) or SMTP.
 *
 * Rate limits (compound by email + IP):
 *   - per email: 2/min, 5/hour
 *   - per IP:    5/min, 20/hour
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimitAsync } from "@/lib/rate-limit";
import { handleApiError } from "@/lib/api-error";
import { audit } from "@/lib/audit";
import { sendEmailOtp } from "@/lib/email-otp";

export const runtime = "nodejs";

const Schema = z.object({
  // Normalize once at the edge: `A@x.com` and `a@x.com` are the same mailbox
  // and must share one rate-limit bucket (and one OTP identity).
  email: z.string().email().transform((e) => e.trim().toLowerCase()),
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
      return NextResponse.json({ error: "invalid_email" }, { status: 400 });
    }
    const { email, role } = parsed.data;

    // Compound rate-limit: per-IP and per-email, both must pass.
    const ip = getClientIp(req);
    if (ip) {
      const ipRl = await checkRateLimitAsync(`email_otp_request_ip:${ip}`, { perMinute: 5, perHour: 20 }, { onBackendError: "in_memory" });
      if (!ipRl.allowed) {
        return NextResponse.json(
          { error: "rate_limited", retryAfter: ipRl.retryAfter },
          { status: 429, headers: { "Retry-After": String(ipRl.retryAfter ?? 60) } },
        );
      }
    }
    const rl = await checkRateLimitAsync(`email_otp_request:${email}`, { perMinute: 2, perHour: 5 }, { onBackendError: "in_memory" });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "rate_limited", retryAfter: rl.retryAfter },
        { status: 429, headers: { "Retry-After": String(rl.retryAfter ?? 60) } },
      );
    }

    const result = await sendEmailOtp(email, { role, ip });
    if (!result.ok) {
      // Surface the provider error so the user/admin understands WHY
      // delivery failed (e.g. Resend sandbox mode, unverified domain).
      const errCode = result.error === "not_configured" ? "not_configured" : "send_failed";
      return NextResponse.json(
        { error: errCode, providerError: result.providerError },
        { status: errCode === "not_configured" ? 500 : 502 },
      );
    }

    await audit("auth.email_otp_requested", "User", email, {
      actorId: null,
      ok: true,
      ip,
      reasonCode: "email_otp_requested",
    }).catch(() => {});

    // If devCode is present (only possible in non-production — see email-otp.ts),
    // return it so the frontend can display it. In production devCode is always
    // undefined and never reaches the response body.
    const devCode = process.env.NODE_ENV === "production" ? undefined : result.devCode;
    return NextResponse.json({ ok: true, email, devCode });
  } catch (e: unknown) {
    return handleApiError("email-otp:request", e);
  }
}
