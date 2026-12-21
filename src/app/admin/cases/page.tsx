import Link from "next/link";
import { cookies } from "next/headers";
import { requirePermission } from "@/lib/session-server";
import { getAdminCases, type CaseListFilters } from "@/lib/admin/cases";
import { AdminFilterBar, FilterSelect, SearchInput } from "@/components/admin/filter-bar";
import { AdminPagination } from "@/components/admin/pagination";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Briefcase, ArrowRight, ArrowLeft, FileText, Clock } from "lucide-react";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;
const MATTER_STATUSES = ["new_matter", "intake", "awaiting_documents", "lawyer_requested", "lawyer_assigned", "consultation_scheduled", "active", "resolved", "closed"];

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

export default async function AdminCasesPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await requirePermission("cases:read");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const sp = await searchParams;
  const page = Math.max(parseInt((sp.page as string) ?? "1", 10) || 1, 1);
  const search = (sp.search as string) ?? "";
  const status = (sp.status as string) ?? "ALL";
  const stale = sp.filter === "stale";

  const result = await getAdminCases({
    search: search || undefined,
    status: status as CaseListFilters["status"],
    stale,
    page,
    pageSize: PAGE_SIZE,
  });

  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;
  const statusTone = (s: string): "neutral" | "info" | "success" | "warning" | "danger" => {
    if (s === "resolved" || s === "closed") return "success";
    if (s === "active") return "info";
    if (s === "new_matter" || s === "intake") return "warning";
    return "neutral";
  };

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700">
          <Briefcase className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold text-ink-900">{t("القضايا", "Cases")}</h1>
          <p className="text-sm text-ink-500">
            {t(`${result.total} قضية`, `${result.total} cases`)}
            {stale && <span className="ms-2 text-amber-600">{t("(متوقفة منذ 30+ يوماً)", "(stale 30+ days)")}</span>}
          </p>
        </div>
      </div>

      <AdminFilterBar>
        <SearchInput param="search" placeholder={t("بحث بعنوان القضية أو اسم العميل…", "Search by case title or client name…")} className="flex-1 min-w-[240px]" />
        <FilterSelect
          param="status"
          label={t("الحالة", "Status")}
          options={[
            { label: t("الكل", "All"), value: "ALL" },
            ...MATTER_STATUSES.map((s) => ({ label: s, value: s })),
          ]}
        />
      </AdminFilterBar>

      {result.cases.length === 0 ? (
        <Card>
          <CardBody className="py-16 text-center">
            <Briefcase className="mx-auto h-12 w-12 text-ink-300" />
            <p className="mt-4 text-sm font-medium text-ink-600">
              {search
                ? (isAr ? `لا قضايا تطابق "${search}"` : `No cases match "${search}"`)
                : (isAr ? "لا قضايا بعد." : "No cases yet.")}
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
                    <th className="px-4 py-3 text-start">{t("القضية", "Case")}</th>
                    <th className="px-4 py-3 text-start">{t("العميل", "Client")}</th>
                    <th className="px-4 py-3 text-start">{t("المحامي", "Lawyer")}</th>
                    <th className="px-4 py-3 text-start">{t("الحالة", "Status")}</th>
                    <th className="px-4 py-3 text-start">{t("المستندات", "Docs")}</th>
                    <th className="px-4 py-3 text-start">{t("آخر تحديث", "Updated")}</th>
                    <th className="px-4 py-3 text-end">{t("إجراء", "Action")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {result.cases.map((c) => {
                    const isStale = (Date.now() - c.updatedAt.getTime()) > 30 * 24 * 60 * 60 * 1000;
                    return (
                      <tr key={c.id} className="hover:bg-ink-50/50">
                        <td className="px-4 py-3">
                          <Link href={`/admin/cases/${c.id}`} className="group">
                            <div className="truncate text-sm font-semibold text-ink-900 group-hover:text-brand-700">{c.title}</div>
                            {c.urgency && <div className="text-xs text-ink-400">{c.urgency}</div>}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-sm text-ink-700">{c.clientName}</td>
                        <td className="px-4 py-3 text-sm text-ink-700">
                          {c.lawyerName ? (
                            <Link href={`/admin/lawyers/${c.lawyerId}`} className="text-brand-700 hover:underline">
                              {c.lawyerName}
                            </Link>
                          ) : (
                            <span className="text-ink-400">{t("غير مُسند", "Unassigned")}</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={statusTone(c.status)}>{c.status}</Badge>
                          {isStale && <Badge tone="warning" className="ms-1"><Clock className="h-3 w-3" /></Badge>}
                        </td>
                        <td className="px-4 py-3 text-xs text-ink-500">
                          <span className="inline-flex items-center gap-1">
                            <FileText className="h-3 w-3" />
                            {c.documentCount}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-ink-500">
                          {c.updatedAt.toLocaleDateString(isAr ? "ar-AE" : "en-US")}
                        </td>
                        <td className="px-4 py-3 text-end">
                          <Link href={`/admin/cases/${c.id}`}>
                            <button className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50">
                              {t("عرض", "View")}
                              <ArrowIcon className="h-3 w-3" />
                            </button>
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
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
