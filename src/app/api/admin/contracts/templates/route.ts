import { NextRequest, NextResponse } from "next/server";
import { guardContracts } from "@/lib/legal-agreements/admin-guard";
import { handleAgreementError } from "@/lib/legal-agreements/http";
import { listTemplates } from "@/lib/legal-agreements/service";
import { AGREEMENT_TEMPLATES } from "@/lib/legal-agreements/templates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/admin/contracts/templates — template rows merged with their
 * code-defined field/party definitions (fields are code-level; body text
 * is the DB row Super Admins can edit).
 */
export async function GET(req: NextRequest) {
  try {
    const guard = await guardContracts("contracts:read", req);
    if (!guard.ok) return guard.response;
    const rows = await listTemplates();
    const templates = rows.map((row) => {
      const def = AGREEMENT_TEMPLATES.find((t) => t.slug === row.slug) ?? null;
      return {
        id: row.id,
        slug: row.slug,
        titleAr: row.titleAr,
        titleEn: row.titleEn,
        categoryAr: row.categoryAr,
        version: row.version,
        isActive: row.isActive,
        updatedAt: row.updatedAt,
        fields: def?.fields ?? [],
        parties: def?.parties ?? [],
      };
    });
    return NextResponse.json({ templates });
  } catch (e) {
    return handleAgreementError("admin:contracts-templates", e);
  }
}
