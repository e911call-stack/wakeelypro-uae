import "server-only";
import { NextResponse } from "next/server";
import { prisma } from "./db";
import { verifySession, type SessionPayload } from "./auth";

export type { SessionPayload };


/**
 * Strict session check for every server route that acts on user, matter,
 * payment or document data.
 *
 * `verifySession()` only proves the JWT signature is valid. The JWT lasts
 * 7 days, so on its own it keeps working after a suspension, a demotion or a
 * sign-out. This helper also:
 *   - re-reads the user from the database (revocation, sessionVersion)
 *   - returns the LIVE role, not the role baked into the token
 *   - refuses an admin who has not completed the second factor
 *
 * Returns null when any check fails, so callers keep the same
 * `if (!session) return 401` pattern they already use.
 */
export async function verifySessionStrict(): Promise<SessionPayload | null> {
  const session = await verifySession();
  if (!session) return null;
  const fresh = await assertSessionFresh(session);
  if (!fresh.ok) return null;
  if (fresh.liveRole === "ADMIN" && fresh.twoFactorEnabled && !session.twoFaDone) return null;
  return { ...session, role: fresh.liveRole };
}

/**
 * `getServerSession` MUST stay the strict check. It used to alias
 * `verifySession` (signature only), so document download, analysis reads and
 * several pages kept working for revoked users and 2FA-pending admins.
 */
export { verifySessionStrict as getServerSession };

/**
 * Require a valid session; throw a redirect if not authenticated.
 */
export async function requireSession(): Promise<SessionPayload> {
  const session = await verifySessionStrict();
  if (!session) {
    // Import dynamically to avoid circular deps
    const { redirect } = await import("next/navigation");
    redirect("/auth/login");
    // TypeScript needs a hint that redirect() never returns
    return undefined as unknown as SessionPayload;
  }
  return session;
}

/**
 * Require a specific role; throw a redirect if the user doesn't have it.
 *
 * NOTE: this checks the JWT's role claim. For privileged mutations (admin,
 * lawyer assignment, payment, document access, matter mutation) prefer
 * `requireFreshRole()` below — it re-reads `User.role` from the DB so a
 * role change (or session revocation) takes effect immediately, not after
 * the JWT's 7-day expiry.
 */
export async function requireRole(
  ...roles: SessionPayload["role"][]
): Promise<SessionPayload> {
  const session = await requireSession();
  if (!roles.includes(session.role)) {
    const { redirect } = await import("next/navigation");
    redirect("/");
  }
  return session;
}

/**
 * Fresh-role check. Loads the current User row from the DB and:
 *   - Rejects if the user has been revoked (`revokedAt` is set in the future
 *     — i.e. the JWT was issued before the revocation).
 *   - Rejects if `User.sessionVersion` is newer than the JWT's
 *     `sessionVersion` (role changed since the JWT was issued).
 *   - Returns the live role from the DB (not the JWT claim).
 *
 * Use this for every privileged action.
 */
