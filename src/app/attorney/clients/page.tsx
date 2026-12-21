import Link from "next/link";
import { cookies } from "next/headers";
import { requireVerifiedLawyerPage } from "@/lib/session-server";
import { getAttorneyClients } from "@/lib/attorney/queries";
import { AdminFilterBar, SearchInput } from "@/components/admin/filter-bar";
import { AdminPagination } from "@/components/admin/pagination";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Users, ArrowRight, ArrowLeft } from "lucide-react";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 20;

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AttorneyClientsPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const { lawyerId } = await requireVerifiedLawyerPage();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const sp = await searchParams;
  const page = Math.max(parseInt((sp.page as string) ?? "1", 10) || 1, 1);
  const search = (sp.search as string) ?? "";
  const result = await getAttorneyClients(lawyerId, { search: search || undefined, page, pageSize: PAGE_SIZE });
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><Users className="h-6 w-6" /></div>
        <div><h1 className="text-2xl font-extrabold text-ink-900">{t("العملاء", "Clients")}</h1><p className="text-sm text-ink-500">{t(`${result.total} عميل`, `${result.total} clients`)}</p></div>
      </div>
      <AdminFilterBar>
        <SearchInput param="search" placeholder={t("بحث بالاسم أو البريد…", "Search by name or email…")} className="flex-1 min-w-[240px]" />
      </AdminFilterBar>
      {result.clients.length === 0 ? (
        <Card><CardBody className="py-16 text-center"><Users className="mx-auto h-12 w-12 text-ink-300" /><p className="mt-4 text-sm font-medium text-ink-600">{search ? (isAr ? "لا نتائج" : "No results") : (isAr ? "لا عملاء بعد." : "No clients yet.")}</p></CardBody></Card>
      ) : (
        <Card><CardBody className="p-0"><div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="border-b border-ink-200 bg-ink-50 text-xs font-semibold uppercase tracking-wide text-ink-500">
            <th className="px-4 py-3 text-start">{t("العميل", "Client")}</th>
            <th className="px-4 py-3 text-start">{t("الطلبات", "Inquiries")}</th>
            <th className="px-4 py-3 text-start">{t("الاستشارات", "Consultations")}</th>
            <th className="px-4 py-3 text-start">{t("المواعيد", "Appointments")}</th>
            <th className="px-4 py-3 text-start">{t("منذ", "Since")}</th>
            <th className="px-4 py-3 text-end">{t("إجراء", "Action")}</th>
          </tr></thead>
          <tbody className="divide-y divide-ink-100">
            {result.clients.map((c: any) => (
              <tr key={c.id} className="hover:bg-ink-50/50">
                <td className="px-4 py-3">
                  <Link href={`/attorney/clients/${c.id}`} className="group flex items-center gap-2">
                    <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink-100 text-xs font-bold text-ink-700">{c.name.slice(0, 1)}</div>
                    <div><div className="truncate text-sm font-semibold text-ink-900 group-hover:text-brand-700">{c.name}</div>{c.email && <div className="truncate text-xs text-ink-500">{c.email}</div>}</div>
                  </Link>
                </td>
                <td className="px-4 py-3"><Badge tone="neutral">{c._count?.leads ?? 0}</Badge></td>
                <td className="px-4 py-3"><Badge tone="info">{c._count?.consultations ?? 0}</Badge></td>
                <td className="px-4 py-3"><Badge tone="info">{c._count?.appointments ?? 0}</Badge></td>
                <td className="px-4 py-3 text-xs text-ink-500">{c.createdAt.toLocaleDateString(isAr ? "ar-AE" : "en-US")}</td>
                <td className="px-4 py-3 text-end"><Link href={`/attorney/clients/${c.id}`}><button className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50">{t("عرض", "View")}<ArrowIcon className="h-3 w-3" /></button></Link></td>
              </tr>
            ))}
          </tbody>
        </table></div></CardBody></Card>
      )}
      <AdminPagination page={result.page} totalPages={result.totalPages} />
    </div>
  );
}
