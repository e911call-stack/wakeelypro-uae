/**
 * Registration endpoint — initiates the email-OTP flow with captured registration data.
 *
 * POST /api/auth/register
 *   body: {
 *     email: string,
 *     name: string,
 *     phone?: string,
 *     role: "CITIZEN" | "LAWYER",
 *     lawyerProfile?: {                          // required iff role === "LAWYER"
 *       barNumber: string,
 *       specialties: string[],
 *       cities: string[],
 *       yearsExperience: number,
 *       bio?: string,
 *       languages?: string[],
 *     }
 *   }
 *
 * Behaviour:
 *   1. Validates the registration payload (zod).
 *   2. Checks if the email is already registered — if so, returns 409 conflict
 *      (so the UI can redirect to login instead of silently re-creating).
 *   3. For LAWYER: checks bar number uniqueness (LawyerProfile.barNumber is @unique).
 *   4. Stores the registration data in a signed `lnp.pending_reg` cookie (10 min TTL).
 *   5. Triggers the email-OTP send (reusing sendEmailOtp()).
 *   6. Returns { ok: true, email } so the UI can advance to the OTP entry step.
 *
 * The cookie is read by /api/auth/email-otp/verify on the next step to actually
 * create the User (and LawyerProfile) row with the captured data, instead of
 * the email-split placeholder used by the legacy login flow.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { checkRateLimitAsync } from "@/lib/rate-limit";
import { isFeatureEnabled } from "@/lib/admin/settings";
import { handleApiError } from "@/lib/api-error";
import { audit } from "@/lib/audit";
import { findPromotionalPhrases } from "@/lib/directory";
import { sendEmailOtp } from "@/lib/email-otp";
import {
  signPendingRegistration,
  pendingRegistrationCookieOptions,
  PENDING_REG_COOKIE_NAME,
} from "@/lib/pending-registration";

export const runtime = "nodejs";

const SPECIALTY_VALUES = ["labor", "rental", "criminal", "family", "commercial", "traffic", "consumer"] as const;
const CITY_VALUES = ["Dubai", "Sharjah", "Al Ain", "Ras Al Khaimah"] as const;
const LANGUAGE_VALUES = ["ar", "en"] as const;

const LawyerProfileSchema = z.object({
  barNumber: z.string().min(3, "bar_number_too_short").max(64, "bar_number_too_long"),
  specialties: z.array(z.enum(SPECIALTY_VALUES)).min(1, "select_one_specialty"),
  cities: z.array(z.enum(CITY_VALUES)).min(1, "select_one_city"),
  yearsExperience: z.number().int().min(0).max(80),
  bio: z.string().max(2000).optional(),
  languages: z.array(z.enum(LANGUAGE_VALUES)).optional(),
});

const RegisterSchema = z.object({
  // Normalize at the edge so every downstream use (rate-limit bucket shown
  // below, OTP identity, User lookup) is case-insensitive.
  email: z.string().email("invalid_email").transform((e) => e.trim().toLowerCase()),
  name: z.string().min(2, "name_too_short").max(120, "name_too_long").trim(),
  phone: z.string().max(30).optional(),
  role: z.enum(["CITIZEN", "LAWYER"]),
  lawyerProfile: LawyerProfileSchema.optional(),
}).superRefine((data, ctx) => {
  if (data.role === "LAWYER" && !data.lawyerProfile) {
    ctx.addIssue({
      code: "custom",
      path: ["lawyerProfile"],
      message: "lawyer_profile_required",
    });
  }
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
    // Feature flag — admin can close new sign-ups platform-wide.
    if (!(await isFeatureEnabled("new_registrations"))) {
      return NextResponse.json(
        { error: "registrations_disabled" },
        { status: 503 },
      );
    }

    const body = await req.json();
    const parsed = RegisterSchema.safeParse(body);
    if (!parsed.success) {
      // Surface the first issue's message for the client.
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        { error: firstIssue?.message ?? "invalid_request" },
        { status: 400 },
      );
    }
    const { email, name, phone, role, lawyerProfile } = parsed.data;
    // Directory compliance: reject promotional wording in the profile bio.
    if (lawyerProfile?.bio && findPromotionalPhrases({ bio: lawyerProfile.bio }).length > 0) {
      return NextResponse.json({ error: "promotional_content" }, { status: 400 });
    }
    const normalizedEmail = email.trim().toLowerCase();

    // Rate-limit: same compound rules as the OTP-request route.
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
    const rl = await checkRateLimitAsync(`email_otp_request:${normalizedEmail}`, { perMinute: 2, perHour: 5 }, { onBackendError: "in_memory" });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "rate_limited", retryAfter: rl.retryAfter },
        { status: 429, headers: { "Retry-After": String(rl.retryAfter ?? 60) } },
      );
    }

    // Reject if a User with this email already exists — caller should sign in,
    // not re-register. We don't expose the existence of the account in the
    // response message (anti-enumeration), but we DO return 409 so the UI can
    // redirect to /auth/login?error=already_registered.
    const existing = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json(
        { error: "already_registered" },
        { status: 409 },
      );
    }

    // For LAWYER: reject if the bar number is already in use.
    if (role === "LAWYER" && lawyerProfile) {
      const existingBar = await prisma.lawyerProfile.findUnique({
        where: { barNumber: lawyerProfile.barNumber },
        select: { id: true },
      });
      if (existingBar) {
        return NextResponse.json(
          { error: "bar_number_in_use" },
          { status: 409 },
        );
      }
    }

    // Send the OTP — reuses the same library used by the login flow so rate
    // limits + audit + delivery behaviour are identical.
    const sendResult = await sendEmailOtp(normalizedEmail, { role, ip });
    if (!sendResult.ok) {
      const errCode = sendResult.error === "not_configured" ? "not_configured" : "send_failed";
      return NextResponse.json(
        {
          error: errCode,
          providerError: sendResult.providerError,
        },
        { status: errCode === "not_configured" ? 500 : 502 },
      );
    }

    // Audit the registration attempt (NOT the user creation — that happens
    // on OTP verify). Includes the requested role + bar number for LAWYER.
    await audit("auth.register_initiated", "User", normalizedEmail, {
      actorId: null,
      ok: true,
      ip,
      reasonCode: "register_initiated",
      requestedRole: role,
      ...(role === "LAWYER" && lawyerProfile
        ? { barNumber: lawyerProfile.barNumber, specialties: lawyerProfile.specialties.join(",") }
        : {}),
    }).catch(() => {});

    // Sign the registration data into a 10-minute JWT cookie. The verify
    // endpoint reads this to create the User row with the captured data,
    // instead of the email-split placeholder used by the legacy login flow.
    const pendingToken = await signPendingRegistration({
      email: normalizedEmail,
      name,
      phone,
      role,
      ...(role === "LAWYER" && lawyerProfile
        ? {
            lawyerProfile: {
              barNumber: lawyerProfile.barNumber,
              specialties: lawyerProfile.specialties,
              cities: lawyerProfile.cities,
              yearsExperience: lawyerProfile.yearsExperience,
              languages: lawyerProfile.languages,
              bio: lawyerProfile.bio,
            },
          }
        : {}),
    });

    const res = NextResponse.json({
      ok: true,
      email: normalizedEmail,
      // Dev-only — never sent in production. Mirrors the email-otp request route.
      devCode: process.env.NODE_ENV === "production" ? undefined : sendResult.devCode,
    });
    res.cookies.set(PENDING_REG_COOKIE_NAME, pendingToken, pendingRegistrationCookieOptions());
    return res;
  } catch (e: unknown) {
    return handleApiError("auth:register", e);
  }
}
