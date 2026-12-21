import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { verifyTotpOrBackupCode } from "@/lib/totp";
import { decryptTotpSecret } from "@/lib/crypto-2fa";
import { audit } from "@/lib/audit";
import { Prisma } from "@prisma/client";

export const runtime = "nodejs";

// Sprint 4 (audit H4): accepts a 6-digit TOTP or a 9-char backup code
const Schema = z.object({
  code: z.string().trim().min(1).max(10),
});

/**
 * POST /api/admin/2fa/disable   body: { code: "123456" | "XXXX-XXXX" }
 *
 * Turns 2FA off for the logged-in admin. Requires a currently-valid TOTP or
 * backup code so a stolen session alone can't disable protection. Clears the
 * secret and any remaining backup codes.
 */
export async function POST(req: NextRequest) {
  try {
    const { session } = await requireAdmin();

    const parsed = Schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_request" }, { status: 400 });
    }
    const { code } = parsed.data;

    const user = await prisma.user.findUnique({
      where: { id: session.id },
      select: { twoFactorSecret: true, twoFactorEnabled: true, twoFactorBackupCodes: true },
    });
    if (!user) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    if (!user.twoFactorEnabled) {
      return NextResponse.json({ error: "not_enabled" }, { status: 400 });
    }

    const backupHashes = Array.isArray(user.twoFactorBackupCodes)
      ? (user.twoFactorBackupCodes as string[])
      : null;

    // F9: stored secret is AES-256-GCM encrypted — decrypt before verifying.
    let plainSecret: string | null = null;
    if (user.twoFactorSecret) {
      try {
        plainSecret = decryptTotpSecret(user.twoFactorSecret);
      } catch (e) {
        console.error("[2fa-disable] secret decryption failed — failing closed:", e instanceof Error ? e.message : String(e));
        return NextResponse.json({ error: "invalid_code" }, { status: 401 });
      }
    }

    const result = verifyTotpOrBackupCode(plainSecret, code, backupHashes);
    if (!result.ok) {
      await audit("admin.2fa_disable_failed", "User", session.id, { actorId: session.id, ok: false, reasonCode: "bad_code" }).catch(() => {});
      return NextResponse.json({ error: "invalid_code" }, { status: 401 });
    }

    await prisma.user.update({
      where: { id: session.id },
      data: {
        twoFactorEnabled: false,
        twoFactorSecret: null,
        twoFactorBackupCodes: Prisma.DbNull,
      },
    });

    await audit("admin.2fa_disabled", "User", session.id, {
      actorId: session.id,
      ok: true,
      reasonCode: result.usedBackupCode ? "used_backup_code" : "used_totp",
    }).catch(() => {});

    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return handleApiError("admin:2fa-disable", e);
  }
}
