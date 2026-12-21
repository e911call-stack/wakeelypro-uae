import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { SessionPayload } from "@/lib/auth";

/**
 * Optional registration data captured from the /auth/register form.
 *
 * When present, the user is created with this `name`/`phone` instead of the
 * email-split fallback, and (for LAWYER) the LawyerProfile is created with
 * the attorney's real bar number / specialties / cities instead of a
 * placeholder `PENDING-xxxxxxxx`.
 *
 * The shape mirrors `PendingRegistrationData` in src/lib/pending-registration.ts
 * — duplicated here as a struct type so we don't pull a "server-only" module
 * into a place that wants to mock it for tests.
 */
export interface RegistrationData {
  email: string;
  name: string;
  phone?: string;
  role: "CITIZEN" | "LAWYER";
  lawyerProfile?: {
    barNumber: string;
    specialties: string[];
    cities: string[];
    yearsExperience: number;
    languages?: string[];
    bio?: string;
  };
}

/**
 * Operator-configured Super Admin emails — the bootstrap path for the FIRST
 * Super Admin on a system that has none.
 *
 * Why this exists: the seed creates the admin with role=ADMIN but NO
 * staffRole. Under the Phase-12 RBAC, a plain ADMIN does NOT get the
 * staff:manage / roles:manage / settings:write / security:manage
 * permissions (those are SUPER_ADMIN-only), so a freshly deployed system
 * has no account that can manage staff, roles or settings — a lockout with
 * no in-app escape hatch. The only previous fix was re-running the seed
 * from a terminal, which the non-technical owner cannot do.
 *
 * With this env var set (Vercel → Environment Variables → redeploy), the
 * matching email is elevated to role=ADMIN + staffRole=SUPER_ADMIN on its
 * next login — for an existing account OR a brand-new one. Treating the
 * variable as the source of truth: addresses are removed from the set only
 * by the operator (removing the env var stops FUTURE elevations but never
 * downgrades an account that was already elevated — do that from the admin
 * UI).
 *
 * Security: elevation sources are (1) SUPER_ADMIN_EMAILS / ADMIN_SEED_EMAIL
 * — editable only by whoever can edit the project's env vars (the Vercel
 * owner), and (2) REPO_BOOTSTRAP_SUPER_ADMIN_EMAILS below — editable only by
 * whoever can push to this repo (again the owner). Normal users cannot
 * self-elevate: controlling an inbox alone is not enough unless that address
 * is listed by the owner.
 */
/**
 * Owner-declared bootstrap Super Admin emails, committed to the repo (the
 * owner explicitly designated these accounts as Super Admin on 2026-12-15
 * and cannot be asked to configure env vars). Same elevation rules as
 * SUPER_ADMIN_EMAILS: listed emails are promoted at login; removing an
 * address stops FUTURE elevations but never downgrades an account that was
 * already elevated. To retire this list once SUPER_ADMIN_EMAILS is set in
 * Vercel, delete the addresses below (or leave it — it is harmless while
 * those inboxes stay under owner control).
 */
const REPO_BOOTSTRAP_SUPER_ADMIN_EMAILS: string[] = [
  "hamad@kafeely.com", // owner account — must log in as Super Admin
];

function isConfiguredSuperAdminEmail(email: string): boolean {
  const raw = process.env.SUPER_ADMIN_EMAILS ?? "";
  const list = raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  // ADMIN_SEED_EMAIL is the seeded admin — the FIRST Super Admin by design
  // (prisma/seed.ts). The seed does NOT run on Vercel deploys
  // (scripts/vercel-build.sh runs migrations + build only), so a deploy-time
  // promotion can never happen there. Elevating it at login makes the seeded
  // admin recover from the plain-ADMIN lockout with zero configuration:
  // the variable is already required for the admin to log in at all
  // (VERCEL_ENV_VARS.md), so no new env var is needed.
  const seed = process.env.ADMIN_SEED_EMAIL?.trim().toLowerCase();
  if (seed) list.push(seed);
  for (const e of REPO_BOOTSTRAP_SUPER_ADMIN_EMAILS) {
    const v = e.trim().toLowerCase();
    if (v) list.push(v);
  }
  return list.includes(email);
}

/**
 * Upsert a Prisma `User` row from a verified email address.
 *
 * Behaviour:
 *   - Email is the canonical identifier.
 *   - `phone` is a required unique column on User (legacy from the phone-OTP
 *     era). Email-only users get a placeholder that can never collide with a
 *     real phone number, UNLESS the caller provides `registrationData.phone`,
 *     in which case that's used (still subject to the unique constraint).
 *   - First-time login creates a CITIZEN (or LAWYER if `requestedRole=LAWYER`
 *     is explicitly passed). ADMIN role is NEVER created here — admins are
 *     seeded via prisma/seed.ts.
 *   - Existing users keep their role (ADMIN stays ADMIN).
 *   - When `registrationData` is provided (from /auth/register's pending cookie),
 *     the user is created with the captured `name` instead of email-split, and
 *     (for LAWYER) the LawyerProfile is created with the captured bar number /
 *     specialties / cities / years of experience — not a placeholder.
 *
 * Concurrent-create race (P2002 on email) is handled: if two parallel OTP
 * verifications for a brand-new email both try to create, the loser attaches
 * to the row the winner just created instead of failing.
 */