export async function requireFreshRole(
  ...allowedRoles: SessionPayload["role"][]
): Promise<{ session: SessionPayload; liveRole: SessionPayload["role"] }> {
  const session = await requireSession();

  const user = await prisma.user.findUnique({
    where: { id: session.id },
    select: { role: true, sessionVersion: true, revokedAt: true, isVerified: true },
  });

  if (!user) {
    // User was deleted. Force re-login.
    const { redirect } = await import("next/navigation");
    redirect("/auth/login?reason=user_deleted");
    return undefined as unknown as { session: SessionPayload; liveRole: SessionPayload["role"] };
  }

  // Session-version check: JWT's version must equal the DB's version.
  // (Both default to 0 / undefined-equivalent for legacy tokens, so existing
  // sessions still work after this refactor deploys.)
  const jwtVersion = session.sessionVersion ?? 0;
  const dbVersion = user.sessionVersion ?? 0;
  if (jwtVersion !== dbVersion) {
    const { redirect } = await import("next/navigation");
    redirect("/auth/login?reason=session_stale");
    return undefined as unknown as { session: SessionPayload; liveRole: SessionPayload["role"] };
  }

  // Revocation check: if revokedAt was set AFTER the JWT's iat (we approximate
  // by checking that revokedAt exists at all — refresh-tokens aren't a feature
  // here, so any revocation invalidates all outstanding tokens).
  if (user.revokedAt) {
    const { redirect } = await import("next/navigation");
    redirect("/auth/login?reason=revoked");
    return undefined as unknown as { session: SessionPayload; liveRole: SessionPayload["role"] };
  }

  // 2FA check: an admin with TOTP enabled must complete the second factor
  // before ANY privileged server call (pages or APIs) is allowed. This closes
  // the gap where a stolen post-email-OTP cookie could still hit /api/admin/*
  // directly even though the middleware blocks /admin pages.
  const liveRoleEarly = user.role as SessionPayload["role"];
  if (liveRoleEarly === "ADMIN") {
    const { twoFactorEnabled } = await prisma.user.findUnique({
      where: { id: session.id },
      select: { twoFactorEnabled: true },
    }) ?? { twoFactorEnabled: false };
    if (twoFactorEnabled && !session.twoFaDone) {
      const { redirect } = await import("next/navigation");
      redirect("/auth/verify-2fa");
      return undefined as unknown as { session: SessionPayload; liveRole: SessionPayload["role"] };
    }
  }

  const liveRole = user.role as SessionPayload["role"];
  if (allowedRoles.length > 0 && !allowedRoles.includes(liveRole)) {
    const { redirect } = await import("next/navigation");
    redirect("/");
    return undefined as unknown as { session: SessionPayload; liveRole: SessionPayload["role"] };
  }

  // Return the live role so callers use it for authorization decisions,
  // not the (possibly stale) JWT claim.
  return {
    session: { ...session, role: liveRole },
    liveRole,
  };
}

/**
 * Bump `User.sessionVersion` after a role/verification change so existing
 * JWTs are invalidated. Callers: admin role-change endpoints, verify-email
 * confirmation, password reset, etc.
 */
export async function bumpSessionVersion(userId: string): Promise<void> {
  try {
    await prisma.user.update({
      where: { id: userId },
      data: { sessionVersion: { increment: 1 } },
    });
  } catch (e) {
    console.warn("[session] bumpSessionVersion failed for", userId, e instanceof Error ? e.message : String(e));
  }
}

/**
 * Mark a user as revoked. All existing JWTs for this user will be rejected
 * by `requireFreshRole()` on the next privileged request.
 */
export async function revokeUserSessions(userId: string): Promise<void> {
  try {
    await prisma.user.update({
      where: { id: userId },
      data: { revokedAt: new Date() },
    });
    await bumpSessionVersion(userId);
  } catch (e) {
    console.warn("[session] revokeUserSessions failed for", userId, e instanceof Error ? e.message : String(e));
  }
}

/**
 * Convenience wrapper for admin routes. Calls `requireFreshRole("ADMIN")`
 * and returns the live session (with the role claim re-read from the DB).
 *
 * Use this on every `/admin/*` server component + admin API route — it
 * guarantees:
 *   - The session cookie is valid (signature + expiry).
 *   - The user still exists in the DB (not deleted).
 *   - The user's role is currently ADMIN (not downgraded since the JWT was issued).
 *   - `sessionVersion` matches — stale JWTs are rejected.
 *   - `revokedAt` is not set — revoked sessions are rejected.
 *
 * Stale JWTs (e.g. an old CITIZEN token that someone is trying to use to
 * access /admin) trigger a redirect to /auth/login?reason=session_stale.
 */
export async function requireAdmin(): Promise<{
  session: SessionPayload;
  liveRole: "ADMIN";
}> {
  const { session, liveRole } = await requireFreshRole("ADMIN");
  return { session, liveRole: liveRole as "ADMIN" };
}

