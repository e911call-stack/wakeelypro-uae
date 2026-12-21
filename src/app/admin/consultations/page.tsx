import Link from "next/link";
import { cookies } from "next/headers";
import { requirePermission } from "@/lib/session-server";
import { getAdminConsultations, type ConsultationListFilters } from "@/lib/admin/operations";
import { AdminFilterBar, FilterSelect, SearchInput } from "@/components/admin/filter-bar";
import { AdminPagination } from "@/components/admin/pagination";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { MessageSquare, ArrowRight, ArrowLeft } from "lucide-react";
import type { ConsultationStatus } from "@prisma/client";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 20;
const STATUSES: ConsultationStatus[] = ["REQUESTED", "PAID", "ASSIGNED", "COMPLETED"];

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AdminConsultationsPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  await requirePermission("appointments:read");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const sp = await searchParams;
  const page = Math.max(parseInt((sp.page as string) ?? "1", 10) || 1, 1);
  const search = (sp.search as string) ?? "";
  const status = (sp.status as string) ?? "ALL";
  const result = await getAdminConsultations({ search: search || undefined, status: status as ConsultationListFilters["status"], page, pageSize: PAGE_SIZE });
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;
  const tone = (s: string) => s === "COMPLETED" ? "success" : s === "ASSIGNED" ? "info" : s === "PAID" ? "info" : "warning";

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><MessageSquare className="h-6 w-6" /></div>
        <div><h1 className="text-2xl font-extrabold text-ink-900">{t("الاستشارات", "Consultations")}</h1><p className="text-sm text-ink-500">{t(`${result.total} استشارة`, `${result.total} consultations`)}</p></div>
      </div>
      <AdminFilterBar>
        <SearchInput param="search" placeholder={t("بحث بالسؤال أو الاسم…", "Search by question or name…")} className="flex-1 min-w-[240px]" />
        <FilterSelect param="status" label={t("الحالة", "Status")} options={[{ label: t("الكل", "All"), value: "ALL" }, ...STATUSES.map((s) => ({ label: s, value: s }))]} />
      </AdminFilterBar>
      {result.consultations.length === 0 ? (
        <Card><CardBody className="py-16 text-center"><MessageSquare className="mx-auto h-12 w-12 text-ink-300" /><p className="mt-4 text-sm font-medium text-ink-600">{search ? (isAr ? `لا نتائج` : `No results`) : (isAr ? "لا استشارات بعد." : "No consultations yet.")}</p></CardBody></Card>
      ) : (
        <Card><CardBody className="p-0"><div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="border-b border-ink-200 bg-ink-50 text-xs font-semibold uppercase tracking-wide text-ink-500">
            <th className="px-4 py-3 text-start">{t("العميل", "User")}</th>
            <th className="px-4 py-3 text-start">{t("الوثيقة", "Document")}</th>
            <th className="px-4 py-3 text-start">{t("السؤال", "Question")}</th>
            <th className="px-4 py-3 text-start">{t("المحامي", "Lawyer")}</th>
            <th className="px-4 py-3 text-start">{t("الجولة", "Round")}</th>
            <th className="px-4 py-3 text-start">{t("الحالة", "Status")}</th>
            <th className="px-4 py-3 text-start">{t("التاريخ", "Date")}</th>
            <th className="px-4 py-3 text-end">{t("إجراء", "Action")}</th>
          </tr></thead>
          <tbody className="divide-y divide-ink-100">
            {result.consultations.map((c) => (
              <tr key={c.id} className="hover:bg-ink-50/50">
                <td className="px-4 py-3 text-sm font-medium text-ink-900">{c.userName}</td>
                <td className="px-4 py-3 max-w-xs truncate text-xs text-ink-600">{c.documentTitle}</td>
                <td className="px-4 py-3 max-w-xs truncate text-xs text-ink-600">{c.question ?? "—"}</td>
                <td className="px-4 py-3 text-sm text-ink-700">{c.lawyerName ?? "—"}</td>
                <td className="px-4 py-3 text-xs text-ink-500">{c.roundNumber}</td>
                <td className="px-4 py-3"><Badge tone={tone(c.status) as any}>{c.status}</Badge></td>
                <td className="px-4 py-3 text-xs text-ink-500">{c.createdAt.toLocaleDateString(isAr ? "ar-AE" : "en-US")}</td>
                <td className="px-4 py-3 text-end"><Link href={`/admin/consultations/${c.id}`}><button className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50">{t("عرض", "View")}<ArrowIcon className="h-3 w-3" /></button></Link></td>
              </tr>
            ))}
          </tbody>
        </table></div></CardBody></Card>
      )}
      <AdminPagination page={result.page} totalPages={result.totalPages} />
    </div>
  );
}
