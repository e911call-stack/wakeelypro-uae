import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/session-server";
import { getAdminReportById } from "@/lib/admin/moderation";
import { AdminActionButton } from "@/components/admin/action-button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowRight, ArrowLeft, Shield, User, FileText, CheckCircle2, XCircle, AlertTriangle } from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AdminReportDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("moderation:read");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const { id } = await params;
  const report = await getAdminReportById(id);
  if (!report) notFound();
  const BackIcon = isAr ? ArrowRight : ArrowLeft;
  const isOpen = report.status === "open" || report.status === "under_review";

  return (
    <div className="container-page max-w-3xl py-8" dir={isAr ? "rtl" : "ltr"}>
      <Link href="/admin/moderation" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900">
        <BackIcon className="h-3.5 w-3.5" />
        {t("العودة للإشراف", "Back to Moderation")}
      </Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-xl bg-amber-100 text-amber-700"><Shield className="h-6 w-6" /></div>
          <div>
            <h1 className="text-xl font-extrabold text-ink-900">{t("بلاغ", "Report")}</h1>
            <div className="mt-1 flex items-center gap-2">
              <Badge tone="danger">{report.reason}</Badge>
              <Badge tone={report.status === "resolved" ? "success" : report.status === "dismissed" ? "neutral" : "warning"}>{report.status}</Badge>
            </div>
          </div>
        </div>
        {isOpen && (
          <div className="flex items-center gap-2">
            <AdminActionButton
              href={`/api/admin/moderation/${report.id}/resolve`}
              body={{ status: "resolved" }}
              label={t("حل", "Resolve")}
              variant="default"
              icon={<CheckCircle2 className="h-4 w-4" />}
              requireReason
              reasonLabel={t("كيف تم الحل؟", "How was it resolved?")}
            />
            <AdminActionButton
              href={`/api/admin/moderation/${report.id}/resolve`}
              body={{ status: "dismissed" }}
              label={t("رفض", "Dismiss")}
              variant="outline"
              icon={<XCircle className="h-4 w-4" />}
              requireReason
              reasonLabel={t("سبب الرفض:", "Reason for dismissal:")}
            />
            <AdminActionButton
              href={`/api/admin/moderation/${report.id}/resolve`}
              body={{ status: "escalated" }}
              label={t("تصعيد", "Escalate")}
              variant="destructive"
              icon={<AlertTriangle className="h-4 w-4" />}
              requireReason
              reasonLabel={t("سبب التصعيد:", "Reason for escalation:")}
            />
          </div>
        )}
      </div>
      {report.details && (
        <Card className="mb-4"><CardHeader title={t("التفاصيل", "Details")} icon={<FileText className="h-5 w-5" />} /><CardBody><p className="whitespace-pre-wrap text-sm leading-7 text-ink-800">{report.details}</p></CardBody></Card>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card><CardHeader title={t("المُبلّغ", "Reporter")} icon={<User className="h-5 w-5" />} /><CardBody><Link href={`/admin/users/${report.reporterId}`} className="font-semibold text-ink-900 hover:text-brand-700">{report.reporter?.name ?? "—"}</Link>{report.reporter?.email && <div className="text-sm text-ink-500">{report.reporter.email}</div>}</CardBody></Card>
        <Card><CardHeader title={t("الكيان المُبلّغ عنه", "Reported Entity")} icon={<FileText className="h-5 w-5" />} /><CardBody><div className="text-sm text-ink-600">{t("النوع", "Type")}: <span className="font-semibold text-ink-900">{report.entityType}</span></div><div className="text-sm text-ink-600">{t("المعرف", "ID")}: <span className="font-mono text-xs text-ink-900">{report.entityId}</span></div></CardBody></Card>
      </div>
      <Card className="mt-4"><CardBody>
        <div className="grid gap-3 text-sm sm:grid-cols-2">
          <div><span className="text-xs text-ink-400">{t("تاريخ البلاغ", "Reported")}</span><div className="font-semibold text-ink-900">{report.createdAt.toLocaleString(isAr ? "ar-AE" : "en-US")}</div></div>
          {report.reviewedAt && <div><span className="text-xs text-ink-400">{t("تاريخ المراجعة", "Reviewed")}</span><div className="font-semibold text-ink-900">{report.reviewedAt.toLocaleString(isAr ? "ar-AE" : "en-US")}</div></div>}
          {report.reviewerName && <div><span className="text-xs text-ink-400">{t("المراجِع", "Reviewer")}</span><div className="font-semibold text-ink-900">{report.reviewerName}</div></div>}
        </div>
      </CardBody></Card>
    </div>
  );
}
