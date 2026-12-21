import Link from "next/link";
import {cookies} from "next/headers";
import {requirePermission} from "@/lib/session-server";
import {getAdminReviews} from "@/lib/admin/moderation";
import {AdminFilterBar, FilterSelect, SearchInput} from "@/components/admin/filter-bar";
import {AdminPagination} from "@/components/admin/pagination";
import {Card, CardBody} from "@/components/ui/card";
import {Star, ArrowRight, ArrowLeft} from "lucide-react";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 20;

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AdminReviewsPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  await requirePermission("moderation:read");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const sp = await searchParams;
  const page = Math.max(parseInt((sp.page as string) ?? "1", 10) || 1, 1);
  const search = (sp.search as string) ?? "";
  const minRating = sp.minRating ? parseInt(sp.minRating as string, 10) : undefined;
  const result = await getAdminReviews({ search: search || undefined, minRating, page, pageSize: PAGE_SIZE });
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><Star className="h-6 w-6" /></div>
        <div><h1 className="text-2xl font-extrabold text-ink-900">{t("التقييمات والمراجعات", "Reviews & Reputation")}</h1><p className="text-sm text-ink-500">{t(`${result.total} تقييم`, `${result.total} reviews`)}</p></div>
      </div>
      <AdminFilterBar>
        <SearchInput param="search" placeholder={t("بحث بالتعليق أو الاسم…", "Search by comment or name…")} className="flex-1 min-w-[240px]" />
        <FilterSelect param="minRating" label={t("التقييم", "Rating")} options={[{ label: t("الكل", "All"), value: "" }, { label: "1★", value: "1" }, { label: "2★+", value: "2" }, { label: "3★+", value: "3" }, { label: "4★+", value: "4" }, { label: "5★", value: "5" }]} />
      </AdminFilterBar>
      {result.reviews.length === 0 ? (
        <Card><CardBody className="py-16 text-center"><Star className="mx-auto h-12 w-12 text-ink-300" /><p className="mt-4 text-sm font-medium text-ink-600">{search ? (isAr ? "لا نتائج" : "No results") : (isAr ? "لا تقييمات بعد." : "No reviews yet.")}</p></CardBody></Card>
      ) : (
        <Card><CardBody className="p-0"><div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="border-b border-ink-200 bg-ink-50 text-xs font-semibold uppercase tracking-wide text-ink-500">
            <th className="px-4 py-3 text-start">{t("العميل", "User")}</th>
            <th className="px-4 py-3 text-start">{t("المحامي", "Lawyer")}</th>
            <th className="px-4 py-3 text-start">{t("التقييم", "Rating")}</th>
            <th className="px-4 py-3 text-start">{t("التعليق", "Comment")}</th>
            <th className="px-4 py-3 text-start">{t("التاريخ", "Date")}</th>
            <th className="px-4 py-3 text-end">{t("إجراء", "Action")}</th>
          </tr></thead>
          <tbody className="divide-y divide-ink-100">
            {result.reviews.map((r: any) => (
              <tr key={r.id} className="hover:bg-ink-50/50">
                <td className="px-4 py-3 text-sm font-medium text-ink-900">{r.userName}</td>
                <td className="px-4 py-3 text-sm text-ink-700">{r.lawyerName}</td>
                <td className="px-4 py-3"><span className="inline-flex items-center gap-1 font-bold text-amber-600"><Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />{r.rating}</span></td>
                <td className="px-4 py-3 max-w-xs truncate text-xs text-ink-600">{r.comment ?? "—"}</td>
                <td className="px-4 py-3 text-xs text-ink-500">{r.createdAt.toLocaleDateString(isAr ? "ar-AE" : "en-US")}</td>
                <td className="px-4 py-3 text-end"><Link href={`/admin/reviews/${r.id}`}><button className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50">{t("عرض", "View")}<ArrowIcon className="h-3 w-3" /></button></Link></td>
              </tr>
            ))}
          </tbody>
        </table></div></CardBody></Card>
      )}
      <AdminPagination page={result.page} totalPages={result.totalPages} />
    </div>
  );
}
