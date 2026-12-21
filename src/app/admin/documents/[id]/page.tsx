import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/session-server";
import { getAdminDocumentById } from "@/lib/admin/documents";
import { AdminActionButton } from "@/components/admin/action-button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  ArrowRight, ArrowLeft, FileText, User, Activity, RefreshCw,
  AlertTriangle, Download,
} from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

export default async function AdminDocumentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("documents:read");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const { id } = await params;
  const doc = await getAdminDocumentById(id);
  if (!doc) notFound();

  const BackIcon = isAr ? ArrowRight : ArrowLeft;
  const formatSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="container-page max-w-5xl py-8" dir={isAr ? "rtl" : "ltr"}>
      <Link href="/admin/documents" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900">
        <BackIcon className="h-3.5 w-3.5" />
        {t("العودة للمستندات", "Back to Documents")}
      </Link>

      {/* Header */}
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-600 to-brand-500 text-white shadow-lg">
            <FileText className="h-8 w-8" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-ink-900">{doc.title}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Badge tone="info">{doc.documentType}</Badge>
              <Badge tone={doc.status === "PROCESSED" ? "success" : doc.status === "FAILED" ? "danger" : doc.status === "REVIEWED" ? "info" : "warning"}>
                {doc.status}
              </Badge>
              <Badge tone="neutral">{doc.fileType}</Badge>
              <span className="text-sm text-ink-500">{formatSize(doc.fileSize)}</span>
            </div>
            <div className="mt-1 text-xs text-ink-400">
              {t("أُنشئ", "Created")}: {doc.createdAt.toLocaleString(isAr ? "ar-AE" : "en-US")}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          {doc.status === "FAILED" && (
            <AdminActionButton
              href={`/api/admin/documents/${doc.id}/reprocess`}
              label={t("إعادة المعالجة", "Reprocess")}
              variant="outline"
              icon={<RefreshCw className="h-4 w-4" />}
            />
          )}
          {(doc.status === "PROCESSED" || doc.status === "REVIEWED") && (
            <AdminActionButton
              href={`/api/admin/documents/${doc.id}/quarantine`}
              label={t("حجر", "Quarantine")}
              variant="destructive"
              icon={<AlertTriangle className="h-4 w-4" />}
              requireReason
              reasonLabel={t("سبب الحجر:", "Reason for quarantine:")}
            />
          )}
          {/* Download via signed-URL endpoint */}
          <Link href={`/api/documents/${doc.id}/download`}>
            <button className="inline-flex items-center gap-1.5 rounded-md border border-ink-200 px-3 py-1.5 text-sm font-semibold text-ink-700 hover:bg-ink-50">
              <Download className="h-3.5 w-3.5" />
              {t("تنزيل", "Download")}
            </button>
          </Link>
        </div>
      </div>

      {/* Owner */}
      <Card className="mb-6">
        <CardHeader title={t("المالك", "Owner")} icon={<User className="h-5 w-5" />} />
        <CardBody>
          <Link href={`/admin/users/${doc.userId}`} className="block">
            <div className="font-semibold text-ink-900 hover:text-brand-700">{doc.ownerName}</div>
            {doc.ownerEmail && <div className="text-sm text-ink-500">{doc.ownerEmail}</div>}
            <div className="text-sm text-ink-500">{doc.ownerPhone}</div>
          </Link>
        </CardBody>
      </Card>

      {/* Content excerpt */}
      {doc.contentExcerpt && (
        <Card className="mb-6">
          <CardHeader title={t("مقتطف المحتوى", "Content Excerpt")} icon={<FileText className="h-5 w-5" />} />
          <CardBody>
            <p className="whitespace-pre-wrap text-sm leading-7 text-ink-800">
              {doc.contentExcerpt.length > 500
                ? `${doc.contentExcerpt.slice(0, 500)}…`
                : doc.contentExcerpt}
            </p>
          </CardBody>
        </Card>
      )}

      {/* Analyses */}
      <Card>
        <CardHeader
          title={t("التحليلات القانونية", "Legal Analyses")}
          description={t(`${doc.analyses.length} تحليل`, `${doc.analyses.length} analyses`)}
          icon={<Activity className="h-5 w-5" />}
        />
        <CardBody>
          {doc.analyses.length === 0 ? (
            <p className="text-sm text-ink-400">{t("لا تحليلات لهذا المستند.", "No analyses for this document.")}</p>
          ) : (
            <ul className="space-y-3">
              {doc.analyses.map((a) => (
                <li key={a.id} className="border-b border-ink-100 pb-3 last:border-0">
                  <div className="flex items-center justify-between">
                    <Link href={`/admin/legal-analysis/${a.id}`} className="text-sm font-semibold text-ink-900 hover:text-brand-700">
                      {a.summary.slice(0, 80)}{a.summary.length > 80 ? "…" : ""}
                    </Link>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-ink-400">{(a.confidenceScore * 100).toFixed(0)}%</span>
                      <Badge tone={a.reviewStatus === "APPROVED" ? "success" : a.reviewStatus === "REJECTED" ? "danger" : a.reviewStatus === "FLAGGED" ? "warning" : "neutral"}>
                        {a.reviewStatus}
                      </Badge>
                    </div>
                  </div>
                  <div className="mt-1 text-xs text-ink-400">{a.createdAt.toLocaleString(isAr ? "ar-AE" : "en-US")}</div>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
