import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/session-server";
import { getAdminAuditLogById } from "@/lib/admin/audit-security";
import { JsonDiffViewer } from "@/components/admin/json-diff-viewer";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowRight, ArrowLeft, History, User, Globe, FileText, GitCompare } from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AdminAuditDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("audit:read");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const { id } = await params;
  const log = await getAdminAuditLogById(id);
  if (!log) notFound();
  const BackIcon = isAr ? ArrowRight : ArrowLeft;

  // Determine if this log has a meaningful before/after diff.
  const hasDiff = log.before !== null && log.after !== null;

  return (
    <div className="container-page max-w-4xl py-8" dir={isAr ? "rtl" : "ltr"}>
      <Link href="/admin/audit" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900">
        <BackIcon className="h-3.5 w-3.5" />
        {t("العودة للسجل", "Back to Audit Log")}
      </Link>

      {/* Header */}
      <div className="mb-6 flex items-start gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><History className="h-6 w-6" /></div>
        <div className="flex-1">
          <h1 className="text-xl font-extrabold text-ink-900">{log.action}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <Badge tone="neutral">{log.entity}</Badge>
            {log.reasonCode && <Badge tone="info">{log.reasonCode}</Badge>}
            <span className="text-xs text-ink-400">{log.createdAt.toLocaleString(isAr ? "ar-AE" : "en-US")}</span>
          </div>
        </div>
      </div>

      {/* Actor + Entity cards */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader title={t("الفاعل", "Actor")} icon={<User className="h-5 w-5" />} />
          <CardBody>
            <div className="text-sm font-semibold text-ink-900">{log.actorName ?? t("النظام", "system")}</div>
            {log.actorId && <div className="font-mono text-xs text-ink-500">{log.actorId}</div>}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("الكيان", "Entity")} icon={<FileText className="h-5 w-5" />} />
          <CardBody>
            <div className="text-sm font-semibold text-ink-900">{log.entity}</div>
            <div className="font-mono text-xs text-ink-500">{log.entityId}</div>
          </CardBody>
        </Card>
      </div>

      {/* Network info */}
      {(log.ipAddress || log.userAgent) && (
        <Card className="mt-4">
          <CardHeader title={t("معلومات الشبكة", "Network Info")} icon={<Globe className="h-5 w-5" />} />
          <CardBody>
            <div className="grid gap-3 text-sm sm:grid-cols-2">
              {log.ipAddress && (
                <div>
                  <span className="text-xs text-ink-400">{t("عنوان IP", "IP Address")}</span>
                  <div className="font-mono text-sm font-semibold text-ink-900">{log.ipAddress}</div>
                </div>
              )}
              {log.userAgent && (
                <div>
                  <span className="text-xs text-ink-400">{t("User Agent", "User Agent")}</span>
                  <div className="truncate font-mono text-xs text-ink-900" title={log.userAgent}>{log.userAgent}</div>
                </div>
              )}
            </div>
          </CardBody>
        </Card>
      )}

      {/* Diff viewer — the main feature */}
      {hasDiff && (
        <Card className="mt-4">
          <CardHeader
            title={t("مقارنة قبل/بعد", "Before / After Diff")}
            description={t("الحقول المعدّلة في هذا الإجراء", "Fields changed by this action")}
            icon={<GitCompare className="h-5 w-5 text-brand-600" />}
          />
          <CardBody>
            <JsonDiffViewer before={log.before} after={log.after} isAr={isAr} />
          </CardBody>
        </Card>
      )}

      {/* Fallback: show raw before/after if only one is present (not a diff) */}
      {!hasDiff && log.before && (
        <Card className="mt-4">
          <CardHeader title={t("قبل", "Before")} />
          <CardBody>
            <pre className="whitespace-pre-wrap break-words rounded-lg bg-rose-50 p-4 text-xs leading-6 text-rose-900 max-h-64 overflow-y-auto">{JSON.stringify(log.before, null, 2)}</pre>
          </CardBody>
        </Card>
      )}
      {!hasDiff && log.after && (
        <Card className="mt-4">
          <CardHeader title={t("بعد", "After")} />
          <CardBody>
            <pre className="whitespace-pre-wrap break-words rounded-lg bg-emerald-50 p-4 text-xs leading-6 text-emerald-900 max-h-64 overflow-y-auto">{JSON.stringify(log.after, null, 2)}</pre>
          </CardBody>
        </Card>
      )}

      {/* Metadata */}
      {log.metadata && (
        <Card className="mt-4">
          <CardHeader title={t("بيانات إضافية", "Metadata")} />
          <CardBody>
            <pre className="whitespace-pre-wrap break-words rounded-lg bg-ink-50 p-4 text-xs leading-6 text-ink-700 max-h-64 overflow-y-auto">{JSON.stringify(log.metadata, null, 2)}</pre>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
