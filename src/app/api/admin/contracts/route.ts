import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { guardContracts } from "@/lib/legal-agreements/admin-guard";
import { handleAgreementError } from "@/lib/legal-agreements/http";
import {
  createDispatch,
  listDispatches,
} from "@/lib/legal-agreements/service";
import {
  createDispatchSchema,
  listContractsQuerySchema,
} from "@/lib/legal-agreements/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/admin/contracts — sent-contracts ledger (contracts:read). */
export async function GET(req: NextRequest) {
  try {
    const guard = await guardContracts("contracts:read", req);
    if (!guard.ok) return guard.response;
    const parsed = listContractsQuerySchema.safeParse({
      search: req.nextUrl.searchParams.get("search") ?? undefined,
      status: req.nextUrl.searchParams.get("status") ?? undefined,
      page: req.nextUrl.searchParams.get("page") ?? undefined,
    });
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_request" }, { status: 400 });
    }
    const result = await listDispatches({
      search: parsed.data.search,
      status: parsed.data.status,
      page: parsed.data.page,
      pageSize: 20,
    });
    return NextResponse.json(result);
  } catch (e) {
    return handleAgreementError("admin:contracts-list", e);
  }
}

/** POST /api/admin/contracts — create a DRAFT from a template (contracts:manage). */
export async function POST(req: NextRequest) {
  try {
    const guard = await guardContracts("contracts:manage", req);
    if (!guard.ok) return guard.response;
    const denied = await enforceRateLimit(req, {
      bucket: "admin-contracts-create",
      identity: guard.session.id,
      perMinute: 10,
      perHour: 60,
    });
    if (denied) return denied;
    const body = createDispatchSchema.parse(await req.json());
    const dispatch = await createDispatch(
      { templateSlug: body.templateSlug, fields: body.fields, expiryDays: body.expiryDays },
      guard.actor,
    );
    return NextResponse.json({ ok: true, dispatch }, { status: 201 });
  } catch (e) {
    return handleAgreementError("admin:contracts-create", e);
  }
}
