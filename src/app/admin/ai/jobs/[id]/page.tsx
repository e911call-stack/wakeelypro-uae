import Link from "next/link";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { requirePermission } from "@/lib/session-server";
import { getAdminAiLogById } from "@/lib/admin/ai-logs";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowRight, ArrowLeft, Cpu, Clock, ShieldAlert, Activity, User, FileText } from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

export default async function AdminAiJobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("ai:read");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const { id } = await params;
  const log = await getAdminAiLogById(id);
  if (!log) notFound();

  const BackIcon = isAr ? ArrowRight : ArrowLeft;
  const sourceIds = Array.isArray(log.sourceIds) ? log.sourceIds : [];

  return (
    <div className="container-page max-w-4xl py-8" dir={isAr ? "rtl" : "ltr"}>
      <Link href="/admin/ai/jobs" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900">
        <BackIcon className="h-3.5 w-3.5" />
        {t("العودة للسجل", "Back to Logs")}
      </Link>

      {/* Header */}
      <div className="mb-8 flex items-start gap-4">
        <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-600 to-brand-500 text-white shadow-lg">
          <Activity className="h-8 w-8" />
        </div>
        <div>
          <h1 className="text-xl font-extrabold text-ink-900">{t("عملية ذكاء اصطناعي", "AI Job")}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge tone="info" icon={<Cpu className="h-3 w-3" />}>{log.model ?? "unknown"}</Badge>
            <Badge tone="neutral">{log.promptVersion}</Badge>
            {log.confidence !== null && (
              <span className={`text-sm font-bold ${log.confidence > 0.8 ? "text-emerald-600" : log.confidence < 0.5 ? "text-rose-600" : "text-amber-600"}`}>
                {t("الثقة", "Confidence")}: {Math.round(log.confidence * 100)}%
              </span>
            )}
            {log.latencyMs !== null && (
              <span className="inline-flex items-center gap-1 text-sm text-ink-500"><Clock className="h-3.5 w-3.5" /> {log.latencyMs}ms</span>
            )}
            <span className="text-xs text-ink-400">{log.createdAt.toLocaleString(isAr ? "ar-AE" : "en-US")}</span>
          </div>
        </div>
      </div>

      {/* Safety flags */}
      {log.safetyFlags.length > 0 && (
        <Card className="mb-6 border-rose-200 bg-rose-50/40">
          <CardHeader title={t("أعلام الأمان", "Safety Flags")} icon={<ShieldAlert className="h-5 w-5 text-rose-600" />} />
          <CardBody>
            <div className="flex flex-wrap gap-2">
              {log.safetyFlags.map((flag, i) => (
                <Badge key={i} tone="danger">{flag}</Badge>
              ))}
            </div>
          </CardBody>
        </Card>
      )}

      {/* Linked entities */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        {log.userId && (
          <Card>
            <CardHeader title={t("المستخدم", "User")} icon={<User className="h-5 w-5" />} />
            <CardBody>
              <Link href={`/admin/users/${log.userId}`} className="font-semibold text-ink-900 hover:text-brand-700">
                {log.userName ?? log.userId}
              </Link>
            </CardBody>
          </Card>
        )}
        {log.matterId && (
          <Card>
            <CardHeader title={t("القضية", "Matter")} icon={<FileText className="h-5 w-5" />} />
            <CardBody>
              <Link href={`/admin/cases/${log.matterId}`} className="font-semibold text-brand-700 hover:underline">
                {t("عرض القضية", "View case")} →
              </Link>
            </CardBody>
          </Card>
        )}
        {log.questionId && (
          <Card>
            <CardHeader title={t("السؤال", "Question")} icon={<FileText className="h-5 w-5" />} />
            <CardBody>
              <Link href={`/admin/questions`} className="font-semibold text-brand-700 hover:underline">
                {t("عرض الأسئلة", "View questions")} →
              </Link>
            </CardBody>
          </Card>
        )}
      </div>

      {/* Input summary */}
      {log.inputSummary && (
        <Card className="mb-6">
          <CardHeader title={t("ملخص المدخل", "Input Summary")} />
          <CardBody>
            <p className="whitespace-pre-wrap text-sm leading-7 text-ink-800">{log.inputSummary}</p>
          </CardBody>
        </Card>
      )}

      {/* Response */}
      {log.response && (
        <Card className="mb-6">
          <CardHeader title={t("الرد", "Response")} />
          <CardBody>
            <pre className="whitespace-pre-wrap break-words rounded-lg bg-ink-50 p-4 text-xs leading-6 text-ink-700 max-h-96 overflow-y-auto">
              {log.response.length > 5000 ? `${log.response.slice(0, 5000)}…` : log.response}
            </pre>
          </CardBody>
        </Card>
      )}

      {/* Retrieved sources */}
      {log.retrievedSources != null && (
        <Card className="mb-6">
          <CardHeader title={t("المصادر المسترجعة (RAG)", "Retrieved Sources (RAG)")} />
          <CardBody>
            <pre className="whitespace-pre-wrap break-words rounded-lg bg-ink-50 p-4 text-xs leading-6 text-ink-700 max-h-64 overflow-y-auto">
              {JSON.stringify(log.retrievedSources, null, 2)}
            </pre>
          </CardBody>
        </Card>
      )}

      {/* Source IDs */}
      {sourceIds.length > 0 && (
        <Card>
          <CardHeader title={t(`معرفات المصادر (${sourceIds.length})`, `Source IDs (${sourceIds.length})`)} />
          <CardBody>
            <div className="flex flex-wrap gap-1.5">
              {sourceIds.map((sid) => (
                <Link key={sid} href={`/admin/law/${sid}`}>
                  <span className="rounded bg-ink-100 px-2 py-0.5 font-mono text-xs text-ink-700 hover:bg-brand-50 hover:text-brand-700">{sid}</span>
                </Link>
              ))}
            </div>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
