import Link from "next/link";
import {cookies} from "next/headers";
import {requirePermission} from "@/lib/session-server";
import {getAdminAuditLogs, getAuditStats, getAuditActionTypes, getAuditEntityTypes, type AuditLogFilters} from "@/lib/admin/audit-security";
import {AdminFilterBar, FilterSelect, SearchInput} from "@/components/admin/filter-bar";
import {AdminPagination} from "@/components/admin/pagination";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {History, ArrowRight, ArrowLeft, Activity, Calendar, Download} from "lucide-react";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 30;

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

/**
 * Convert a preset ("24h", "7d", "30d", "all") into an ISO startDate string.
 * Used by the date range filter dropdown.
 */
function resolveStartDate(preset: string): string | undefined {
  if (preset === "all" || !preset) return undefined;
  const now = Date.now();
  if (preset === "24h") return new Date(now - 24 * 60 * 60 * 1000).toISOString();
  if (preset === "7d") return new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();
  if (preset === "30d") return new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();
  return undefined;
}

export default async function AdminAuditPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  await requirePermission("audit:read");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const sp = await searchParams;
  const page = Math.max(parseInt((sp.page as string) ?? "1", 10) || 1, 1);
  const search = (sp.search as string) ?? "";
  const action = (sp.action as string) ?? "ALL";
  const entity = (sp.entity as string) ?? "ALL";
  const datePreset = (sp.datePreset as string) ?? "all";
  const startDate = resolveStartDate(datePreset);

  const [result, stats, actionTypes, entityTypes] = await Promise.all([
    getAdminAuditLogs({ search: search || undefined, action, entity, startDate, page, pageSize: PAGE_SIZE } as AuditLogFilters),
    getAuditStats(),
    getAuditActionTypes(),
    getAuditEntityTypes(),
  ]);
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  // Build the CSV export URL with the same filters.
  const exportParams = new URLSearchParams();
  if (search) exportParams.set("search", search);
  if (action !== "ALL") exportParams.set("action", action);
  if (entity !== "ALL") exportParams.set("entity", entity);
  if (startDate) exportParams.set("startDate", startDate);

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><History className="h-6 w-6" /></div>
          <div>
            <h1 className="text-2xl font-extrabold text-ink-900">{t("سجل التدقيق", "Audit Log")}</h1>
            <p className="text-sm text-ink-500">{t(`${result.total} إجمالي السجلات`, `${result.total} total entries`)}</p>
          </div>
        </div>
        <a href={`/api/admin/audit/export?${exportParams.toString()}`}>
          <Button variant="outline" size="sm" icon={<Download className="h-3.5 w-3.5" />}>
            {t("تصدير CSV", "Export CSV")}
          </Button>
        </a>
      </div>

      {/* Stats */}
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Card><CardBody className="flex items-center gap-3 py-4"><div className="grid h-10 w-10 place-items-center rounded-lg bg-ink-100 text-ink-600"><History className="h-5 w-5" /></div><div><div className="text-2xl font-extrabold text-ink-900">{stats.total.toLocaleString(isAr ? "ar" : "en")}</div><div className="text-xs text-ink-500">{t("إجمالي السجلات", "Total entries")}</div></div></CardBody></Card>
        <Card><CardBody className="flex items-center gap-3 py-4"><div className="grid h-10 w-10 place-items-center rounded-lg bg-emerald-100 text-emerald-600"><Calendar className="h-5 w-5" /></div><div><div className="text-2xl font-extrabold text-ink-900">{stats.today.toLocaleString(isAr ? "ar" : "en")}</div><div className="text-xs text-ink-500">{t("اليوم", "Today")}</div></div></CardBody></Card>
        <Card><CardBody className="flex items-center gap-3 py-4"><div className="grid h-10 w-10 place-items-center rounded-lg bg-blue-100 text-blue-600"><Activity className="h-5 w-5" /></div><div><div className="text-2xl font-extrabold text-ink-900">{stats.weekAgo.toLocaleString(isAr ? "ar" : "en")}</div><div className="text-xs text-ink-500">{t("آخر 7 أيام", "Last 7 days")}</div></div></CardBody></Card>
      </div>

      {/* Top actions */}
      {stats.topActions.length > 0 && (
        <Card className="mb-6"><CardHeader title={t("أكثر الإجراءات", "Top Actions")} icon={<Activity className="h-5 w-5" />} /><CardBody><div className="flex flex-wrap gap-2">
          {stats.topActions.map((a: any) => <Badge key={a.action} tone="info">{a.action} ({a._count})</Badge>)}
        </div></CardBody></Card>
      )}

      <AdminFilterBar>
        <SearchInput param="search" placeholder={t("بحث بالإجراء أو المعرف…", "Search by action or ID…")} className="flex-1 min-w-[240px]" />
        <FilterSelect param="action" label={t("الإجراء", "Action")} options={[
          { label: t("الكل", "All"), value: "ALL" },
          ...actionTypes.map((a) => ({ label: `${a.action} (${a.count})`, value: a.action })),
        ]} />
        <FilterSelect param="entity" label={t("الكيان", "Entity")} options={[
          { label: t("الكل", "All"), value: "ALL" },
          ...entityTypes.map((e) => ({ label: `${e.entity} (${e.count})`, value: e.entity })),
        ]} />
        <FilterSelect param="datePreset" label={t("المدى", "Range")} options={[
          { label: t("الكل", "All time"), value: "all" },
          { label: t("آخر 24 ساعة", "Last 24h"), value: "24h" },
          { label: t("آخر 7 أيام", "Last 7 days"), value: "7d" },
          { label: t("آخر 30 يوماً", "Last 30 days"), value: "30d" },
        ]} />
      </AdminFilterBar>

      {result.logs.length === 0 ? (
        <Card><CardBody className="py-16 text-center"><History className="mx-auto h-12 w-12 text-ink-300" /><p className="mt-4 text-sm font-medium text-ink-600">{search ? (isAr ? "لا نتائج" : "No results") : (isAr ? "لا سجلات بعد." : "No audit entries yet.")}</p></CardBody></Card>
      ) : (
        <Card><CardBody className="p-0"><div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="border-b border-ink-200 bg-ink-50 text-xs font-semibold uppercase tracking-wide text-ink-500">
            <th className="px-4 py-3 text-start">{t("الإجراء", "Action")}</th>
            <th className="px-4 py-3 text-start">{t("الكيان", "Entity")}</th>
            <th className="px-4 py-3 text-start">{t("الفاعل", "Actor")}</th>
            <th className="px-4 py-3 text-start">{t("السبب", "Reason")}</th>
            <th className="px-4 py-3 text-start">{t("IP", "IP")}</th>
            <th className="px-4 py-3 text-start">{t("التاريخ", "Time")}</th>
            <th className="px-4 py-3 text-end">{t("إجراء", "Action")}</th>
          </tr></thead>
          <tbody className="divide-y divide-ink-100">
            {result.logs.map((log: any) => (
              <tr key={log.id} className="hover:bg-ink-50/50">
                <td className="px-4 py-3"><Link href={`/admin/audit/${log.id}`} className="font-mono text-xs text-brand-700 hover:underline">{log.action}</Link></td>
                <td className="px-4 py-3"><Badge tone="neutral">{log.entity}</Badge></td>
                <td className="px-4 py-3 text-sm text-ink-700">{log.actorName}</td>
                <td className="px-4 py-3 text-xs text-ink-500">{log.reasonCode ?? "—"}</td>
                <td className="px-4 py-3 font-mono text-xs text-ink-500">{log.ipAddress ?? "—"}</td>
                <td className="px-4 py-3 text-xs text-ink-500">{log.createdAt.toLocaleString(isAr ? "ar-AE" : "en-US")}</td>
                <td className="px-4 py-3 text-end"><Link href={`/admin/audit/${log.id}`}><button className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50">{t("عرض", "View")}<ArrowIcon className="h-3 w-3" /></button></Link></td>
              </tr>
            ))}
          </tbody>
        </table></div></CardBody></Card>
      )}
      <AdminPagination page={result.page} totalPages={result.totalPages} />
    </div>
  );
}
