import {NextRequest, NextResponse} from "next/server";
import {z} from "zod";
import {prisma} from "@/lib/db";
import {requirePermission, bumpSessionVersion, invalidatePermissionCache} from "@/lib/session-server";
import {STAFF_ROLES} from "@/lib/admin/permissions";
import {audit} from "@/lib/audit";
import {handleApiError} from "@/lib/api-error";

export const runtime = "nodejs";

const Schema = z.object({
  userId: z.string().min(1),
  staffRole: z.enum([...STAFF_ROLES.filter((r) => r !== "SUPER_ADMIN")] as [string, ...string[]]),
});

export async function POST(req: NextRequest) {
  try {
    // Granular permission: only SUPER_ADMIN / ADMIN with staff:manage can promote.
    const { session } = await requirePermission("staff:manage");
    const body = await req.json();
    const parsed = Schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });

    const target = await prisma.user.findUnique({ where: { id: parsed.data.userId }, select: { id: true, name: true, role: true, staffRole: true } });
    if (!target) return NextResponse.json({ error: "not_found" }, { status: 404 });
    if (target.role === "ADMIN") return NextResponse.json({ error: "already_admin" }, { status: 409 });
    if (target.staffRole === "SUPER_ADMIN") return NextResponse.json({ error: "cannot_modify_super_admin" }, { status: 403 });

    await prisma.user.update({
      where: { id: parsed.data.userId },
      data: { role: "ADMIN", staffRole: parsed.data.staffRole },
    });
    // Force re-login (JWT invalidation) + clear per-request cache so any
    // subsequent requirePermission() call in this same request reflects
    // the new role.
    await bumpSessionVersion(parsed.data.userId);
    invalidatePermissionCache(parsed.data.userId);

    await audit("staff.promoted", "User", parsed.data.userId, {
      actorId: session.id, ok: true, reasonCode: "staff_promote",
      before: { role: target.role, staffRole: target.staffRole },
      after: { role: "ADMIN", staffRole: parsed.data.staffRole },
      metadata: { targetName: target.name },
    });
    return NextResponse.json({ ok: true, message: `${target.name} promoted to ${parsed.data.staffRole}.` });
  } catch (e) { return handleApiError("admin:staff-promote", e); }
}
