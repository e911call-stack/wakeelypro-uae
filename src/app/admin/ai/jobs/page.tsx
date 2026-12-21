import Link from "next/link";
import { cookies } from "next/headers";
import { requirePermission } from "@/lib/session-server";
import { getAdminAiLogs, getAdminAiStats, type AiLogListFilters } from "@/lib/admin/ai-logs";
import { AdminFilterBar, FilterSelect, SearchInput } from "@/components/admin/filter-bar";
import { AdminPagination } from "@/components/admin/pagination";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Activity, ArrowRight, ArrowLeft, ShieldAlert } from "lucide-react";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 25;

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

export default async function AdminAiJobsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await requirePermission("ai:read");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const sp = await searchParams;
  const page = Math.max(parseInt((sp.page as string) ?? "1", 10) || 1, 1);
  const search = (sp.search as string) ?? "";
  const model = (sp.model as string) ?? "ALL";
  const hasFlag = sp.hasFlag === "true";

  const [result, stats] = await Promise.all([
    getAdminAiLogs({ search: search || undefined, model: model as AiLogListFilters["model"], hasSafetyFlag: hasFlag, page, pageSize: PAGE_SIZE }),
    getAdminAiStats(),
  ]);

  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700">
          <Activity className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold text-ink-900">{t("سجل عمليات الذكاء الاصطناعي", "AI Job Logs")}</h1>
          <p className="text-sm text-ink-500">{t(`${result.total} عملية`, `${result.total} jobs`)}</p>
        </div>
      </div>

      <AdminFilterBar>
        <SearchInput param="search" placeholder={t("بحث في المدخلات أو الردود…", "Search inputs or responses…")} className="flex-1 min-w-[240px]" />
        <FilterSelect param="model" label={t("النموذج", "Model")} options={[
          { label: t("الكل", "All"), value: "ALL" },
          ...stats.byModel.map((m) => ({ label: m.model, value: m.model })),
        ]} />
      </AdminFilterBar>

      {result.logs.length === 0 ? (
        <Card><CardBody className="py-16 text-center">
          <Activity className="mx-auto h-12 w-12 text-ink-300" />
          <p className="mt-4 text-sm font-medium text-ink-600">
            {search ? (isAr ? `لا نتائج تطابق "${search}"` : `No results match "${search}"`) : (isAr ? "لا عمليات بعد." : "No AI jobs yet.")}
          </p>
        </CardBody></Card>
      ) : (
        <Card>
          <CardBody className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-ink-200 bg-ink-50 text-xs font-semibold uppercase tracking-wide text-ink-500">
                    <th className="px-4 py-3 text-start">{t("العملية", "Job")}</th>
                    <th className="px-4 py-3 text-start">{t("النموذج", "Model")}</th>
                    <th className="px-4 py-3 text-start">{t("المدخل", "Input")}</th>
                    <th className="px-4 py-3 text-start">{t("الثقة", "Confidence")}</th>
                    <th className="px-4 py-3 text-start">{t("الزمن", "Latency")}</th>
                    <th className="px-4 py-3 text-start">{t("الأعلام", "Flags")}</th>
                    <th className="px-4 py-3 text-start">{t("التاريخ", "Date")}</th>
                    <th className="px-4 py-3 text-end">{t("إجراء", "Action")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {result.logs.map((log) => (
                    <tr key={log.id} className="hover:bg-ink-50/50">
                      <td className="px-4 py-3">
                        <Link href={`/admin/ai/jobs/${log.id}`} className="font-mono text-xs text-brand-700 hover:underline">
                          {log.id.slice(0, 12)}…
                        </Link>
                        {log.userName && <div className="text-xs text-ink-500">{log.userName}</div>}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-ink-600">{log.model ?? "—"}</td>
                      <td className="px-4 py-3 max-w-xs">
                        <p className="truncate text-xs text-ink-600">{log.inputSummary?.slice(0, 80) ?? "—"}</p>
                      </td>
                      <td className="px-4 py-3">
                        {log.confidence !== null ? (
                          <span className={`text-xs font-bold ${log.confidence > 0.8 ? "text-emerald-600" : log.confidence < 0.5 ? "text-rose-600" : "text-amber-600"}`}>
                            {Math.round(log.confidence * 100)}%
                          </span>
                        ) : <span className="text-ink-400">—</span>}
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-500">{log.latencyMs !== null ? `${log.latencyMs}ms` : "—"}</td>
                      <td className="px-4 py-3">
                        {log.safetyFlags.length > 0 ? (
                          <Badge tone="danger" icon={<ShieldAlert className="h-3 w-3" />}>{log.safetyFlags.length}</Badge>
                        ) : <span className="text-ink-400">—</span>}
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-500">{log.createdAt.toLocaleString(isAr ? "ar-AE" : "en-US")}</td>
                      <td className="px-4 py-3 text-end">
                        <Link href={`/admin/ai/jobs/${log.id}`}>
                          <button className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50">
                            {t("عرض", "View")}<ArrowIcon className="h-3 w-3" />
                          </button>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardBody>
        </Card>
      )}

      <AdminPagination page={result.page} totalPages={result.totalPages} />
    </div>
  );
}