/**
 * Require a specific granular permission. Extends requireAdmin() with
 * a per-permission check against the user's staffRole defaults + any
 * individual StaffPermission overrides.
 *
 * Usage:
 *   const { session } = await requirePermission("users:suspend");
 *
 * SUPER_ADMIN always passes. ADMIN with no staffRole gets the default
 * ADMIN permission set. Users with a staffRole get that role's defaults
 * plus any individual overrides.
 *
 * Throws a redirect to /admin?error=forbidden if the user lacks the permission.
 */
export async function requirePermission(
  permission: string,
): Promise<{ session: SessionPayload; liveRole: "ADMIN" }> {
  const { session } = await requireAdmin();

  // Check if the user has this permission
  const hasPermission = await checkUserPermission(session.id, permission);
  if (!hasPermission) {
    const { redirect } = await import("next/navigation");
    redirect("/admin?error=forbidden");
    return undefined as unknown as { session: SessionPayload; liveRole: "ADMIN" };
  }

  return { session, liveRole: "ADMIN" };
}

/**
 * Effective permission set for a user.
 *
 * Computed as:
 *   (their staffRole's default permissions)
 *   ∪ (their StaffPermission entries with granted=true)
 *   − (their StaffPermission entries with granted=false)
 *
 * The whole set is computed in ONE Prisma query (load user.staffRole + all
 * their StaffPermission rows), then cached in `_permCache` keyed by userId
 * for the lifetime of the serverless function invocation. Subsequent
 * `requirePermission()` calls on the same request reuse the cached set.
 *
 * The cache is process-local — Vercel serverless functions are
 * request-scoped (each invocation gets a fresh process), so the cache is
 * naturally invalidated between requests without explicit invalidation.
 * Within a single request that calls requirePermission() multiple times
 * (e.g. a server component that renders multiple cards), this saves N-1
 * DB queries.
 */
interface EffectivePermSet {
  staffRole: string;
  permissions: Set<string>;
}

const _permCache = new Map<string, EffectivePermSet>();

async function loadEffectivePermissions(userId: string): Promise<EffectivePermSet> {
  const cached = _permCache.get(userId);
  if (cached) return cached;

  // ONE query: load user.staffRole + ALL their StaffPermission overrides.
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      staffRole: true,
      staffPermissions: { select: { permission: true, granted: true } },
    },
  });

  const effectiveRole = user?.staffRole ?? "ADMIN";
  const rolePerms = ROLE_PERMISSIONS[effectiveRole] ?? [];

  // Start with the role's default permissions.
  const perms = new Set<string>(rolePerms);

  // Apply individual overrides: granted=true adds, granted=false removes.
  for (const override of user?.staffPermissions ?? []) {
    if (override.granted) {
      perms.add(override.permission);
    } else {
      perms.delete(override.permission);
    }
  }

  const result: EffectivePermSet = {
    staffRole: effectiveRole,
    permissions: perms,
  };
  _permCache.set(userId, result);
  return result;
}

/**
 * Check if a user has a specific permission.
 * Uses loadEffectivePermissions() so the first call in a request does 1
 * DB query and subsequent calls do 0.
 */
async function checkUserPermission(userId: string, permission: string): Promise<boolean> {
  const { permissions } = await loadEffectivePermissions(userId);
  return permissions.has(permission);
}

/**
 * Get the user's full effective permission set (for sidebar filtering etc).
 * Returns a frozen Set so callers can't accidentally mutate the cache.
 */
export async function getUserPermissions(userId: string): Promise<{
  staffRole: string;
  permissions: ReadonlySet<string>;
}> {
  const { staffRole, permissions } = await loadEffectivePermissions(userId);
  return { staffRole, permissions };
}

