import { NextRequest, NextResponse } from "next/server";
import { guardContracts } from "@/lib/legal-agreements/admin-guard";
import { handleAgreementError } from "@/lib/legal-agreements/http";
import { resolvePdf } from "@/lib/legal-agreements/service";
import { getSignedDownloadUrl } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/admin/contracts/[id]/pdf?kind=unsigned|signed
 * PDFs live in PRIVATE blob storage. This guarded route (contracts:read,
 * fresh session + 2FA) mints a short-lived signed URL and redirects;
 * the blob URL itself is never stored or exposed earlier.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const guard = await guardContracts("contracts:read", req);
    if (!guard.ok) return guard.response;
    const { id } = await params;
    const kindParam = req.nextUrl.searchParams.get("kind");
    const kind = kindParam === "signed" ? "signed" : "unsigned";
    const resolved = await resolvePdf(id, kind);
    if (!resolved) {
      return NextResponse.json(
        {
          error: "pdf_not_available",
          message:
            kind === "signed"
              ? "النسخة الموقّعة غير متاحة بعد (بانتظار اكتمال التوقيع) أو أن التخزين غير مهيأ."
              : "نسخة PDF غير متاحة لهذه الاتفاقية بعد، أو أن التخزين غير مهيأ.",
        },
        { status: 404 },
      );
    }
    const url = await getSignedDownloadUrl(resolved.pathname);
    if (!url) {
      return NextResponse.json(
        { error: "storage_not_configured", message: "خدمة التخزين الخاصة غير مهيأة على الخادم." },
        { status: 409 },
      );
    }
    const res = NextResponse.redirect(url, { status: 307 });
    res.headers.set("Cache-Control", "no-store");
    return res;
  } catch (e) {
    return handleAgreementError("admin:contracts-pdf", e);
  }
}
