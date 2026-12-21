import Link from "next/link";
import { cookies } from "next/headers";
import { requirePermission } from "@/lib/session-server";
import { getAdminCorpus, type CorpusListFilters, LAW_TYPES, CORPUS_STATUSES } from "@/lib/admin/legal-corpus";
import { AdminFilterBar, FilterSelect, SearchInput } from "@/components/admin/filter-bar";
import { AdminPagination } from "@/components/admin/pagination";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BookOpen, ArrowRight, ArrowLeft, Plus, CheckCircle2, Upload } from "lucide-react";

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

export default async function AdminLawPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await requirePermission("legal_content:read");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const sp = await searchParams;
  const page = Math.max(parseInt((sp.page as string) ?? "1", 10) || 1, 1);
  const search = (sp.search as string) ?? "";
  const status = (sp.status as string) ?? "ALL";
  const lawType = (sp.type as string) ?? "ALL";

  const result = await getAdminCorpus({
    search: search || undefined,
    status: status as CorpusListFilters["status"],
    lawType,
    page,
    pageSize: PAGE_SIZE,
  });

  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;
  const statusTone = (s: string): "neutral" | "info" | "success" | "warning" | "danger" => {
    if (s === "in_force") return "success";
    if (s === "amended") return "warning";
    if (s === "repealed" || s === "superseded") return "danger";
    return "neutral";
  };

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700">
            <BookOpen className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-ink-900">{t("قاعدة المعرفة القانونية", "Legal Knowledge")}</h1>
            <p className="text-sm text-ink-500">{t(`${result.total} مقال قانوني`, `${result.total} legal articles`)}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/admin/law/import">
            <Button icon={<Upload className="h-4 w-4" />}>
              {t("استيراد جماعي", "Bulk import")}
            </Button>
          </Link>
          <Link href="/admin/law/new">
            <Button icon={<Plus className="h-4 w-4" />}>
              {t("مقال جديد", "New Article")}
            </Button>
          </Link>
        </div>
      </div>

      <AdminFilterBar>
        <SearchInput param="search" placeholder={t("بحث بالاسم أو المادة أو المحتوى…", "Search by name, article, or content…")} className="flex-1 min-w-[240px]" />
        <FilterSelect param="status" label={t("الحالة", "Status")} options={[
          { label: t("الكل", "All"), value: "ALL" },
          ...CORPUS_STATUSES.map((s) => ({ label: s, value: s })),
        ]} />
        <FilterSelect param="type" label={t("النوع", "Type")} options={[
          { label: t("الكل", "All"), value: "ALL" },
          ...LAW_TYPES.map((tp) => ({ label: tp, value: tp })),
        ]} />
      </AdminFilterBar>

      {result.items.length === 0 ? (
        <Card><CardBody className="py-16 text-center">
          <BookOpen className="mx-auto h-12 w-12 text-ink-300" />
          <p className="mt-4 text-sm font-medium text-ink-600">
            {search ? (isAr ? `لا نتائج تطابق "${search}"` : `No results match "${search}"`) : (isAr ? "لا مقالات بعد." : "No articles yet.")}
          </p>
        </CardBody></Card>
      ) : (
        <Card>
          <CardBody className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-ink-200 bg-ink-50 text-xs font-semibold uppercase tracking-wide text-ink-500">
                    <th className="px-4 py-3 text-start">{t("القانون", "Law")}</th>
                    <th className="px-4 py-3 text-start">{t("المادة", "Article")}</th>
                    <th className="px-4 py-3 text-start">{t("النوع", "Type")}</th>
                    <th className="px-4 py-3 text-start">{t("الحالة", "Status")}</th>
                    <th className="px-4 py-3 text-start">{t("RAG", "RAG")}</th>
                    <th className="px-4 py-3 text-start">{t("آخر تحديث", "Updated")}</th>
                    <th className="px-4 py-3 text-end">{t("إجراء", "Action")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {result.items.map((item) => (
                    <tr key={item.id} className="hover:bg-ink-50/50">
                      <td className="px-4 py-3">
                        <Link href={`/admin/law/${item.id}`} className="group">
                          <div className="truncate text-sm font-semibold text-ink-900 group-hover:text-brand-700">{item.lawName}</div>
                          {item.lawNameEn && <div className="truncate text-xs text-ink-400">{item.lawNameEn}</div>}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-600">
                        {item.articleNumber || <span className="text-ink-300">—</span>}
                        {item.title && <div className="max-w-[200px] truncate text-ink-400">{item.title}</div>}
                      </td>
                      <td className="px-4 py-3"><Badge tone="neutral">{item.lawType}</Badge></td>
                      <td className="px-4 py-3"><Badge tone={statusTone(item.status)}>{item.status}</Badge></td>
                      <td className="px-4 py-3">
                        {item.hasEmbedding ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <span className="text-xs text-ink-300">{t("لا", "No")}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-500">{item.updatedAt.toLocaleDateString(isAr ? "ar-AE" : "en-US")}</td>
                      <td className="px-4 py-3 text-end">
                        <Link href={`/admin/law/${item.id}`}>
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
