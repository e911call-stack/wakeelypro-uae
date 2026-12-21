import Link from "next/link";
import { cookies } from "next/headers";
import { requirePermission } from "@/lib/session-server";
import { getAdminPayments } from "@/lib/admin/payments";
import { AdminFilterBar, FilterSelect, SearchInput } from "@/components/admin/filter-bar";
import { AdminPagination } from "@/components/admin/pagination";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CreditCard, ArrowRight, ArrowLeft } from "lucide-react";
import { formatAed } from "@/lib/admin/metrics";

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

const STATUS_TONE: Record<string, "success" | "warning" | "danger" | "neutral"> = {
  PAID: "success",
  PENDING: "warning",
  REFUND_PENDING: "warning",
  REFUNDED: "neutral",
  FAILED: "danger",
};

export default async function AdminPaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await requirePermission("payments:read");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const sp = await searchParams;
  const page = Math.max(parseInt((sp.page as string) ?? "1", 10) || 1, 1);
  const search = (sp.search as string) ?? "";
  const status = (sp.status as string) ?? "ALL";

  // Validate status — fall back to ALL for unknown values (defense-in-depth).
  const validStatuses = ["ALL", "PAID", "PENDING", "REFUND_PENDING", "REFUNDED", "FAILED"];
  const statusFilter = validStatuses.includes(status)
    ? (status === "ALL" ? undefined : (status as "PAID" | "PENDING" | "REFUND_PENDING" | "REFUNDED" | "FAILED"))
    : undefined;

  const result = await getAdminPayments({
    search: search || undefined,
    status: statusFilter,
    page,
    pageSize: PAGE_SIZE,
  });

  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-emerald-100 text-emerald-700">
          <CreditCard className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold text-ink-900">{t("المدفوعات", "Payments")}</h1>
          <p className="text-sm text-ink-500">
            {t(`${result.total} دفعة`, `${result.total} payments`)}
          </p>
        </div>
      </div>

      <AdminFilterBar>
        <SearchInput
          param="search"
          placeholder={t("بحث بالمرجع أو اسم المستخدم أو البريد…", "Search by ref, name, or email…")}
          className="flex-1 min-w-[240px]"
        />
        <FilterSelect
          param="status"
          label={t("الحالة", "Status")}
          options={[
            { label: t("الكل", "All"), value: "ALL" },
            { label: t("مدفوع", "Paid"), value: "PAID" },
            { label: t("قيد المعالجة", "Pending"), value: "PENDING" },
            { label: t("استرداد قيد المعالجة", "Refund pending"), value: "REFUND_PENDING" },
            { label: t("مسترد", "Refunded"), value: "REFUNDED" },
            { label: t("فشل", "Failed"), value: "FAILED" },
          ]}
        />
      </AdminFilterBar>

      {result.payments.length === 0 ? (
        <Card>
          <CardBody className="py-16 text-center">
            <CreditCard className="mx-auto h-12 w-12 text-ink-300" />
            <p className="mt-4 text-sm font-medium text-ink-600">
              {search
                ? (isAr ? `لا مدفوعات تطابق "${search}"` : `No payments match "${search}"`)
                : (isAr ? "لا مدفوعات بعد." : "No payments yet.")}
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
                    <th className="px-4 py-3 text-start">{t("التاريخ", "Date")}</th>
                    <th className="px-4 py-3 text-start">{t("المستخدم", "User")}</th>
                    <th className="px-4 py-3 text-start">{t("النوع", "Kind")}</th>
                    <th className="px-4 py-3 text-start">{t("المرجع", "Payment ref")}</th>
                    <th className="px-4 py-3 text-end">{t("المبلغ", "Amount")}</th>
                    <th className="px-4 py-3 text-center">{t("الحالة", "Status")}</th>
                    <th className="px-4 py-3 text-end">{t("إجراء", "Action")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {result.payments.map((p) => (
                    <tr key={p.id} className="hover:bg-ink-50/50">
                      <td className="px-4 py-3 text-xs text-ink-600">
                        {p.createdAt.toLocaleDateString(isAr ? "ar-AE" : "en-US")}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-sm font-semibold text-ink-900">{p.userName ?? "—"}</div>
                        <div className="text-xs text-ink-500">{p.userEmail ?? "—"}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-600">
                        <span className="rounded bg-ink-100 px-1.5 py-0.5 font-medium uppercase tracking-wide text-ink-700">
                          {p.kind}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-500" dir="ltr">{p.paymentRef ?? "—"}</td>
                      <td className="px-4 py-3 text-end font-bold text-ink-900">
                        {formatAed(p.amount)} <span className="text-xs font-medium text-ink-500">{p.currency}</span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <Badge tone={STATUS_TONE[p.status] ?? "neutral"}>{p.status}</Badge>
                      </td>
                      <td className="px-4 py-3 text-end">
                        <Link
                          href={`/admin/payments/${p.id}`}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50"
                        >
                          {t("تفاصيل", "Details")}
                          <ArrowIcon className="h-3 w-3" />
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

      <AdminPagination
        page={result.page}
        totalPages={result.totalPages}
      />
    </div>
  );
}
