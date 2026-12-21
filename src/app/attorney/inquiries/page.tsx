import Link from "next/link";
import { cookies } from "next/headers";
import { requireVerifiedLawyerPage } from "@/lib/session-server";
import { getAttorneyInquiries } from "@/lib/attorney/queries";
import { AdminFilterBar, FilterSelect, SearchInput } from "@/components/admin/filter-bar";
import { AdminPagination } from "@/components/admin/pagination";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Inbox, ArrowRight, ArrowLeft } from "lucide-react";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 20;

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AttorneyInquiriesPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const { lawyerId } = await requireVerifiedLawyerPage();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const sp = await searchParams;
  const page = Math.max(parseInt((sp.page as string) ?? "1", 10) || 1, 1);
  const search = (sp.search as string) ?? "";
  const status = (sp.status as string) ?? "ALL";
  const result = await getAttorneyInquiries(lawyerId, { search: search || undefined, status, page, pageSize: PAGE_SIZE });
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;
  const tone = (s: string) => s === "CONVERTED" ? "success" : s === "ACCEPTED" ? "info" : s === "REJECTED" ? "danger" : "warning";

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><Inbox className="h-6 w-6" /></div>
        <div><h1 className="text-2xl font-extrabold text-ink-900">{t("الطلبات", "Inquiries")}</h1><p className="text-sm text-ink-500">{t(`${result.total} طلب`, `${result.total} inquiries`)}</p></div>
      </div>
      <AdminFilterBar>
        <SearchInput param="search" placeholder={t("بحث في الرسائل…", "Search messages…")} className="flex-1 min-w-[240px]" />
        <FilterSelect param="status" label={t("الحالة", "Status")} options={[
          { label: t("الكل", "All"), value: "ALL" },
          { label: t("بانتظار", "Pending"), value: "PENDING" },
          { label: t("مقبول", "Accepted"), value: "ACCEPTED" },
          { label: t("مرفوض", "Rejected"), value: "REJECTED" },
          { label: t("محوّل", "Converted"), value: "CONVERTED" },
        ]} />
      </AdminFilterBar>
      {result.inquiries.length === 0 ? (
        <Card><CardBody className="py-16 text-center"><Inbox className="mx-auto h-12 w-12 text-ink-300" /><p className="mt-4 text-sm font-medium text-ink-600">{search ? (isAr ? "لا نتائج" : "No results") : (isAr ? "لا طلبات بعد." : "No inquiries yet.")}</p></CardBody></Card>
      ) : (
        <Card><CardBody className="p-0"><div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="border-b border-ink-200 bg-ink-50 text-xs font-semibold uppercase tracking-wide text-ink-500">
            <th className="px-4 py-3 text-start">{t("العميل", "Client")}</th>
            <th className="px-4 py-3 text-start">{t("النوع", "Type")}</th>
            <th className="px-4 py-3 text-start">{t("الرسالة", "Message")}</th>
            <th className="px-4 py-3 text-start">{t("الرسوم", "Fee")}</th>
            <th className="px-4 py-3 text-start">{t("الحالة", "Status")}</th>
            <th className="px-4 py-3 text-start">{t("التاريخ", "Date")}</th>
            <th className="px-4 py-3 text-end">{t("إجراء", "Action")}</th>
          </tr></thead>
          <tbody className="divide-y divide-ink-100">
            {result.inquiries.map((l: any) => (
              <tr key={l.id} className="hover:bg-ink-50/50">
                <td className="px-4 py-3 text-sm font-medium text-ink-900">{l.user?.name ?? "—"}</td>
                <td className="px-4 py-3"><Badge tone="info">{l.documentType}</Badge></td>
                <td className="px-4 py-3 max-w-xs truncate text-xs text-ink-600">{l.message}</td>
                <td className="px-4 py-3 text-xs text-ink-500">{l.feeOffered ? `${l.feeOffered} ${t("درهم", "AED")}` : "—"}</td>
                <td className="px-4 py-3"><Badge tone={tone(l.status) as any}>{l.status}</Badge></td>
                <td className="px-4 py-3 text-xs text-ink-500">{l.createdAt.toLocaleDateString(isAr ? "ar-AE" : "en-US")}</td>
                <td className="px-4 py-3 text-end"><Link href={`/attorney/inquiries/${l.id}`}><button className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50">{t("عرض", "View")}<ArrowIcon className="h-3 w-3" /></button></Link></td>
              </tr>
            ))}
          </tbody>
        </table></div></CardBody></Card>
      )}
      <AdminPagination page={result.page} totalPages={result.totalPages} />
    </div>
  );
}
