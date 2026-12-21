import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { generateTotpSecret, otpauthUrl } from "@/lib/totp";
import { encryptTotpSecret } from "@/lib/crypto-2fa";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";

/**
 * POST /api/admin/2fa/setup
 *
 * Step 1 of admin 2FA: generate a fresh TOTP secret for the logged-in admin
 * and return it as (a) a Base32 string for manual entry and (b) an
 * otpauth:// URL that authenticator apps (Google Authenticator, Authy,
 * 1Password...) accept.
 *
 * F9: the secret is stored ENCRYPTED (AES-256-GCM, TWO_FACTOR_ENCRYPTION_KEY).
 * A DB read exposure no longer yields a usable second factor. The plaintext
 * secret exists only in this response — the admin scans it into their
 * authenticator app and it is never stored raw.
 *
 * The secret is stored immediately but `twoFactorEnabled` stays false —
 * nothing changes until /api/admin/2fa/enable verifies a live code.
 * Calling setup again simply replaces the pending secret.
 */
export async function POST() {
  try {
    const { session } = await requireAdmin();

    const user = await prisma.user.findUnique({
      where: { id: session.id },
      select: { email: true, twoFactorEnabled: true },
    });
    if (!user) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    if (user.twoFactorEnabled) {
      return NextResponse.json(
        { error: "already_enabled", message: "2FA is already active. Disable it first if you want to re-enroll." },
        { status: 400 },
      );
    }

    const secret = generateTotpSecret();
    let storedSecret: string;
    try {
      storedSecret = encryptTotpSecret(secret);
    } catch {
      // Fail closed: no key in production → refuse to store a plaintext seed.
      return NextResponse.json(
        {
          error: "2fa_key_missing",
          message: "Server-side 2FA encryption is not configured (TWO_FACTOR_ENCRYPTION_KEY). Set it and retry — 2FA cannot be enrolled without it.",
        },
        { status: 503 },
      );
    }
    await prisma.user.update({
      where: { id: session.id },
      data: { twoFactorSecret: storedSecret },
    });

    const account = user.email ?? session.phone;
    await audit("admin.2fa_setup_started", "User", session.id, { actorId: session.id }).catch(() => {});

    return NextResponse.json({
      secret,
      otpauthUrl: otpauthUrl(secret, account),
      instructions: {
        ar: "أضف الحساب في تطبيق المصادقة (Google Authenticator أو مشابه) بمسح الرمز أو إدخال المفتاح يدوياً، ثم أدخل الرمز المكوّن من 6 أرقام لتأكيد التفعيل.",
        en: "Add the account to your authenticator app (Google Authenticator or similar) by scanning the QR or typing the key, then enter the 6-digit code to confirm.",
      },
    });
  } catch (e: unknown) {
    return handleApiError("admin:2fa-setup", e);
  }
}
