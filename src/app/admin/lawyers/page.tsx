import Link from "next/link";
import { cookies } from "next/headers";
import { requirePermission } from "@/lib/session-server";
import { getAdminLawyers, type LawyerListFilters } from "@/lib/admin/lawyers";
import { AdminFilterBar, FilterSelect, SearchInput } from "@/components/admin/filter-bar";
import { AdminPagination } from "@/components/admin/pagination";
import { AdminActionButton } from "@/components/admin/action-button";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Scale, ArrowRight, ArrowLeft, ShieldCheck, ShieldAlert, Star, MapPin } from "lucide-react";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

export default async function AdminLawyersPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await requirePermission("lawyers:read");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const sp = await searchParams;
  const page = Math.max(parseInt((sp.page as string) ?? "1", 10) || 1, 1);
  const search = (sp.search as string) ?? "";
  const status = (sp.status as string) ?? "ALL";

  const result = await getAdminLawyers({
    search: search || undefined,
    status: status as LawyerListFilters["status"],
    page,
    pageSize: PAGE_SIZE,
  });

  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;
  const pendingCount = result.lawyers.filter((l) => !l.verified).length;

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      {/* Header */}
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700">
          <Scale className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold text-ink-900">
            {t("المحامون", "Lawyers")}
          </h1>
          <p className="text-sm text-ink-500">
            {t(
              `${result.total} محامٍ مسجّل`,
              `${result.total} lawyers registered`,
            )}
            {pendingCount > 0 && (
              <span className="ms-2 inline-flex items-center gap-1 text-amber-600">
                <ShieldAlert className="h-3.5 w-3.5" />
                {t(`${pendingCount} بانتظار التوثيق`, `${pendingCount} pending verification`)}
              </span>
            )}
          </p>
        </div>
      </div>

      {/* Filter bar */}
      <AdminFilterBar>
        <SearchInput param="search" placeholder={t("بحث بالاسم أو رقم النقابة…", "Search by name or bar number…")} className="flex-1 min-w-[240px]" />
        <FilterSelect
          param="status"
          label={t("الحالة", "Status")}
          options={[
            { label: t("الكل", "All"), value: "ALL" },
            { label: t("بانتظار التوثيق", "Pending"), value: "pending" },
            { label: t("موثّق", "Verified"), value: "verified" },
            { label: t("موقوف", "Suspended"), value: "suspended" },
          ]}
        />
      </AdminFilterBar>

      {/* Table */}
      {result.lawyers.length === 0 ? (
        <Card>
          <CardBody className="py-16 text-center">
            <Scale className="mx-auto h-12 w-12 text-ink-300" />
            <p className="mt-4 text-sm font-medium text-ink-600">
              {search
                ? (isAr ? `لا محامون يطابقون "${search}"` : `No lawyers match "${search}"`)
                : (isAr ? "لا محامون مسجّلون بعد." : "No lawyers registered yet.")}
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
                    <th className="px-4 py-3 text-start">{t("المحامي", "Lawyer")}</th>
                    <th className="px-4 py-3 text-start">{t("رقم النقابة", "Bar #")}</th>
                    <th className="px-4 py-3 text-start">{t("التخصصات", "Specialties")}</th>
                    <th className="px-4 py-3 text-start">{t("المدينة", "City")}</th>
                    <th className="px-4 py-3 text-start">{t("التقييم", "Rating")}</th>
                    <th className="px-4 py-3 text-start">{t("الحالة", "Status")}</th>
                    <th className="px-4 py-3 text-end">{t("إجراءات", "Actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {result.lawyers.map((l) => (
                    <tr key={l.id} className="hover:bg-ink-50/50">
                      <td className="px-4 py-3">
                        <Link href={`/admin/lawyers/${l.id}`} className="group flex items-center gap-2">
                          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">
                            {l.name.slice(0, 1)}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold text-ink-900 group-hover:text-brand-700">
                              {l.name}
                            </div>
                            {l.email && <div className="truncate text-xs text-ink-500">{l.email}</div>}
                          </div>
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-600">{l.barNumber}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {l.specialties.slice(0, 2).map((s) => (
                            <span key={s} className="rounded bg-ink-100 px-1.5 py-0.5 text-xs text-ink-600">{s}</span>
                          ))}
                          {l.specialties.length > 2 && (
                            <span className="text-xs text-ink-400">+{l.specialties.length - 2}</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-600">
                        {l.cities.length > 0 ? (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3" />
                            {l.cities[0]}
                            {l.cities.length > 1 && <span className="text-ink-400">+{l.cities.length - 1}</span>}
                          </span>
                        ) : (
                          <span className="text-ink-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {l.totalReviews > 0 ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600">
                            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                            {l.rating.toFixed(1)}
                            <span className="text-ink-400">({l.totalReviews})</span>
                          </span>
                        ) : (
                          <span className="text-xs text-ink-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {l.verified ? (
                          <Badge tone="success" icon={<ShieldCheck className="h-3 w-3" />}>{t("موثّق", "Verified")}</Badge>
                        ) : (
                          <Badge tone="warning" icon={<ShieldAlert className="h-3 w-3" />}>{t("بانتظار", "Pending")}</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {!l.verified && (
                            <AdminActionButton
                              href={`/api/admin/lawyers/${l.id}/verify`}
                              label={t("توثيق", "Verify")}
                              variant="default"
                              size="sm"
                              icon={<ShieldCheck className="h-4 w-4" />}
                            />
                          )}
                          <Link href={`/admin/lawyers/${l.id}`}>
                            <button className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50">
                              {t("عرض", "View")}
                              <ArrowIcon className="h-3 w-3" />
                            </button>
                          </Link>
                        </div>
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
