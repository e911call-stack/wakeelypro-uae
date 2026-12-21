import Link from "next/link";
import { cookies } from "next/headers";
import { requirePermission } from "@/lib/session-server";
import { getAdminAnalyses, coerceReviewStatus } from "@/lib/admin/analysis";
import { AdminFilterBar, FilterSelect, SearchInput } from "@/components/admin/filter-bar";
import { AdminPagination } from "@/components/admin/pagination";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Sparkles, ArrowRight, ArrowLeft } from "lucide-react";
import type { ReviewStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;
const REVIEW_STATUSES: ReviewStatus[] = ["PENDING", "APPROVED", "REJECTED", "FLAGGED"];

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

export default async function AdminLegalAnalysisPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await requirePermission("analysis:read");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const sp = await searchParams;
  const page = Math.max(parseInt((sp.page as string) ?? "1", 10) || 1, 1);
  const search = (sp.search as string) ?? "";
  // Validate `status` against the ReviewStatus enum — bookmarks, share-links,
  // or stale history entries might carry an invalid value (e.g. the old
  // `PENDING_REVIEW`). `coerceReviewStatus` falls back to "ALL" so the page
  // always renders instead of 500-ing via Prisma's enum validator.
  const status = coerceReviewStatus(sp.status);

  const result = await getAdminAnalyses({
    search: search || undefined,
    status,
    page,
    pageSize: PAGE_SIZE,
  });

  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;
  const statusTone = (s: string): "neutral" | "info" | "success" | "warning" | "danger" => {
    if (s === "APPROVED") return "success";
    if (s === "REJECTED") return "danger";
    if (s === "FLAGGED") return "warning";
    return "neutral";
  };

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700">
          <Sparkles className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold text-ink-900">{t("التحليل القانوني", "Legal Analysis")}</h1>
          <p className="text-sm text-ink-500">{t(`${result.total} تحليل`, `${result.total} analyses`)}</p>
        </div>
      </div>

      <AdminFilterBar>
        <SearchInput param="search" placeholder={t("بحث بعنوان الوثيقة أو اسم المستخدم…", "Search by document title or user…")} className="flex-1 min-w-[240px]" />
        <FilterSelect param="status" label={t("الحالة", "Status")} options={[
          { label: t("الكل", "All"), value: "ALL" },
          ...REVIEW_STATUSES.map((s) => ({ label: s, value: s })),
        ]} />
      </AdminFilterBar>

      {result.analyses.length === 0 ? (
        <Card><CardBody className="py-16 text-center">
          <Sparkles className="mx-auto h-12 w-12 text-ink-300" />
          <p className="mt-4 text-sm font-medium text-ink-600">
            {search ? (isAr ? `لا تحليلات تطابق "${search}"` : `No analyses match "${search}"`) : (isAr ? "لا تحليلات بعد." : "No analyses yet.")}
          </p>
        </CardBody></Card>
      ) : (
        <Card>
          <CardBody className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-ink-200 bg-ink-50 text-xs font-semibold uppercase tracking-wide text-ink-500">
                    <th className="px-4 py-3 text-start">{t("الوثيقة", "Document")}</th>
                    <th className="px-4 py-3 text-start">{t("المستخدم", "User")}</th>
                    <th className="px-4 py-3 text-start">{t("النوع", "Type")}</th>
                    <th className="px-4 py-3 text-start">{t("الثقة", "Confidence")}</th>
                    <th className="px-4 py-3 text-start">{t("المحامي", "Lawyer Score")}</th>
                    <th className="px-4 py-3 text-start">{t("المراجعة", "Review")}</th>
                    <th className="px-4 py-3 text-start">{t("التاريخ", "Date")}</th>
                    <th className="px-4 py-3 text-end">{t("إجراء", "Action")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {result.analyses.map((a) => (
                    <tr key={a.id} className="hover:bg-ink-50/50">
                      <td className="px-4 py-3">
                        <Link href={`/admin/legal-analysis/${a.id}`} className="group truncate text-sm font-semibold text-ink-900 group-hover:text-brand-700">
                          {a.documentTitle}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-sm text-ink-700">{a.userName}</td>
                      <td className="px-4 py-3"><Badge tone="info">{a.documentType}</Badge></td>
                      <td className="px-4 py-3">
                        <span className={`text-xs font-bold ${a.confidenceScore > 0.8 ? "text-emerald-600" : a.confidenceScore < 0.5 ? "text-rose-600" : "text-amber-600"}`}>
                          {Math.round(a.confidenceScore * 100)}%
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={a.lawyerScore === "HIGH" ? "danger" : a.lawyerScore === "MEDIUM" ? "warning" : "success"}>{a.lawyerScore}</Badge>
                      </td>
                      <td className="px-4 py-3"><Badge tone={statusTone(a.reviewStatus)}>{a.reviewStatus}</Badge></td>
                      <td className="px-4 py-3 text-xs text-ink-500">{a.createdAt.toLocaleDateString(isAr ? "ar-AE" : "en-US")}</td>
                      <td className="px-4 py-3 text-end">
                        <Link href={`/admin/legal-analysis/${a.id}`}>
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
