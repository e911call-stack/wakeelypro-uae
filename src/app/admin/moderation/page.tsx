import Link from "next/link";
import {cookies} from "next/headers";
import {requirePermission} from "@/lib/session-server";
import {getAdminReports} from "@/lib/admin/moderation";
import {AdminFilterBar, FilterSelect, SearchInput} from "@/components/admin/filter-bar";
import {AdminPagination} from "@/components/admin/pagination";
import {Card, CardBody} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {Shield, ArrowRight, ArrowLeft} from "lucide-react";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 20;
const REPORT_STATUSES = ["open", "under_review", "resolved", "dismissed", "escalated"];
const REPORT_REASONS = ["spam", "advertising", "abuse", "personal_data", "fake_legal", "impersonation", "inappropriate", "ai_misinformation", "dangerous_instructions", "other"];

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AdminModerationPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  await requirePermission("moderation:read");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const sp = await searchParams;
  const page = Math.max(parseInt((sp.page as string) ?? "1", 10) || 1, 1);
  const search = (sp.search as string) ?? "";
  const status = (sp.status as string) ?? "ALL";
  const reason = (sp.reason as string) ?? "ALL";
  const result = await getAdminReports({ search: search || undefined, status, reason, page, pageSize: PAGE_SIZE });
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;
  const statusTone = (s: string) => s === "resolved" ? "success" : s === "dismissed" ? "neutral" : s === "escalated" ? "danger" : "warning";

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><Shield className="h-6 w-6" /></div>
        <div><h1 className="text-2xl font-extrabold text-ink-900">{t("الإشراف على المحتوى", "Content Moderation")}</h1><p className="text-sm text-ink-500">{t(`${result.total} بلاغ`, `${result.total} reports`)}</p></div>
      </div>
      <AdminFilterBar>
        <SearchInput param="search" placeholder={t("بحث في التفاصيل…", "Search details…")} className="flex-1 min-w-[240px]" />
        <FilterSelect param="status" label={t("الحالة", "Status")} options={[{ label: t("الكل", "All"), value: "ALL" }, ...REPORT_STATUSES.map((s) => ({ label: s, value: s }))]} />
        <FilterSelect param="reason" label={t("السبب", "Reason")} options={[{ label: t("الكل", "All"), value: "ALL" }, ...REPORT_REASONS.map((r) => ({ label: r, value: r }))]} />
      </AdminFilterBar>
      {result.reports.length === 0 ? (
        <Card><CardBody className="py-16 text-center"><Shield className="mx-auto h-12 w-12 text-ink-300" /><p className="mt-4 text-sm font-medium text-ink-600">{search ? (isAr ? "لا نتائج" : "No results") : (isAr ? "لا بلاغات بعد." : "No reports yet.")}</p></CardBody></Card>
      ) : (
        <Card><CardBody className="p-0"><div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="border-b border-ink-200 bg-ink-50 text-xs font-semibold uppercase tracking-wide text-ink-500">
            <th className="px-4 py-3 text-start">{t("المُبلّغ", "Reporter")}</th>
            <th className="px-4 py-3 text-start">{t("السبب", "Reason")}</th>
            <th className="px-4 py-3 text-start">{t("النوع", "Entity Type")}</th>
            <th className="px-4 py-3 text-start">{t("التفاصيل", "Details")}</th>
            <th className="px-4 py-3 text-start">{t("الحالة", "Status")}</th>
            <th className="px-4 py-3 text-start">{t("التاريخ", "Date")}</th>
            <th className="px-4 py-3 text-end">{t("إجراء", "Action")}</th>
          </tr></thead>
          <tbody className="divide-y divide-ink-100">
            {result.reports.map((r: any) => (
              <tr key={r.id} className="hover:bg-ink-50/50">
                <td className="px-4 py-3 text-sm font-medium text-ink-900">{r.reporterName}</td>
                <td className="px-4 py-3"><Badge tone="danger">{r.reason}</Badge></td>
                <td className="px-4 py-3 text-xs text-ink-600">{r.entityType}</td>
                <td className="px-4 py-3 max-w-xs truncate text-xs text-ink-500">{r.details ?? "—"}</td>
                <td className="px-4 py-3"><Badge tone={statusTone(r.status) as any}>{r.status}</Badge></td>
                <td className="px-4 py-3 text-xs text-ink-500">{r.createdAt.toLocaleDateString(isAr ? "ar-AE" : "en-US")}</td>
                <td className="px-4 py-3 text-end"><Link href={`/admin/moderation/${r.id}`}><button className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50">{t("عرض", "View")}<ArrowIcon className="h-3 w-3" /></button></Link></td>
              </tr>
            ))}
          </tbody>
        </table></div></CardBody></Card>
      )}
      <AdminPagination page={result.page} totalPages={result.totalPages} />
    </div>
  );
}
