import Link from "next/link";
import {cookies} from "next/headers";
import {notFound} from "next/navigation";
import {requirePermission} from "@/lib/session-server";
import {getAdminCorpusById} from "@/lib/admin/legal-corpus";
import {AdminActionButton} from "@/components/admin/action-button";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {ArrowRight, ArrowLeft, BookOpen, Edit3, CheckCircle2, AlertTriangle, ExternalLink, FileText} from "lucide-react";
import {CorpusEditForm} from "./edit-form";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

export default async function AdminCorpusDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("legal_content:read");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const { id } = await params;
  const article = await getAdminCorpusById(id);
  if (!article) notFound();

  const BackIcon = isAr ? ArrowRight : ArrowLeft;
  const isInForce = article.status === "in_force";

  return (
    <div className="container-page max-w-4xl py-8" dir={isAr ? "rtl" : "ltr"}>
      <Link href="/admin/law" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900">
        <BackIcon className="h-3.5 w-3.5" />
        {t("العودة لقاعدة المعرفة", "Back to Legal Knowledge")}
      </Link>

      {/* Header */}
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-600 to-brand-500 text-white shadow-lg">
            <BookOpen className="h-8 w-8" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-ink-900">{article.lawName}</h1>
            {article.lawNameEn && <p className="text-sm text-ink-500">{article.lawNameEn}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Badge tone="neutral">{article.lawType}</Badge>
              {article.articleNumber && <Badge tone="info">{t("المادة", "Art.")} {article.articleNumber}</Badge>}
              <Badge tone={isInForce ? "success" : article.status === "amended" ? "warning" : "danger"}>{article.status}</Badge>
              {article.hasEmbedding ? (
                <Badge tone="success" icon={<CheckCircle2 className="h-3 w-3" />}>{t("RAG مفعّل", "RAG enabled")}</Badge>
              ) : (
                <Badge tone="warning">{t("لا RAG", "No RAG")}</Badge>
              )}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          {isInForce && (
            <AdminActionButton
              href={`/api/admin/law/${article.id}/status`}
              body={{ status: "amended" }}
              label={t("تعديل", "Amend")}
              variant="outline"
              icon={<Edit3 className="h-4 w-4" />}
              requireReason
              reasonLabel={t("مرجع التعديل (مثل: القانون 14/2024 §3):", "Amendment reference (e.g. Law 14/2024 §3):")}
            />
          )}
          {isInForce && (
            <AdminActionButton
              href={`/api/admin/law/${article.id}/status`}
              body={{ status: "repealed" }}
              label={t("إلغاء", "Repeal")}
              variant="destructive"
              icon={<AlertTriangle className="h-4 w-4" />}
              requireReason
              reasonLabel={t("سبب الإلغاء:", "Reason for repeal:")}
            />
          )}
        </div>
      </div>

      {/* Metadata */}
      <Card className="mb-6">
        <CardHeader title={t("البيانات الوصفية", "Metadata")} />
        <CardBody>
          <div className="grid gap-4 sm:grid-cols-3 text-sm">
            {article.title && (
              <div>
                <div className="text-xs font-medium uppercase tracking-wide text-ink-400">{t("العنوان", "Title")}</div>
                <div className="mt-1 font-semibold text-ink-900">{article.title}</div>
              </div>
            )}
            {article.effectiveFrom && (
              <div>
                <div className="text-xs font-medium uppercase tracking-wide text-ink-400">{t("تاريخ النفاذ", "Effective From")}</div>
                <div className="mt-1 font-semibold text-ink-900">{article.effectiveFrom.toLocaleDateString(isAr ? "ar-AE" : "en-US")}</div>
              </div>
            )}
            {article.effectiveTo && (
              <div>
                <div className="text-xs font-medium uppercase tracking-wide text-ink-400">{t("انتهاء النفاذ", "Effective To")}</div>
                <div className="mt-1 font-semibold text-ink-900">{article.effectiveTo.toLocaleDateString(isAr ? "ar-AE" : "en-US")}</div>
              </div>
            )}
            {article.amendedBy && (
              <div>
                <div className="text-xs font-medium uppercase tracking-wide text-ink-400">{t("عُدّل بـ", "Amended By")}</div>
                <div className="mt-1 font-semibold text-ink-900">{article.amendedBy}</div>
              </div>
            )}
            {article.supersededBy && (
              <div>
                <div className="text-xs font-medium uppercase tracking-wide text-ink-400">{t("حلّ محله", "Superseded By")}</div>
                <div className="mt-1 font-semibold text-ink-900">{article.supersededBy}</div>
              </div>
            )}
            {article.sourceUrl && (
              <div>
                <div className="text-xs font-medium uppercase tracking-wide text-ink-400">{t("المصدر", "Source")}</div>
                <a href={article.sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">
                  {article.sourceUrl.slice(0, 50)}… <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}
            {article.lastCheckedAt && (
              <div>
                <div className="text-xs font-medium uppercase tracking-wide text-ink-400">{t("آخر فحص", "Last Checked")}</div>
                <div className="mt-1 font-semibold text-ink-900">{article.lastCheckedAt.toLocaleDateString(isAr ? "ar-AE" : "en-US")}</div>
              </div>
            )}
          </div>
        </CardBody>
      </Card>

      {/* Content */}
      <Card className="mb-6">
        <CardHeader title={t("نص المادة", "Article Content")} icon={<FileText className="h-5 w-5" />} />
        <CardBody>
          <p className="whitespace-pre-wrap text-base leading-8 text-ink-800">{article.content}</p>
        </CardBody>
      </Card>

      {/* Edit form */}
      <Card className="mb-6">
        <CardHeader title={t("تعديل المقال", "Edit Article")} icon={<Edit3 className="h-5 w-5" />} />
        <CardBody>
          <CorpusEditForm article={article} isAr={isAr} />
        </CardBody>
      </Card>

      {/* Citing analyses */}
      {article.citingAnalyses.length > 0 && (
        <Card>
          <CardHeader
            title={t(`التحليلات المستشهدة (${article.citingAnalyses.length})`, `Citing Analyses (${article.citingAnalyses.length})`)}
            description={t("التحليلات التي تستشهد بهذه المادة", "Analyses that cite this article")}
            icon={<FileText className="h-5 w-5" />}
          />
          <CardBody>
            <ul className="space-y-2">
              {article.citingAnalyses.map((a) => (
                <li key={a.id} className="flex items-center justify-between text-sm">
                  <Link href={`/admin/legal-analysis/${a.id}`} className="truncate font-medium text-ink-900 hover:text-brand-700">
                    {a.documentTitle}
                  </Link>
                  <span className="text-xs text-ink-400">{a.createdAt.toLocaleDateString(isAr ? "ar-AE" : "en-US")}</span>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
