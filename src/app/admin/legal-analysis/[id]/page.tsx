import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/session-server";
import { getAdminAnalysisById } from "@/lib/admin/analysis";
import { AdminActionButton } from "@/components/admin/action-button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  ArrowRight, ArrowLeft, FileText, User, CheckCircle2, XCircle, Flag,
  RefreshCw, Sparkles, Activity, ShieldAlert,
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

export default async function AdminAnalysisDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("analysis:read");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const { id } = await params;
  const analysis = await getAdminAnalysisById(id);
  if (!analysis) notFound();

  const BackIcon = isAr ? ArrowRight : ArrowLeft;
  const rights = Array.isArray(analysis.rights) ? analysis.rights : [];
  const obligations = Array.isArray(analysis.obligations) ? analysis.obligations : [];
  const risks = Array.isArray(analysis.risks) ? analysis.risks : [];
  const nextSteps = Array.isArray(analysis.nextSteps) ? analysis.nextSteps : [];
  const sources = Array.isArray(analysis.sources) ? analysis.sources : [];

  return (
    <div className="container-page max-w-5xl py-8" dir={isAr ? "rtl" : "ltr"}>
      <Link href="/admin/legal-analysis" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900">
        <BackIcon className="h-3.5 w-3.5" />
        {t("العودة للتحليلات", "Back to Analyses")}
      </Link>

      {/* Header */}
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-600 to-brand-500 text-white shadow-lg">
            <Sparkles className="h-8 w-8" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-ink-900">{analysis.documentTitle}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Badge tone="info">{analysis.documentType}</Badge>
              <Badge tone={analysis.lawyerScore === "HIGH" ? "danger" : analysis.lawyerScore === "MEDIUM" ? "warning" : "success"}>
                {t("درجة المحامي", "Lawyer Score")}: {analysis.lawyerScore}
              </Badge>
              <span className={`text-sm font-bold ${analysis.confidenceScore > 0.8 ? "text-emerald-600" : analysis.confidenceScore < 0.5 ? "text-rose-600" : "text-amber-600"}`}>
                {t("الثقة", "Confidence")}: {Math.round(analysis.confidenceScore * 100)}%
              </span>
              <Badge tone={analysis.reviewStatus === "APPROVED" ? "success" : analysis.reviewStatus === "REJECTED" ? "danger" : analysis.reviewStatus === "FLAGGED" ? "warning" : "neutral"}>
                {analysis.reviewStatus}
              </Badge>
              <Badge tone="neutral">{analysis.plan}</Badge>
            </div>
            <div className="mt-1 text-xs text-ink-400">
              {t("أُنشئ", "Created")}: {analysis.createdAt.toLocaleString(isAr ? "ar-AE" : "en-US")}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          {analysis.reviewStatus !== "APPROVED" && (
            <AdminActionButton
              href={`/api/admin/analyses/${analysis.id}/review`}
              body={{ action: "approve" }}
              label={t("موافقة", "Approve")}
              variant="default"
              icon={<CheckCircle2 className="h-4 w-4" />}
            />
          )}
          {analysis.reviewStatus !== "REJECTED" && (
            <AdminActionButton
              href={`/api/admin/analyses/${analysis.id}/review`}
              body={{ action: "reject" }}
              label={t("رفض", "Reject")}
              variant="destructive"
              icon={<XCircle className="h-4 w-4" />}
              requireReason
              reasonLabel={t("سبب الرفض:", "Reason for rejection:")}
            />
          )}
          {analysis.reviewStatus !== "FLAGGED" && (
            <AdminActionButton
              href={`/api/admin/analyses/${analysis.id}/review`}
              body={{ action: "flag" }}
              label={t("تعليم", "Flag")}
              variant="outline"
              icon={<Flag className="h-4 w-4" />}
              requireReason
              reasonLabel={t("سبب التعليم:", "Reason for flagging:")}
            />
          )}
          <AdminActionButton
            href={`/api/admin/analyses/${analysis.id}/retry`}
            label={t("إعادة التحليل", "Retry Analysis")}
            variant="outline"
            icon={<RefreshCw className="h-4 w-4" />}
          />
        </div>
      </div>

      {/* Review info */}
      {analysis.reviewedAt && (
        <Card className="mb-6">
          <CardBody className="flex items-center gap-3 py-3">
            <ShieldAlert className="h-5 w-5 text-amber-600" />
            <div className="text-sm">
              <span className="font-semibold text-ink-900">{analysis.reviewedByName ?? t("غير معروف", "Unknown")}</span>
              <span className="text-ink-500"> {t("راجع في", "reviewed on")} {analysis.reviewedAt.toLocaleString(isAr ? "ar-AE" : "en-US")}</span>
              {analysis.reviewNotes && <span className="text-ink-600"> — {analysis.reviewNotes}</span>}
            </div>
          </CardBody>
        </Card>
      )}

      {/* Summary */}
      <Card className="mb-6">
        <CardHeader title={t("الملخص", "Summary")} icon={<FileText className="h-5 w-5" />} />
        <CardBody><p className="whitespace-pre-wrap text-base leading-8 text-ink-800">{analysis.summary}</p></CardBody>
      </Card>

      {/* Details grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Rights */}
        <Card>
          <CardHeader title={t(`الحقوق (${rights.length})`, `Rights (${rights.length})`)} />
          <CardBody>
            {rights.length === 0 ? <p className="text-sm text-ink-400">{t("لا حقوق.", "No rights.")}</p> : (
              <ul className="space-y-2">
                {rights.map((r, i) => <li key={i} className="flex items-start gap-2 text-sm text-ink-800"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />{r}</li>)}
              </ul>
            )}
          </CardBody>
        </Card>

        {/* Obligations */}
        <Card>
          <CardHeader title={t(`الالتزامات (${obligations.length})`, `Obligations (${obligations.length})`)} />
          <CardBody>
            {obligations.length === 0 ? <p className="text-sm text-ink-400">{t("لا التزامات.", "No obligations.")}</p> : (
              <ul className="space-y-2">
                {obligations.map((o, i) => <li key={i} className="flex items-start gap-2 text-sm text-ink-800"><span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-brand-100 text-[10px] font-bold text-brand-700">{i+1}</span>{o}</li>)}
              </ul>
            )}
          </CardBody>
        </Card>

        {/* Risks */}
        <Card>
          <CardHeader title={t(`المخاطر (${risks.length})`, `Risks (${risks.length})`)} />
          <CardBody>
            {risks.length === 0 ? <p className="text-sm text-ink-400">{t("لا مخاطر.", "No risks.")}</p> : (
              <ul className="space-y-2">
                {risks.map((r: any, i) => (
                  <li key={i} className="rounded-lg border border-ink-200 p-2">
                    <Badge tone={r.severity === "high" ? "danger" : r.severity === "medium" ? "warning" : "neutral"}>{r.severity}</Badge>
                    <p className="mt-1 text-sm text-ink-800">{r.text}</p>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        {/* Sources */}
        <Card>
          <CardHeader title={t(`المصادر القانونية (${sources.length})`, `Legal Sources (${sources.length})`)} />
          <CardBody>
            {sources.length === 0 ? <p className="text-sm text-ink-400">{t("لا مصادر.", "No sources.")}</p> : (
              <ul className="space-y-2">
                {sources.map((s: any, i) => (
                  <li key={i} className="rounded-lg border border-brand-200 bg-brand-50/40 p-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-ink-900">{s.lawName}</span>
                      {s.articleNumber && <Badge tone="info">{s.articleNumber}</Badge>}
                    </div>
                    {s.excerpt && <p className="mt-1 text-xs leading-6 text-ink-600">{s.excerpt}</p>}
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Next steps */}
      {nextSteps.length > 0 && (
        <Card className="mt-6">
          <CardHeader title={t(`الخطوات التالية (${nextSteps.length})`, `Next Steps (${nextSteps.length})`)} />
          <CardBody className="space-y-3">
            {nextSteps.map((s: any, i) => (
              <div key={i} className="flex items-start gap-3 rounded-xl border border-ink-200 p-3">
                <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-100 text-sm font-bold text-brand-700">{i+1}</div>
                <div>
                  <h4 className="text-sm font-semibold text-ink-900">{s.title}</h4>
                  <p className="mt-1 text-sm leading-7 text-ink-600">{s.description}</p>
                  {s.isPaid && <Badge tone="info" className="mt-1">{t("موصى بمحامٍ", "Lawyer recommended")}</Badge>}
                </div>
              </div>
            ))}
          </CardBody>
        </Card>
      )}

      {/* Lawyer reason */}
      <Card className="mt-6">
        <CardHeader title={t("تقييم الحاجة لمحامٍ", "Lawyer Need Assessment")} />
        <CardBody><p className="text-sm leading-7 text-ink-800">{analysis.lawyerReason}</p></CardBody>
      </Card>

      {/* AI logs */}
      {analysis.aiLogs.length > 0 && (
        <Card className="mt-6">
          <CardHeader title={t("سجلات الذكاء الاصطناعي", "AI Logs")} icon={<Activity className="h-5 w-5" />} />
          <CardBody>
            <ul className="space-y-2">
              {analysis.aiLogs.map((log) => (
                <li key={log.id} className="flex items-center justify-between text-sm">
                  <Link href={`/admin/ai/jobs/${log.id}`} className="font-mono text-xs text-brand-700 hover:underline">
                    {log.promptVersion} · {log.model ?? "?"}
                  </Link>
                  <div className="flex items-center gap-2 text-xs text-ink-500">
                    {log.confidence !== null && <span>{Math.round(log.confidence * 100)}%</span>}
                    {log.latencyMs !== null && <span>{log.latencyMs}ms</span>}
                    <span>{log.createdAt.toLocaleString(isAr ? "ar-AE" : "en-US")}</span>
                  </div>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      )}

      {/* Owner + Document links */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader title={t("المستخدم", "User")} icon={<User className="h-5 w-5" />} />
          <CardBody>
            <Link href={`/admin/users/${analysis.userId}`} className="font-semibold text-ink-900 hover:text-brand-700">{analysis.userName}</Link>
            {analysis.userEmail && <div className="text-sm text-ink-500">{analysis.userEmail}</div>}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("المستند", "Document")} icon={<FileText className="h-5 w-5" />} />
          <CardBody>
            <Link href={`/admin/documents/${analysis.documentId}`} className="font-semibold text-ink-900 hover:text-brand-700">{analysis.documentTitle}</Link>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
