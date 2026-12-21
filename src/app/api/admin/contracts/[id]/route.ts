import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { guardContracts } from "@/lib/legal-agreements/admin-guard";
import { handleAgreementError } from "@/lib/legal-agreements/http";
import {
  getDispatch,
  listEvents,
  updateDraft,
} from "@/lib/legal-agreements/service";
import { updateDraftSchema } from "@/lib/legal-agreements/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/admin/contracts/[id] — detail + stamped event timeline. */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const guard = await guardContracts("contracts:read", req);
    if (!guard.ok) return guard.response;
    const { id } = await params;
    const dispatch = await getDispatch(id);
    if (!dispatch) return NextResponse.json({ error: "not_found" }, { status: 404 });
    const events = await listEvents(id);
    return NextResponse.json({ dispatch, events });
  } catch (e) {
    return handleAgreementError("admin:contracts-detail", e);
  }
}

/** PATCH — edit a DRAFT only (fields/body). Locked after send (409). */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const guard = await guardContracts("contracts:manage", req);
    if (!guard.ok) return guard.response;
    const denied = await enforceRateLimit(req, {
      bucket: "admin-contracts-edit",
      identity: guard.session.id,
      perMinute: 20,
      perHour: 120,
    });
    if (denied) return denied;
    const { id } = await params;
    const body = updateDraftSchema.parse(await req.json());
    const dispatch = await updateDraft(
      id,
      { titleAr: body.titleAr, fields: body.fields, body: body.body },
      guard.actor,
    );
    return NextResponse.json({ ok: true, dispatch });
  } catch (e) {
    return handleAgreementError("admin:contracts-edit", e);
  }
}
