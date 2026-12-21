import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { guardContracts } from "@/lib/legal-agreements/admin-guard";
import { handleAgreementError } from "@/lib/legal-agreements/http";
import { getTemplateRow, updateTemplateBody } from "@/lib/legal-agreements/service";
import { templateUpdateSchema } from "@/lib/legal-agreements/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — one template (full body) for the editor. contracts:read. */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const guard = await guardContracts("contracts:read", req);
    if (!guard.ok) return guard.response;
    const { slug } = await params;
    const row = await getTemplateRow(slug);
    if (!row) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json({ template: row });
  } catch (e) {
    return handleAgreementError("admin:contracts-template-get", e);
  }
}

/**
 * PATCH — edit template body/title (Super Admins only: contracts:manage).
 * Version-incrementing + optimistic-locked. Existing dispatches keep
 * their own snapshots and are unaffected.
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const guard = await guardContracts("contracts:manage", req);
    if (!guard.ok) return guard.response;
    const denied = await enforceRateLimit(req, {
      bucket: "admin-contracts-template-edit",
      identity: guard.session.id,
      perMinute: 10,
      perHour: 60,
    });
    if (denied) return denied;
    const { slug } = await params;
    const body = templateUpdateSchema.parse(await req.json());
    const template = await updateTemplateBody(
      slug,
      { titleAr: body.titleAr, body: body.body, expectedVersion: body.expectedVersion },
      guard.actor,
    );
    return NextResponse.json({ ok: true, template });
  } catch (e) {
    return handleAgreementError("admin:contracts-template-edit", e);
  }
}
