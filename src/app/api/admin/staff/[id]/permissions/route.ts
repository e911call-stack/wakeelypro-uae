import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission, bumpSessionVersion, invalidatePermissionCache } from "@/lib/session-server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";

const Schema = z.object({ permission: z.string().min(1), granted: z.boolean() });

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { session } = await requirePermission("staff:manage");
    const denied = await enforceRateLimit(req, { bucket: "admin-staff-perms", identity: session.id, perMinute: 10, perHour: 50 });
    if (denied) return denied;
    const { id: userId } = await params;
    const body = await req.json();
    const parsed = Schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });

    await prisma.staffPermission.upsert({
      where: { userId_permission: { userId, permission: parsed.data.permission } },
      update: { granted: parsed.data.granted },
      create: { userId, permission: parsed.data.permission, granted: parsed.data.granted },
    });
    await bumpSessionVersion(userId);
    invalidatePermissionCache(userId);

    await audit("staff.permission_changed", "StaffPermission", userId, {
      actorId: session.id, ok: true, reasonCode: "permission_override",
      after: { permission: parsed.data.permission, granted: parsed.data.granted },
    });
    return NextResponse.json({ ok: true });
  } catch (e) { return handleApiError("admin:staff-perm", e); }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { session } = await requirePermission("staff:manage");
    const denied = await enforceRateLimit(req, { bucket: "admin-staff-perms", identity: session.id, perMinute: 10, perHour: 50 });
    if (denied) return denied;
    const { id: userId } = await params;
    const { searchParams } = new URL(req.url);
    const permission = searchParams.get("permission");
    if (!permission) return NextResponse.json({ error: "invalid_request" }, { status: 400 });

    await prisma.staffPermission.delete({
      where: { userId_permission: { userId, permission } },
    });
    await bumpSessionVersion(userId);
    invalidatePermissionCache(userId);

    await audit("staff.permission_removed", "StaffPermission", userId, {
      actorId: session.id, ok: true, reasonCode: "permission_override_removed",
      metadata: { permission },
    });
    return NextResponse.json({ ok: true });
  } catch (e) { return handleApiError("admin:staff-perm-delete", e); }
}
