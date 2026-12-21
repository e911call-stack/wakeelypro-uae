import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission, bumpSessionVersion, invalidatePermissionCache } from "@/lib/session-server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { STAFF_ROLES } from "@/lib/admin/permissions";
import { audit } from "@/lib/audit";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";

const Schema = z.object({ staffRole: z.enum([...STAFF_ROLES] as [string, ...string[]]) });

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { session } = await requirePermission("staff:manage");
    const denied = await enforceRateLimit(req, { bucket: "admin-staff-role", identity: session.id, perMinute: 10, perHour: 50 });
    if (denied) return denied;
    const { id: targetId } = await params;
    const body = await req.json();
    const parsed = Schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });

    const target = await prisma.user.findUnique({ where: { id: targetId }, select: { id: true, name: true, role: true, staffRole: true } });
    if (!target) return NextResponse.json({ error: "not_found" }, { status: 404 });
    if (target.role !== "ADMIN") return NextResponse.json({ error: "not_admin" }, { status: 400 });

    await prisma.user.update({ where: { id: targetId }, data: { staffRole: parsed.data.staffRole } });
    await bumpSessionVersion(targetId); // Force re-login so the new role takes effect
    invalidatePermissionCache(targetId);

    await audit("staff.role_changed", "User", targetId, {
      actorId: session.id, ok: true, reasonCode: "staff_role_change",
      before: { staffRole: target.staffRole }, after: { staffRole: parsed.data.staffRole },
      metadata: { targetName: target.name },
    });
    return NextResponse.json({ ok: true, message: `Role set to ${parsed.data.staffRole}.` });
  } catch (e) { return handleApiError("admin:staff-role", e); }
}