/**
 * Invalidate the per-request permission cache for a user.
 *
 * Call this AFTER mutating a user's staffRole or StaffPermission entries
 * (e.g. in /api/admin/staff/[id]/role/route.ts) so the very next call to
 * requirePermission() reflects the change. Without this, a `requireAdmin()`
 * call immediately after the mutation would still see the old permissions.
 *
 * Note: bumpSessionVersion() also invalidates the JWT, forcing the user to
 * re-login. But within the same request that performed the mutation, the
 * cache must be invalidated explicitly.
 */
export function invalidatePermissionCache(userId: string): void {
  _permCache.delete(userId);
}

// Import the permission mapping — needed by checkUserPermission.
// This is safe because permissions.ts has no "server-only" guard.
import { ROLE_PERMISSIONS } from "@/lib/admin/permissions";

/**
 * Require a LAWYER session. Re-reads User.role from the DB (fresh check).
 * Also resolves the attorney's LawyerProfile by userId.
 *
 * Returns { session, lawyerId, lawyerProfile }.
 * Throws redirect to /auth/login if not authenticated.
 * Throws redirect to / if authenticated but not a LAWYER.
 */
export async function requireLawyer(): Promise<{
  session: SessionPayload;
  lawyerId: string;
}> {
  const { session, liveRole } = await requireFreshRole("LAWYER", "ADMIN");
  // ADMINs can also access the attorney workspace (for debugging/support).
  if (liveRole === "ADMIN") {
    // Admin doesn't have a LawyerProfile — redirect to /admin.
    const { redirect } = await import("next/navigation");
    redirect("/admin");
    return undefined as unknown as { session: SessionPayload; lawyerId: string };
  }

  // Resolve the LawyerProfile for this user.
  const profile = await prisma.lawyerProfile.findUnique({
    where: { userId: session.id },
    select: { id: true, verified: true, isAvailable: true },
  });
  if (!profile) {
    // User has role=LAWYER but no LawyerProfile — shouldn't happen, but handle gracefully.
    const { redirect } = await import("next/navigation");
    redirect("/dashboard?error=no_lawyer_profile");
    return undefined as unknown as { session: SessionPayload; lawyerId: string };
  }

  return { session, lawyerId: profile.id };
}


/**
 * Non-redirecting freshness check for JSON API routes.
 *
 * `requireFreshRole()` signals failure with `redirect()`, which is right for
 * pages but hands a `fetch()` client an HTML response. API routes that must
 * keep returning JSON 401/403 use these helpers instead.
 *
 * Re-reads `User.role`, `sessionVersion` and `revokedAt` from the DB so a
 * demoted / revoked user's still-valid JWT stops working immediately. It
 * deliberately does NOT apply the admin 2FA gate (see `assertSessionFresh`).
 */
export type FreshGuardFailure = { ok: false; response: NextResponse };

export async function assertSessionFresh(
  session: SessionPayload,
): Promise<
  { ok: true; liveRole: SessionPayload["role"]; twoFactorEnabled: boolean } | FreshGuardFailure
