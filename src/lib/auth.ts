import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { resolveJwtSecret } from "@/lib/jwt-secret";

const SESSION_COOKIE = "lnp.session";
const SESSION_MAX_AGE = 7 * 24 * 60 * 60; // 7 days in seconds

/**
 * F5: the resolution logic is shared with middleware via src/lib/jwt-secret.ts
 * (single source of truth — the two runtimes MUST agree on the secret).
 *
 * auth.ts semantics on top of the shared resolution:
 *  - "production_blocked" → throw (auth must refuse to sign/verify at all);
 *    the middleware separately redirects every protected page to /maintenance.
 *  - "build_placeholder" → tolerated so `next build` page-data collection
 *    doesn't crash (placeholder is never used to sign real sessions).
 *  - "dev_fallback" → local development only.
 */
function getJwtSecret(): Uint8Array {
  const r = resolveJwtSecret();
  if (r.status === "production_blocked") {
    throw new Error(
      "[auth] JWT_SECRET is not set or is shorter than 32 characters. " +
      "Refusing to start in production — set a strong secret in your environment.",
    );
  }
  return r.secret;
}

/**
 * Lazy secret: resolved on first use, not at module-load time.
 * This avoids throwing during `next build` (which runs in production mode
 * but without your runtime env vars).
 */
let _secret: Uint8Array | null = null;
function getSecret(): Uint8Array {
  if (_secret) return _secret;
  _secret = getJwtSecret();
  return _secret;
}

export interface SessionPayload {
  id: string;
  name: string;
  role: "CITIZEN" | "LAWYER" | "ADMIN";
  phone: string;
  email?: string;
  lawyerId?: string;
  /**
   * Mirrors User.sessionVersion. Bumped whenever the user's role or
   * verification state changes. `requireFreshRole()` rejects tokens whose
   * embedded version is older than the DB version — so role changes force
   * a re-login even before the JWT expires.
   */
  sessionVersion?: number;
  /**
   * Site-gate claim: true only when the session was issued after the user
   * proved ownership of their email via OTP (User.isVerified in the DB at
   * issuance). Middleware refuses page/API access without it, so a legacy
   * or unverified token cannot reach gated content — the user must log in
   * again via email OTP, which re-issues the claim.
   */
  isVerified?: boolean;
  /**
   * True when the account has 2FA enabled but the TOTP challenge for THIS
   * login has not been completed yet. Middleware redirects /admin pages to
   * /auth/verify-2fa; requireFreshRole() blocks privileged server calls.
   */
  twoFaPending?: boolean;
  /**
   * Set on the re-issued JWT after a successful TOTP/backup-code challenge.
   * requireFreshRole() only accepts admin calls when this is present (or
   * when the account has no 2FA at all).
   */
  twoFaDone?: boolean;
}

/**
 * Create a signed JWT and return the raw token value.
 * Returns null if the secret is missing or signing fails — never throws.
 */
export async function createSessionCookie(payload: SessionPayload): Promise<string | null> {
  try {
    return await new SignJWT({ ...payload })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime(`${SESSION_MAX_AGE}s`)
      .sign(getSecret());
  } catch (e) {
    console.error("[auth] createSessionCookie failed:", e instanceof Error ? e.message : String(e));
    return null;
  }
}

/**
 * Verify and decode the JWT from the session cookie.
 * Returns null if the cookie is missing, expired, or invalid.
 *
 * NOTE: this only verifies the JWT signature + expiry. It does NOT check
 * that the user's role is still current. For privileged actions, use
 * `requireFreshRole()` from `@/lib/session-server` — it re-reads
 * `User.role` and `User.sessionVersion` from the DB.
 */
export async function verifySession(): Promise<SessionPayload | null> {
  try {
    const c = await cookies();
    const raw = c.get(SESSION_COOKIE)?.value;
    if (!raw) return null;

    const { payload } = await jwtVerify(raw, getSecret());
    return {
      id: payload.id as string,
      name: payload.name as string,
      role: payload.role as SessionPayload["role"],
      phone: payload.phone as string,
      email: payload.email as string | undefined,
      lawyerId: payload.lawyerId as string | undefined,
      sessionVersion: typeof payload.sessionVersion === "number" ? payload.sessionVersion : undefined,
      isVerified: payload.isVerified === true,
      twoFaPending: payload.twoFaPending === true,
      twoFaDone: payload.twoFaDone === true,
    };
  } catch {
    return null;
  }
}

/**
 * Return a Set-Cookie header that clears the session cookie.
 */
export function destroySessionCookie(): string {
  // The `Secure` flag is intentionally omitted when not in production so the
  // browser actually deletes the cookie in local dev over http://localhost.
  const secureFlag = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secureFlag}`;
}

/**
 * Resolve cookie options that callers should pass to `res.cookies.set(...)`.
 * Centralised here so every set-site uses the same flags — no `secure: true`
 * hardcoded anywhere (which would break local-dev cookie writes over http://).
 */
export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_MAX_AGE,
    secure: process.env.NODE_ENV === "production",
  };
}

export const SESSION_COOKIE_NAME = SESSION_COOKIE;
export const SESSION_COOKIE_MAX_AGE = SESSION_MAX_AGE;
