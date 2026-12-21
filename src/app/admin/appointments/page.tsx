import Link from "next/link";
import { cookies } from "next/headers";
import { requirePermission } from "@/lib/session-server";
import { getAdminAppointments, type AppointmentListFilters } from "@/lib/admin/operations";
import { AdminFilterBar, FilterSelect, SearchInput } from "@/components/admin/filter-bar";
import { AdminPagination } from "@/components/admin/pagination";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Calendar, ArrowRight, ArrowLeft } from "lucide-react";
import type { AppointmentStatus } from "@prisma/client";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 20;
const STATUSES: AppointmentStatus[] = ["PENDING_PAYMENT", "PAID", "CONFIRMED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "NO_SHOW"];

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AdminAppointmentsPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  await requirePermission("appointments:read");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const sp = await searchParams;
  const page = Math.max(parseInt((sp.page as string) ?? "1", 10) || 1, 1);
  const search = (sp.search as string) ?? "";
  const status = (sp.status as string) ?? "ALL";
  const result = await getAdminAppointments({ search: search || undefined, status: status as AppointmentListFilters["status"], page, pageSize: PAGE_SIZE });
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;
  const tone = (s: string) => s === "COMPLETED" ? "success" : s === "CANCELLED" || s === "NO_SHOW" ? "danger" : s === "CONFIRMED" ? "info" : "warning";

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><Calendar className="h-6 w-6" /></div>
        <div><h1 className="text-2xl font-extrabold text-ink-900">{t("المواعيد", "Appointments")}</h1><p className="text-sm text-ink-500">{t(`${result.total} موعد`, `${result.total} appointments`)}</p></div>
      </div>
      <AdminFilterBar>
        <SearchInput param="search" placeholder={t("بحث بالاسم أو الوصف…", "Search by name or description…")} className="flex-1 min-w-[240px]" />
        <FilterSelect param="status" label={t("الحالة", "Status")} options={[{ label: t("الكل", "All"), value: "ALL" }, ...STATUSES.map((s) => ({ label: s, value: s }))]} />
      </AdminFilterBar>
      {result.appointments.length === 0 ? (
        <Card><CardBody className="py-16 text-center"><Calendar className="mx-auto h-12 w-12 text-ink-300" /><p className="mt-4 text-sm font-medium text-ink-600">{search ? (isAr ? `لا نتائج` : `No results`) : (isAr ? "لا مواعيد بعد." : "No appointments yet.")}</p></CardBody></Card>
      ) : (
        <Card><CardBody className="p-0"><div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="border-b border-ink-200 bg-ink-50 text-xs font-semibold uppercase tracking-wide text-ink-500">
            <th className="px-4 py-3 text-start">{t("العميل", "Client")}</th>
            <th className="px-4 py-3 text-start">{t("المحامي", "Lawyer")}</th>
            <th className="px-4 py-3 text-start">{t("التاريخ", "Date")}</th>
            <th className="px-4 py-3 text-start">{t("النوع", "Type")}</th>
            <th className="px-4 py-3 text-start">{t("المدينة", "City")}</th>
            <th className="px-4 py-3 text-start">{t("الحالة", "Status")}</th>
            <th className="px-4 py-3 text-end">{t("إجراء", "Action")}</th>
          </tr></thead>
          <tbody className="divide-y divide-ink-100">
            {result.appointments.map((a) => (
              <tr key={a.id} className="hover:bg-ink-50/50">
                <td className="px-4 py-3 text-sm font-medium text-ink-900">{a.clientName}</td>
                <td className="px-4 py-3 text-sm text-ink-700">{a.lawyerName}</td>
                <td className="px-4 py-3 text-xs text-ink-500">{a.startAt.toLocaleDateString(isAr ? "ar-AE" : "en-US")} {a.startAt.toLocaleTimeString(isAr ? "ar-AE" : "en-US", { hour: "2-digit", minute: "2-digit" })}</td>
                <td className="px-4 py-3">{a.matterType ? <Badge tone="info">{a.matterType}</Badge> : <span className="text-ink-400">—</span>}</td>
                <td className="px-4 py-3 text-xs text-ink-500">{a.city ?? "—"}</td>
                <td className="px-4 py-3"><Badge tone={tone(a.status) as any}>{a.status}</Badge></td>
                <td className="px-4 py-3 text-end"><Link href={`/admin/appointments/${a.id}`}><button className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50">{t("عرض", "View")}<ArrowIcon className="h-3 w-3" /></button></Link></td>
              </tr>
            ))}
          </tbody>
        </table></div></CardBody></Card>
      )}
      <AdminPagination page={result.page} totalPages={result.totalPages} />
    </div>
  );
}