export async function upsertUserFromEmail(input: {
  email: string;
  requestedRole?: "CITIZEN" | "LAWYER";
  registrationData?: RegistrationData;
}): Promise<SessionPayload> {
  const email = input.email.trim().toLowerCase();
  if (!email) throw new Error("no_email");

  const requestedRole = input.requestedRole === "LAWYER" ? "LAWYER" : "CITIZEN";
  // Prefer the name captured on the register form, fall back to the local-part
  // of the email for the legacy login flow (which doesn't collect a name).
  const name = input.registrationData?.name?.trim() || email.split("@")[0];

  // Look up by email first.
  let user = await prisma.user.findUnique({ where: { email } });
  let isNewUser = false;

  if (user) {
    // Update — preserve existing role (ADMIN stays ADMIN). If the caller passed
    // registration data (e.g. the user is re-verifying with a new name), update
    // the name + isVerified flag.
    //
    // Bootstrap: SUPER_ADMIN_EMAILS promotes the configured email to
    // Super Admin here, so the owner recovers a locked-out admin panel by
    // setting one env var and logging in. The write (and the sessionVersion
    // bump that forces other devices to re-login) only happens when the row
    // actually changes.
    const elevate = isConfiguredSuperAdminEmail(email);
    const needsElevation = elevate && (user.role !== "ADMIN" || user.staffRole !== "SUPER_ADMIN");
    user = await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(needsElevation
          ? {
              role: "ADMIN",
              staffRole: "SUPER_ADMIN",
              sessionVersion: { increment: 1 },
            }
          : {}),
        // Only change the stored name when the user actually supplied one.
        // The email-prefix fallback is for brand-new accounts only; using it
        // here overwrote real names on every login.
        ...(input.registrationData?.name?.trim()
          ? { name: input.registrationData.name.trim() }
          : {}),
        isVerified: true,
        ...(input.registrationData?.phone ? { phone: input.registrationData.phone } : {}),
      },
    });
  } else {
    // Create — only CITIZEN or LAWYER from metadata, never ADMIN … unless the
    // email is configured in SUPER_ADMIN_EMAILS (the bootstrap path above).
    isNewUser = true;
    const elevate = isConfiguredSuperAdminEmail(email);
    try {
      user = await prisma.user.create({
        data: {
          email,
          // `phone` is required + unique. If the caller passed a real phone,
          // use it; otherwise fall back to a placeholder that can't collide
          // with a real phone number.
          phone: input.registrationData?.phone?.trim() || `email-${email}`,
          name,
          role: elevate ? "ADMIN" : requestedRole,
          ...(elevate ? { staffRole: "SUPER_ADMIN" } : {}),
          language: "ar",
          isVerified: true,
        },
      });
    } catch (e) {
      const isRaceConflict =
        e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
      if (!isRaceConflict) throw e;

      // Concurrent create race — another request beat us to it. Attach.
      const winner = await prisma.user.findUnique({ where: { email } });
      if (!winner) throw e;

      user = await prisma.user.update({
        where: { id: winner.id },
        data: {
          ...(input.registrationData?.name?.trim() ? { name } : {}),
          isVerified: true,
        },
      });
    }
  }

  // If this is a new LAWYER user, auto-create a LawyerProfile. If the caller
  // passed registration data (from /auth/register), use the captured bar
  // number / specialties / cities / years — otherwise fall back to a placeholder
  // profile (legacy login flow).
  if (isNewUser && user.role === "LAWYER") {
    const regLawyer = input.registrationData?.lawyerProfile;
    try {
      await prisma.lawyerProfile.create({
        data: {
          userId: user.id,
          barNumber: regLawyer?.barNumber?.trim() || `PENDING-${user.id.slice(-8)}`,
          bio: regLawyer?.bio
            ? { ar: regLawyer.bio, en: regLawyer.bio }
            : { ar: "", en: "" },
          specialties: regLawyer?.specialties ?? [],
          cities: regLawyer?.cities ?? [],
          hourlyRate: 0,
          yearsExperience: regLawyer?.yearsExperience ?? 0,
          languages: (regLawyer?.languages as Array<"ar" | "en"> | undefined) ?? ["ar"],
          verified: false, // admin must verify before the lawyer appears publicly
          isAvailable: false, // not available until profile is complete + verified
          rating: 0,
          totalReviews: 0,
        },
      });
    } catch (e) {
      // If LawyerProfile already exists (race), ignore.
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) {
        console.error("[auth-user] failed to create LawyerProfile:", e instanceof Error ? e.message : String(e));
      }
    }
  }

  // Lawyers need their LawyerProfile id in the session: matter, consultation
  // and appointment checks compare it with the assigned lawyer.
  let lawyerId: string | undefined;
  if (user.role === "LAWYER") {
    const profile = await prisma.lawyerProfile.findUnique({
      where: { userId: user.id },
      select: { id: true },
    });
    lawyerId = profile?.id;
  }

  return {
    id: user.id,
    name: user.name,
    role: user.role as SessionPayload["role"],
    phone: user.phone,
    email: user.email ?? undefined,
    ...(lawyerId ? { lawyerId } : {}),
    sessionVersion: user.sessionVersion,
    // Site-gate claim (see SessionPayload.isVerified): both branches above
    // set isVerified=true — existing users on OTP login, new users on create.
    isVerified: user.isVerified === true,
    // 2FA: admins with TOTP enabled must complete the second factor before
    // the session is usable for admin pages/APIs. The flag rides in the JWT;
    // /api/auth/2fa/verify re-issues the token without it after a valid code.
    ...(user.role === "ADMIN" && user.twoFactorEnabled ? { twoFaPending: true } : {}),
  };
}
