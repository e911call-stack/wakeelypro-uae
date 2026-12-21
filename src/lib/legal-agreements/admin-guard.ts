import "server-only";
import { NextResponse } from "next/server";
import { guardAdminApi, getUserPermissions } from "@/lib/session-server";
import { clientIpFrom } from "@/lib/rate-limit";
import type { SessionPayload } from "@/lib/auth";

/**
 * Admin guard for Legal Agreements APIs.
 *
 * Layers (all must pass):
 *  1. guardAdminApi() — fresh DB role ADMIN + sessionVersion + 2FA done
 *     (2FA-enforced: guardAdminApi returns 403 2fa_required otherwise).
 *  2. Granular permission — contracts:read to view the ledger,
 *     contracts:manage (SUPER_ADMIN by default) to produce/edit/send.
 *
 * Returns { session, actor } or a ready-to-return NextResponse.
 */
export async function guardContracts(
  permission: "contracts:read" | "contracts:manage",
  req: Request,
): Promise<
  | { ok: true; session: SessionPayload; actor: { actorId: string; ip: string | null; userAgent: string | null } }
  | { ok: false; response: NextResponse }
> {
  const guard = await guardAdminApi();
  if (!guard.ok) return { ok: false, response: guard.response };
  const { permissions } = await getUserPermissions(guard.session.id);
  if (!permissions.has(permission)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "forbidden", message: "ليس لديك صلاحية إدارة العقود والاتفاقيات" },
        { status: 403 },
      ),
    };
  }
  return {
    ok: true,
    session: guard.session,
    actor: {
      actorId: guard.session.id,
      ip: clientIpFrom(req),
      userAgent: req.headers.get("user-agent"),
    },
  };
}
