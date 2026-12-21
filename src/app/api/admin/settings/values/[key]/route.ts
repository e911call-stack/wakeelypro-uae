import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/session-server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { invalidateSettingsCache } from "@/lib/admin/settings";
import { audit } from "@/lib/audit";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";

const Schema = z.object({ value: z.string().min(1).max(10000) });

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ key: string }> },
) {
  try {
    const { session } = await requirePermission("settings:write");
    const denied = await enforceRateLimit(req, { bucket: "admin-setting-write", identity: session.id, perMinute: 20, perHour: 100 });
    if (denied) return denied;
    const { key } = await params;
    const body = await req.json();
    const parsed = Schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });

    const setting = await prisma.platformSetting.findUnique({ where: { key } });
    if (!setting) return NextResponse.json({ error: "not_found" }, { status: 404 });

    await prisma.platformSetting.update({
      where: { key },
      data: { value: parsed.data.value, updatedById: session.id },
    });
    // Invalidate the cache so the new value is visible immediately.
    invalidateSettingsCache();

    await audit("setting.changed", "PlatformSetting", setting.id, {
      actorId: session.id, ok: true, reasonCode: "setting_change",
      before: { value: setting.value }, after: { value: parsed.data.value },
      metadata: { key, label: setting.label },
    });

    return NextResponse.json({ ok: true, message: `Setting "${setting.label}" updated.` });
  } catch (e) { return handleApiError("admin:setting-update", e); }
}
