import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { enforceRateLimit } from "@/lib/rate-limit";
import { guardContracts } from "@/lib/legal-agreements/admin-guard";
import { handleAgreementError } from "@/lib/legal-agreements/http";
import { createAnnex } from "@/lib/legal-agreements/service";
import { fieldsSchema } from "@/lib/legal-agreements/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Schema = z.object({
  fields: fieldsSchema.optional(),
  expiryDays: z.number().int().min(1).max(90).optional(),
});

/**
 * POST — create an ANNEX draft linked to this contract.
 * This is the only lawful amendment path after sending/signing: the
 * original (and especially the sealed signed PDF) is never edited.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const guard = await guardContracts("contracts:manage", req);
    if (!guard.ok) return guard.response;
    const denied = await enforceRateLimit(req, {
      bucket: "admin-contracts-annex",
      identity: guard.session.id,
      perMinute: 5,
      perHour: 30,
    });
    if (denied) return denied;
    const { id } = await params;
    const body = Schema.parse(await req.json().catch(() => ({})));
    const dispatch = await createAnnex(id, { fields: body.fields, expiryDays: body.expiryDays }, guard.actor);
    return NextResponse.json(
      { ok: true, dispatch, message: "تم إنشاء مسودة الملحق التعديلي. عدّله ثم أرسله للتوقيع." },
      { status: 201 },
    );
  } catch (e) {
    return handleAgreementError("admin:contracts-annex", e);
  }
}
