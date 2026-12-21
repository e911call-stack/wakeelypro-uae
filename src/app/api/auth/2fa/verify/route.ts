import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertSessionFresh } from "@/lib/session-server";
import { verifySession, createSessionCookie, sessionCookieOptions, SESSION_COOKIE_NAME } from "@/lib/auth";
import { handleApiError } from "@/lib/api-error";
import { checkRateLimitAsync } from "@/lib/rate-limit";
import { verifyTotpOrBackupCode } from "@/lib/totp";
import { decryptTotpSecret, encryptTotpSecret, needsLazyUpgrade } from "@/lib/crypto-2fa";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";

// Sprint 4 (audit H4): accepts a 6-digit TOTP or a 9-char backup code
const Schema = z.object({
  code: z.string().trim().min(1).max(10),
});

/**
 * POST /api/auth/2fa/verify   body: { code: "123456" | "XXXX-XXXX" }
 *
 * Second-factor challenge issued after email-OTP login for accounts with 2FA
 * enabled. Verifies the TOTP (or a one-time backup code), then re-issues the
 * session JWT with `twoFaDone: true` (and without `twoFaPending`) so admin
 * pages/APIs accept the session again.
 *
 * Rate limited aggressively: 5 attempts/min, 20/hour per account. Every
 * failure is audited.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await verifySession();
    if (!session) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    // M11: a revoked / session-bumped account must not be able to mint a fresh
    // `twoFaDone` cookie. NOTE: do NOT use requireFreshRole() here — it
    // redirects an admin who has 2FA enabled but twoFaDone=false to
    // /auth/verify-2fa, which is exactly the state of every caller of this
    // endpoint (redirect loop). assertSessionFresh() has no 2FA gate.
    const fresh = await assertSessionFresh(session);
    if (!fresh.ok) return fresh.response;

    const rl = await checkRateLimitAsync(`2fa-verify:${session.id}`, { perMinute: 5, perHour: 20 });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "rate_limited", retryAfter: rl.retryAfter },
        { status: 429, headers: { "Retry-After": String(rl.retryAfter ?? 60) } },
      );
    }

    const parsed = Schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_code" }, { status: 400 });
    }
    const { code } = parsed.data;

    const user = await prisma.user.findUnique({
      where: { id: session.id },
      select: { twoFactorSecret: true, twoFactorEnabled: true, twoFactorBackupCodes: true },
    });
    if (!user || !user.twoFactorEnabled) {
      return NextResponse.json({ error: "not_enabled" }, { status: 400 });
    }

    const backupHashes = Array.isArray(user.twoFactorBackupCodes)
      ? (user.twoFactorBackupCodes as string[])
      : null;

    // F9: stored secret is AES-256-GCM encrypted — decrypt before verifying.
    // A legacy plaintext seed (pre-deploy enrollment) still verifies; on
    // success it is lazily re-encrypted below.
    let plainSecret: string | null = null;
    if (user.twoFactorSecret) {
      try {
        plainSecret = decryptTotpSecret(user.twoFactorSecret);
      } catch (e) {
        console.error("[2fa-verify] secret decryption failed — failing closed:", e instanceof Error ? e.message : String(e));
        return NextResponse.json({ error: "invalid_code" }, { status: 401 });
      }
    }

    const result = verifyTotpOrBackupCode(plainSecret, code, backupHashes);
    if (!result.ok) {
      await audit("auth.2fa_verify_failed", "User", session.id, {
        actorId: session.id,
        ok: false,
        reasonCode: "bad_code",
      }).catch(() => {});
      return NextResponse.json({ error: "invalid_code" }, { status: 401 });
    }

    // F9 lazy migration: upgrade a legacy plaintext seed to encrypted at rest.
    if (user.twoFactorSecret && needsLazyUpgrade(user.twoFactorSecret)) {
      try {
        await prisma.user.update({
          where: { id: session.id },
          data: { twoFactorSecret: encryptTotpSecret(plainSecret!) },
        });
      } catch (e) {
        // Non-fatal — verification already succeeded; retry next login.
        console.warn("[2fa-verify] lazy re-encryption skipped:", e instanceof Error ? e.message : String(e));
      }
    }

    // Consume a backup code if one was used.
    if (result.usedBackupCode) {
      await prisma.user.update({
        where: { id: session.id },
        data: { twoFactorBackupCodes: result.remainingBackupHashes ?? [] },
      });
    }

    await audit("auth.2fa_verify_succeeded", "User", session.id, {
      actorId: session.id,
      ok: true,
      reasonCode: result.usedBackupCode ? "used_backup_code" : "used_totp",
    }).catch(() => {});

    // Re-issue the session JWT: pending cleared, done set.
    const payload = { ...session, twoFaPending: undefined, twoFaDone: true };
    const token = await createSessionCookie(payload);
    if (!token) {
      return NextResponse.json({ error: "not_configured" }, { status: 500 });
    }

    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions());
    return res;
  } catch (e: unknown) {
    return handleApiError("auth:2fa-verify", e);
  }
}
