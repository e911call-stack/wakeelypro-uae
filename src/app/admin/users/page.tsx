import Link from "next/link";
import {cookies} from "next/headers";
import {requirePermission} from "@/lib/session-server";
import {getAdminUsers, type UserListFilters} from "@/lib/admin/users";
import {AdminFilterBar, FilterSelect, SearchInput} from "@/components/admin/filter-bar";
import {AdminPagination} from "@/components/admin/pagination";
import {AdminActionButton} from "@/components/admin/action-button";
import {Card, CardBody} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {Users, ArrowRight, ArrowLeft, ShieldCheck, ShieldAlert} from "lucide-react";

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

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { session } = await requirePermission("users:read");
  void session;
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const sp = await searchParams;
  const page = Math.max(parseInt((sp.page as string) ?? "1", 10) || 1, 1);
  const search = (sp.search as string) ?? "";
  const role = (sp.role as string) ?? "ALL";
  const status = (sp.status as string) ?? "ALL";

  const result = await getAdminUsers({
    search: search || undefined,
    role: role as UserListFilters["role"],
    status: status as UserListFilters["status"],
    page,
    pageSize: PAGE_SIZE,
  });

  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      {/* Header */}
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700">
          <Users className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold text-ink-900">
            {t("المستخدمون", "Users")}
          </h1>
          <p className="text-sm text-ink-500">
            {t(
              `${result.total} مستخدم مسجّل في المنصة`,
              `${result.total} users registered on the platform`,
            )}
          </p>
        </div>
      </div>

      {/* Filter bar */}
      <AdminFilterBar>
        <SearchInput param="search" placeholder={t("بحث بالاسم أو البريد أو الهاتف…", "Search by name, email, or phone…")} className="flex-1 min-w-[240px]" />
        <FilterSelect
          param="role"
          label={t("الدور", "Role")}
          options={[
            { label: t("الكل", "All"), value: "ALL" },
            { label: t("مواطن", "Citizen"), value: "CITIZEN" },
            { label: t("محامٍ", "Lawyer"), value: "LAWYER" },
            { label: t("مدير", "Admin"), value: "ADMIN" },
          ]}
        />
        <FilterSelect
          param="status"
          label={t("الحالة", "Status")}
          options={[
            { label: t("الكل", "All"), value: "ALL" },
            { label: t("موثّق", "Verified"), value: "verified" },
            { label: t("غير موثّق", "Unverified"), value: "unverified" },
            { label: t("موقوف", "Suspended"), value: "suspended" },
          ]}
        />
      </AdminFilterBar>

      {/* Table */}
      {result.users.length === 0 ? (
        <EmptyState isAr={isAr} search={search} />
      ) : (
        <Card>
          <CardBody className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-ink-200 bg-ink-50 text-start text-xs font-semibold uppercase tracking-wide text-ink-500">
                    <th className="px-4 py-3 text-start">{t("المستخدم", "User")}</th>
                    <th className="px-4 py-3 text-start">{t("الدور", "Role")}</th>
                    <th className="px-4 py-3 text-start">{t("الحالة", "Status")}</th>
                    <th className="px-4 py-3 text-start">{t("النشاط", "Activity")}</th>
                    <th className="px-4 py-3 text-start">{t("التسجيل", "Registered")}</th>
                    <th className="px-4 py-3 text-end">{t("إجراءات", "Actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {result.users.map((u) => (
                    <tr key={u.id} className="hover:bg-ink-50/50">
                      <td className="px-4 py-3">
                        <Link href={`/admin/users/${u.id}`} className="group flex items-center gap-2">
                          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink-100 text-xs font-bold text-ink-700">
                            {u.name.slice(0, 1).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold text-ink-900 group-hover:text-brand-700">
                              {u.name}
                            </div>
                            <div className="truncate text-xs text-ink-500">{u.email || u.phone}</div>
                          </div>
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <RoleBadge role={u.role} isAr={isAr} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge verified={u.isVerified} suspended={u.isSuspended} isAr={isAr} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1 text-xs text-ink-500">
                          <span className="rounded bg-ink-100 px-1.5 py-0.5">{u.analysisCount} {t("تحليل", "an.")}</span>
                          <span className="rounded bg-ink-100 px-1.5 py-0.5">{u.documentCount} {t("مستند", "doc")}</span>
                          <span className="rounded bg-ink-100 px-1.5 py-0.5">{u.matterCount} {t("قضية", "case")}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-500">
                        {u.createdAt.toLocaleDateString(isAr ? "ar-AE" : "en-US")}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {u.isSuspended ? (
                            <AdminActionButton
                              href={`/api/admin/users/${u.id}/reactivate`}
                              label={t("تفعيل", "Reactivate")}
                              variant="outline"
                              size="sm"
                              icon={<ShieldCheck className="h-4 w-4" />}
                            />
                          ) : (
                            <AdminActionButton
                              href={`/api/admin/users/${u.id}/suspend`}
                              label={t("إيقاف", "Suspend")}
                              variant="ghost"
                              size="sm"
                              icon={<ShieldAlert className="h-4 w-4" />}
                              requireReason
                              reasonLabel={t("سبب الإيقاف:", "Reason for suspension:")}
                            />
                          )}
                          <Link href={`/admin/users/${u.id}`}>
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

function RoleBadge({ role, isAr }: { role: string; isAr: boolean }) {
  const tone = role === "ADMIN" ? "danger" : role === "LAWYER" ? "info" : "neutral";
  const label = role === "ADMIN" ? (isAr ? "مدير" : "Admin") : role === "LAWYER" ? (isAr ? "محامٍ" : "Lawyer") : (isAr ? "مواطن" : "Citizen");
  return <Badge tone={tone as any}>{label}</Badge>;
}

function StatusBadge({ verified, suspended, isAr }: { verified: boolean; suspended: boolean; isAr: boolean }) {
  if (suspended) return <Badge tone="danger" icon={<ShieldAlert className="h-3 w-3" />}>{isAr ? "موقوف" : "Suspended"}</Badge>;
  if (verified) return <Badge tone="success" icon={<ShieldCheck className="h-3 w-3" />}>{isAr ? "موثّق" : "Verified"}</Badge>;
  return <Badge tone="warning">{isAr ? "غير موثّق" : "Unverified"}</Badge>;
}

function EmptyState({ isAr, search }: { isAr: boolean; search: string }) {
  return (
    <Card>
      <CardBody className="py-16 text-center">
        <Users className="mx-auto h-12 w-12 text-ink-300" />
        <p className="mt-4 text-sm font-medium text-ink-600">
          {search
            ? (isAr ? `لا مستخدمون يطابقون "${search}"` : `No users match "${search}"`)
            : (isAr ? "لا مستخدمون مسجّلون بعد." : "No users registered yet.")}
        </p>
      </CardBody>
    </Card>
  );
}
