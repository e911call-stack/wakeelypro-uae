import Link from "next/link";
import { cookies } from "next/headers";
import { requireVerifiedLawyerPage } from "@/lib/session-server";
import { prisma } from "@/lib/db";
import { AdminFilterBar, FilterSelect } from "@/components/admin/filter-bar";
import { AdminPagination } from "@/components/admin/pagination";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Calendar, ArrowRight, ArrowLeft } from "lucide-react";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 20;

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AttorneyAppointmentsPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const { lawyerId } = await requireVerifiedLawyerPage();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const sp = await searchParams;
  const page = Math.max(parseInt((sp.page as string) ?? "1", 10) || 1, 1);
  const status = (sp.status as string) ?? "ALL";
  const now = new Date();
  const where: Record<string, unknown> = { lawyerProfileId: lawyerId };
  if (status === "today") where.startAt = { gte: new Date(now.getFullYear(), now.getMonth(), now.getDate()), lt: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) };
  else if (status === "upcoming") where.startAt = { gte: now };
  else if (status === "past") where.startAt = { lt: now };
  else if (status !== "ALL") where.status = status;
  const skip = (page - 1) * PAGE_SIZE;
  const [rows, total] = await Promise.all([
    prisma.appointment.findMany({ where, skip, take: PAGE_SIZE, orderBy: { startAt: "desc" }, include: { clientUser: { select: { name: true } } } }),
    prisma.appointment.count({ where }),
  ]);
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;
  const tone = (s: string) => s === "COMPLETED" ? "success" : s === "CANCELLED" || s === "NO_SHOW" ? "danger" : s === "CONFIRMED" ? "info" : "warning";

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><Calendar className="h-6 w-6" /></div>
        <div><h1 className="text-2xl font-extrabold text-ink-900">{t("المواعيد", "Appointments")}</h1><p className="text-sm text-ink-500">{t(`${total} موعد`, `${total} appointments`)}</p></div>
      </div>
      <AdminFilterBar>
        <FilterSelect param="status" label={t("الحالة", "Status")} options={[
          { label: t("الكل", "All"), value: "ALL" }, { label: t("اليوم", "Today"), value: "today" },
          { label: t("القادمة", "Upcoming"), value: "upcoming" }, { label: t("السابقة", "Past"), value: "past" },
          { label: "PENDING_PAYMENT", value: "PENDING_PAYMENT" }, { label: "CONFIRMED", value: "CONFIRMED" },
          { label: "COMPLETED", value: "COMPLETED" }, { label: "CANCELLED", value: "CANCELLED" }, { label: "NO_SHOW", value: "NO_SHOW" },
        ]} />
      </AdminFilterBar>
      {rows.length === 0 ? (
        <Card><CardBody className="py-16 text-center"><Calendar className="mx-auto h-12 w-12 text-ink-300" /><p className="mt-4 text-sm font-medium text-ink-600">{t("لا مواعيد بعد.", "No appointments yet.")}</p></CardBody></Card>
      ) : (
        <Card><CardBody className="p-0"><div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="border-b border-ink-200 bg-ink-50 text-xs font-semibold uppercase tracking-wide text-ink-500">
            <th className="px-4 py-3 text-start">{t("العميل", "Client")}</th><th className="px-4 py-3 text-start">{t("التاريخ", "Date")}</th>
            <th className="px-4 py-3 text-start">{t("النوع", "Type")}</th><th className="px-4 py-3 text-start">{t("المدينة", "City")}</th>
            <th className="px-4 py-3 text-start">{t("الحالة", "Status")}</th><th className="px-4 py-3 text-end">{t("إجراء", "Action")}</th>
          </tr></thead>
          <tbody className="divide-y divide-ink-100">
            {rows.map((a: any) => (
              <tr key={a.id} className="hover:bg-ink-50/50">
                <td className="px-4 py-3 text-sm font-medium text-ink-900">{a.clientUser?.name ?? "—"}</td>
                <td className="px-4 py-3 text-xs text-ink-500">{a.startAt.toLocaleDateString(isAr ? "ar-AE" : "en-US")} {a.startAt.toLocaleTimeString(isAr ? "ar-AE" : "en-US", { hour: "2-digit", minute: "2-digit" })}</td>
                <td className="px-4 py-3">{a.matterType ? <Badge tone="info">{a.matterType}</Badge> : <span className="text-ink-400">—</span>}</td>
                <td className="px-4 py-3 text-xs text-ink-500">{a.city ?? "—"}</td>
                <td className="px-4 py-3"><Badge tone={tone(a.status) as any}>{a.status}</Badge></td>
                <td className="px-4 py-3 text-end"><Link href={`/attorney/appointments/${a.id}`}><button className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50">{t("عرض", "View")}<ArrowIcon className="h-3 w-3" /></button></Link></td>
              </tr>
            ))}
          </tbody>
        </table></div></CardBody></Card>
      )}
      <AdminPagination page={page} totalPages={Math.ceil(total / PAGE_SIZE)} />
    </div>
  );
}
