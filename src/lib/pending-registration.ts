import "server-only";
import { SignJWT, jwtVerify } from "jose";

/**
 * Pending-registration JWT.
 *
 * Problem: when a new user/attorney registers, we collect their details
 * (name, phone, bar number, etc.) on the form, then send an email OTP.
 * After they verify the OTP, we need the original details to actually
 * create the User + LawyerProfile rows.
 *
 * Solution: sign the registration data into a short-lived JWT and set it
 * as a cookie on the OTP-request response. On OTP-verify, read the cookie
 * and use the data to create the user properly. The JWT is signed with the
 * same `JWT_SECRET` used for sessions, so it cannot be tampered with.
 *
 * This avoids DB schema changes (no `metadata` column on `OtpChallenge`)
 * and is naturally expiring (10 min, matches OTP TTL).
 */

const PENDING_REG_COOKIE = "lnp.pending_reg";
const PENDING_REG_MAX_AGE = 10 * 60; // 10 minutes — matches OTP TTL

function getSecret(): Uint8Array {
  // Reuse the session secret — both are HS256 and we don't want a second
  // env var. Mirrors src/lib/auth.ts's lazy-secret pattern.
  const raw = process.env.JWT_SECRET;
  if (raw && raw.length >= 32) {
    return new TextEncoder().encode(raw);
  }
  if (process.env.NEXT_PHASE) {
    return new TextEncoder().encode("build-time-placeholder-never-used-at-runtime-32ch!");
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("[pending-registration] JWT_SECRET not set in production");
  }
  return new TextEncoder().encode("dev-only-insecure-do-not-use-in-prod-32ch!");
}

export interface PendingRegistrationData {
  email: string;
  name: string;
  phone?: string;
  role: "CITIZEN" | "LAWYER";
  /** Only present when role === "LAWYER" */
  lawyerProfile?: {
    barNumber: string;
    specialties: string[];
    cities: string[];
    yearsExperience: number;
    languages?: string[];
    bio?: string;
  };
}

export const PENDING_REG_COOKIE_NAME = PENDING_REG_COOKIE;

export async function signPendingRegistration(
  data: PendingRegistrationData,
): Promise<string> {
  return await new SignJWT({ ...data })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${PENDING_REG_MAX_AGE}s`)
    .sign(getSecret());
}

export async function verifyPendingRegistration(
  token: string | undefined,
  expectedEmail: string,
): Promise<PendingRegistrationData | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecret(), {
      algorithms: ["HS256"],
      maxTokenAge: `${PENDING_REG_MAX_AGE}s`,
    });
    // Verify the email in the pending data matches the email being verified now.
    // Without this, an attacker could request an OTP for userA@example.com and
    // then try to verify with userB@example.com's code using userA's pending
    // data. The OTP challenge lookup is by email, so this is already prevented,
    // but we double-check here as defense in depth.
    const data = payload as unknown as PendingRegistrationData;
    if (data.email.toLowerCase() !== expectedEmail.toLowerCase()) {
      console.warn(
        `[pending-registration] email mismatch: token=${data.email} verifying=${expectedEmail}`,
      );
      return null;
    }
    return data;
  } catch (e) {
    console.warn(
      "[pending-registration] verify failed:",
      e instanceof Error ? e.message : String(e),
    );
    return null;
  }
}

export function pendingRegistrationCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: PENDING_REG_MAX_AGE,
    secure: process.env.NODE_ENV === "production",
  };
}

export function pendingRegClearCookie(): string {
  const secureFlag = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${PENDING_REG_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secureFlag}`;
}
