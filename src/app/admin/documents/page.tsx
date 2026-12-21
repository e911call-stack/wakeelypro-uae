import Link from "next/link";
import { cookies } from "next/headers";
import { requirePermission } from "@/lib/session-server";
import { getAdminDocuments, type DocumentListFilters } from "@/lib/admin/documents";
import { AdminFilterBar, FilterSelect, SearchInput } from "@/components/admin/filter-bar";
import { AdminPagination } from "@/components/admin/pagination";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { FileText, ArrowRight, ArrowLeft } from "lucide-react";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;
const DOC_STATUSES = ["PENDING", "PROCESSED", "REVIEWED", "FAILED"];
const DOC_TYPES = ["rental", "employment", "traffic", "consumer", "general"];

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

export default async function AdminDocumentsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await requirePermission("documents:read");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const sp = await searchParams;
  const page = Math.max(parseInt((sp.page as string) ?? "1", 10) || 1, 1);
  const search = (sp.search as string) ?? "";
  const status = (sp.status as string) ?? "ALL";
  const type = (sp.type as string) ?? "ALL";

  const result = await getAdminDocuments({
    search: search || undefined,
    status: status as DocumentListFilters["status"],
    type: type as DocumentListFilters["type"],
    page,
    pageSize: PAGE_SIZE,
  });

  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;
  const statusTone = (s: string): "neutral" | "info" | "success" | "warning" | "danger" => {
    if (s === "PROCESSED") return "success";
    if (s === "REVIEWED") return "info";
    if (s === "PENDING") return "warning";
    if (s === "FAILED") return "danger";
    return "neutral";
  };

  const formatSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700">
          <FileText className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold text-ink-900">{t("المستندات", "Documents")}</h1>
          <p className="text-sm text-ink-500">{t(`${result.total} مستند`, `${result.total} documents`)}</p>
        </div>
      </div>

      <AdminFilterBar>
        <SearchInput param="search" placeholder={t("بحث بالعنوان أو اسم المالك…", "Search by title or owner name…")} className="flex-1 min-w-[240px]" />
        <FilterSelect
          param="status"
          label={t("الحالة", "Status")}
          options={[
            { label: t("الكل", "All"), value: "ALL" },
            ...DOC_STATUSES.map((s) => ({ label: s, value: s })),
          ]}
        />
        <FilterSelect
          param="type"
          label={t("النوع", "Type")}
          options={[
            { label: t("الكل", "All"), value: "ALL" },
            ...DOC_TYPES.map((tp) => ({ label: tp, value: tp })),
          ]}
        />
      </AdminFilterBar>

      {result.documents.length === 0 ? (
        <Card>
          <CardBody className="py-16 text-center">
            <FileText className="mx-auto h-12 w-12 text-ink-300" />
            <p className="mt-4 text-sm font-medium text-ink-600">
              {search
                ? (isAr ? `لا مستندات تطابق "${search}"` : `No documents match "${search}"`)
                : (isAr ? "لا مستندات مرفوعة بعد." : "No documents uploaded yet.")}
            </p>
          </CardBody>
        </Card>
      ) : (
        <Card>
          <CardBody className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-ink-200 bg-ink-50 text-xs font-semibold uppercase tracking-wide text-ink-500">
                    <th className="px-4 py-3 text-start">{t("المستند", "Document")}</th>
                    <th className="px-4 py-3 text-start">{t("المالك", "Owner")}</th>
                    <th className="px-4 py-3 text-start">{t("النوع", "Type")}</th>
                    <th className="px-4 py-3 text-start">{t("الحجم", "Size")}</th>
                    <th className="px-4 py-3 text-start">{t("الحالة", "Status")}</th>
                    <th className="px-4 py-3 text-start">{t("التحليلات", "Analyses")}</th>
                    <th className="px-4 py-3 text-start">{t("التاريخ", "Date")}</th>
                    <th className="px-4 py-3 text-end">{t("إجراء", "Action")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {result.documents.map((d) => (
                    <tr key={d.id} className="hover:bg-ink-50/50">
                      <td className="px-4 py-3">
                        <Link href={`/admin/documents/${d.id}`} className="group flex items-center gap-2">
                          <FileText className="h-4 w-4 shrink-0 text-ink-400" />
                          <span className="truncate text-sm font-semibold text-ink-900 group-hover:text-brand-700">{d.title}</span>
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-sm text-ink-700">{d.ownerName}</td>
                      <td className="px-4 py-3"><Badge tone="info">{d.documentType}</Badge></td>
                      <td className="px-4 py-3 text-xs text-ink-500">{formatSize(d.fileSize)}</td>
                      <td className="px-4 py-3"><Badge tone={statusTone(d.status)}>{d.status}</Badge></td>
                      <td className="px-4 py-3 text-xs text-ink-500">{d.analysisCount}</td>
                      <td className="px-4 py-3 text-xs text-ink-500">{d.createdAt.toLocaleDateString(isAr ? "ar-AE" : "en-US")}</td>
                      <td className="px-4 py-3 text-end">
                        <Link href={`/admin/documents/${d.id}`}>
                          <button className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50">
                            {t("عرض", "View")}
                            <ArrowIcon className="h-3 w-3" />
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
