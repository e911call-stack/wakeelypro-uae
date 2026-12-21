import {NextRequest, NextResponse} from "next/server";
import {z} from "zod";
import {prisma} from "@/lib/db";
import {requirePermission} from "@/lib/session-server";
import {enforceRateLimit} from "@/lib/rate-limit";
import {invalidateSettingsCache} from "@/lib/admin/settings";
import {audit} from "@/lib/audit";
import {handleApiError} from "@/lib/api-error";

export const runtime = "nodejs";

const Schema = z.object({
  enabled: z.boolean(),
  errorMessageAr: z.string().optional(),
  errorMessageEn: z.string().optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ key: string }> },
) {
  try {
    const { session } = await requirePermission("settings:write");
    const denied = await enforceRateLimit(req, { bucket: "admin-flag-write", identity: session.id, perMinute: 20, perHour: 100 });
    if (denied) return denied;
    const { key } = await params;
    const body = await req.json();
    const parsed = Schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });

    const flag = await prisma.featureFlag.findUnique({ where: { key } });
    if (!flag) return NextResponse.json({ error: "not_found" }, { status: 404 });

    const isProd = process.env.NODE_ENV === "production";
    const updateData: Record<string, unknown> = { updatedById: session.id };
    if (isProd) {
      updateData.enabledProd = parsed.data.enabled;
    } else {
      updateData.enabled = parsed.data.enabled;
    }
    if (parsed.data.errorMessageAr !== undefined) updateData.errorMessageAr = parsed.data.errorMessageAr;
    if (parsed.data.errorMessageEn !== undefined) updateData.errorMessageEn = parsed.data.errorMessageEn;

    await prisma.featureFlag.update({ where: { key }, data: updateData });
    // Invalidate the in-process settings cache so the very next request
    // sees the new flag value. Without this, a long-lived serverless
    // invocation could serve the old value for up to 30s (the TTL).
    invalidateSettingsCache();

    await audit("flag.changed", "FeatureFlag", flag.id, {
      actorId: session.id, ok: true, reasonCode: "flag_toggle",
      before: { enabled: flag.enabled, enabledProd: flag.enabledProd },
      after: { enabled: parsed.data.enabled, key },
      metadata: { flagLabel: flag.label, isProd },
    });

    // For maintenance_mode, bump ALL non-admin users' session versions
    // so they're force-logged-out and the middleware re-evaluates on their
    // next request.
    if (key === "maintenance_mode") {
      try {
        await prisma.$executeRawUnsafe(
          `UPDATE "User" SET "sessionVersion" = "sessionVersion" + 1 WHERE "role"::text != $1`,
          "ADMIN"
        );
      } catch {
        // Non-fatal — the MaintenanceGate still checks the flag on each request.
      }
    }

    return NextResponse.json({ ok: true, message: `Flag "${flag.label}" ${parsed.data.enabled ? "enabled" : "disabled"}.` });
  } catch (e) { return handleApiError("admin:flag-toggle", e); }
}
