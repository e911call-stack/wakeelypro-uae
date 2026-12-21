import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { verifyTotp, generateBackupCodes, hashToken } from "@/lib/totp";
import { decryptTotpSecret } from "@/lib/crypto-2fa";
import { createSessionCookie, sessionCookieOptions, SESSION_COOKIE_NAME } from "@/lib/auth";
import { audit } from "@/lib/audit";
import type { SessionPayload } from "@/lib/auth";

export const runtime = "nodejs";

// Sprint 4 (audit H4): Zod input validation
const Schema = z.object({
  code: z.string().trim().regex(/^\d{6}$/),
});

/**
 * POST /api/admin/2fa/enable   body: { code: "123456" }
 *
 * Step 2 of admin 2FA: verify a live TOTP code against the pending secret,
 * then activate 2FA and issue one-time backup codes (returned in plaintext
 * exactly once — only sha256 hashes are stored).
 *
 * On success the session cookie is re-issued with `twoFaDone: true` so the
 * admin doesn't get bounced to /auth/verify-2fa right after enabling.
 */
export async function POST(req: NextRequest) {
  try {
    const { session } = await requireAdmin();

    const parsed = Schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_code" }, { status: 400 });
    }
    const { code } = parsed.data;

    const user = await prisma.user.findUnique({
      where: { id: session.id },
      select: { twoFactorSecret: true, twoFactorEnabled: true },
    });
    if (!user) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    if (user.twoFactorEnabled) {
      return NextResponse.json({ error: "already_enabled" }, { status: 400 });
    }
    if (!user.twoFactorSecret) {
      return NextResponse.json({ error: "setup_required", message: "Call /api/admin/2fa/setup first." }, { status: 400 });
    }

    // F9: the stored secret is AES-256-GCM encrypted — decrypt for verification.
    let plainSecret: string;
    try {
      plainSecret = decryptTotpSecret(user.twoFactorSecret);
    } catch (e) {
      console.error("[2fa-enable] secret decryption failed — failing closed:", e instanceof Error ? e.message : String(e));
      return NextResponse.json({ error: "invalid_code" }, { status: 401 });
    }

    if (verifyTotp(plainSecret, code) === null) {
      await audit("admin.2fa_enable_failed", "User", session.id, { actorId: session.id, ok: false, reasonCode: "bad_code" }).catch(() => {});
      return NextResponse.json({ error: "invalid_code" }, { status: 401 });
    }

    const backupCodes = generateBackupCodes(8);
    const backupHashes = backupCodes.map((c) => hashToken(c));

    await prisma.user.update({
      where: { id: session.id },
      data: {
        twoFactorEnabled: true,
        twoFactorBackupCodes: backupHashes,
      },
    });

    await audit("admin.2fa_enabled", "User", session.id, { actorId: session.id, ok: true }).catch(() => {});

    // Re-issue the session so the current login is marked 2FA-verified.
    const payload: SessionPayload = { ...session, twoFaPending: undefined, twoFaDone: true };
    const token = await createSessionCookie(payload);

    const res = NextResponse.json({
      ok: true,
      backupCodes,
      warning: {
        ar: "احفظ رموز الاسترداد في مكان آمن — تُعرض مرة واحدة فقط، وكل رمز يعمل مرة واحدة إذا فقدت جهازك.",
        en: "Store the backup codes somewhere safe — they are shown ONCE and each works a single time if you lose your device.",
      },
    });
    if (token) {
      res.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions());
    }
    return res;
  } catch (e: unknown) {
    return handleApiError("admin:2fa-enable", e);
  }
}