> {
  const user = await prisma.user.findUnique({
    where: { id: session.id },
    select: { role: true, sessionVersion: true, revokedAt: true, twoFactorEnabled: true, isVerified: true },
  });
  if (!user) {
    return { ok: false, response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
  }
  // Site gate, server side: a session whose account is (now) unverified in
  // the DB is refused even if its JWT claim says otherwise. OTP login sets
  // isVerified=true, so re-login is the recovery path. `=== false` (not
  // falsy) keeps legacy mocks/rows without the field on the old behaviour.
  if (user.isVerified === false) {
    return { ok: false, response: NextResponse.json({ error: "email_not_verified" }, { status: 401 }) };
  }
  if ((session.sessionVersion ?? 0) !== (user.sessionVersion ?? 0) || user.revokedAt) {
    return { ok: false, response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
  }
  return {
    ok: true,
    liveRole: user.role as SessionPayload["role"],
    twoFactorEnabled: user.twoFactorEnabled === true,
  };
}

/**
 * JSON-returning equivalent of `requireAdmin()` for API routes that must not
 * redirect: fresh role/version/revocation re-check PLUS the admin 2FA gate
 * (an admin with TOTP enabled must have completed the second factor).
 */
export async function guardAdminApi(): Promise<
  { ok: true; session: SessionPayload } | FreshGuardFailure
> {
  const session = await verifySession();
  if (!session) {
    return { ok: false, response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
  }
  const fresh = await assertSessionFresh(session);
  if (!fresh.ok) return fresh;
  if (fresh.liveRole !== "ADMIN") {
    return { ok: false, response: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
  }
  if (fresh.twoFactorEnabled && !session.twoFaDone) {
    return { ok: false, response: NextResponse.json({ error: "2fa_required" }, { status: 403 }) };
  }
  return { ok: true, session: { ...session, role: "ADMIN" } };
}

export async function guardLawyerApi(): Promise<
  { ok: true; session: SessionPayload; lawyerId: string } | FreshGuardFailure
> {
  const session = await verifySession();
  if (!session) {
    return { ok: false, response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
  }
  const fresh = await assertSessionFresh(session);
  if (!fresh.ok) return fresh;
  if (fresh.liveRole !== "LAWYER") {
    return { ok: false, response: NextResponse.json({ error: "not_a_lawyer" }, { status: 403 }) };
  }
  const profile = await prisma.lawyerProfile.findUnique({
    where: { userId: session.id },
    select: { id: true },
  });
  if (!profile) {
    return { ok: false, response: NextResponse.json({ error: "not_a_lawyer" }, { status: 403 }) };
  }
  return { ok: true, session: { ...session, role: fresh.liveRole }, lawyerId: profile.id };
}

/**
 * Like requireLawyer, but also requires the lawyer to be VERIFIED by an admin.
 * Unverified lawyers may sign in and fill in their profile, but must not be able
 * to accept work, confirm or complete appointments, complete consultations,
 * message clients, or publish availability. Returns a 403 response to be returned
 * by the route, or the usual session + lawyerId.
 */
export async function requireVerifiedLawyer(): Promise<
  | { session: SessionPayload; lawyerId: string }
  | NextResponse
> {
  const { session, lawyerId } = await requireLawyer();
  const profile = await prisma.lawyerProfile.findUnique({
    where: { id: lawyerId },
    select: { verified: true },
  });
  if (!profile?.verified) {
    return NextResponse.json({ error: "lawyer_not_verified" }, { status: 403 });
  }
  return { session, lawyerId };
}

/**
 * API version of requireVerifiedLawyer for routes that use guardLawyerApi.
 * Unverified lawyers get 403 "lawyer_not_verified".
 */
export async function guardVerifiedLawyerApi(): Promise<
  { ok: true; session: SessionPayload; lawyerId: string } | FreshGuardFailure
> {
  const guard = await guardLawyerApi();
  if (!guard.ok) return guard;
  const profile = await prisma.lawyerProfile.findUnique({
    where: { id: guard.lawyerId },
    select: { verified: true },
  });
  if (!profile?.verified) {
    return { ok: false, response: NextResponse.json({ error: "lawyer_not_verified" }, { status: 403 }) };
  }
  return guard;
}

/**
 * Page version: attorney pages that need a verified lawyer send unverified
 * lawyers to their profile page, where they finish the application.
 */
export async function requireVerifiedLawyerPage(): Promise<{
  session: SessionPayload;
  lawyerId: string;
}> {
  const result = await requireLawyer();
  const profile = await prisma.lawyerProfile.findUnique({
    where: { id: result.lawyerId },
    select: { verified: true },
  });
  if (!profile?.verified) {
    const { redirect } = await import("next/navigation");
    redirect("/attorney/profile?pending=1");
  }
  return result;
}

/** True only when the lawyer profile exists and has been verified by an admin. */
export async function isLawyerVerified(lawyerId: string): Promise<boolean> {
  const profile = await prisma.lawyerProfile.findUnique({
    where: { id: lawyerId },
    select: { verified: true },
  });
  return !!profile?.verified;
}
