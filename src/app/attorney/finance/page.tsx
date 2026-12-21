import { cookies } from "next/headers";
import { requireVerifiedLawyerPage } from "@/lib/session-server";
import { getAttorneyFinanceSummary } from "@/lib/attorney/finance";
import { formatAed } from "@/lib/admin/metrics";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Wallet, TrendingUp, Clock, XCircle, ArrowDownCircle, ArrowUpCircle } from "lucide-react";
import { AttorneyPaymentsTable } from "@/components/attorney/finance-payments-table";
import { AttorneyEarningsChart } from "@/components/attorney/finance-earnings-chart";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

export default async function AttorneyFinancePage() {
  const { lawyerId } = await requireVerifiedLawyerPage();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const summary = await getAttorneyFinanceSummary(lawyerId);

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      {/* Header */}
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-emerald-100 text-emerald-700">
          <Wallet className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold text-ink-900">{t("الأرباح والمدفوعات", "Finance & Earnings")}</h1>
          <p className="text-sm text-ink-500">
            {t("ملخص أرباحك من الاستشارات والمواعيد المدفوعة", "Your earnings from paid consultations and appointments")}
          </p>
        </div>
      </div>

      {/* Top metric cards */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Net earnings — the most important number */}
        <Card className="border-emerald-200 bg-emerald-50/40">
          <CardBody className="py-5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-700">
                <TrendingUp className="h-3.5 w-3.5" />
                {t("صافي الأرباح", "Net earnings")}
              </span>
              <Badge tone="success">{summary.paidCount} {t("دفع", "paid")}</Badge>
            </div>
            <div className="mt-2 text-3xl font-extrabold text-emerald-900">
              {formatAed(summary.netEarnedFils)} <span className="text-base font-semibold text-emerald-700">AED</span>
            </div>
            <div className="mt-1 text-xs text-emerald-700">
              {t("إجمالي", "Gross")}: {formatAed(summary.grossEarnedFils)} ·{" "}
              {t("مسترد", "refunded")}: {formatAed(summary.refundedFils)}
            </div>
          </CardBody>
        </Card>

        {/* Pending */}
        <Card className={summary.pendingCount > 0 ? "border-amber-200 bg-amber-50/40" : ""}>
          <CardBody className="py-5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-600">
                <Clock className="h-3.5 w-3.5" />
                {t("قيد المعالجة", "Pending")}
              </span>
              {summary.pendingCount > 0 && <Badge tone="warning">{summary.pendingCount}</Badge>}
            </div>
            <div className="mt-2 text-3xl font-extrabold text-ink-900">
              {formatAed(summary.pendingFils)} <span className="text-base font-semibold text-ink-500">AED</span>
            </div>
            <div className="mt-1 text-xs text-ink-500">
              {t("بانتظار تأكيد بوابة الدفع", "Awaiting gateway confirmation")}
            </div>
          </CardBody>
        </Card>

        {/* Refunded */}
        <Card>
          <CardBody className="py-5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-600">
                <ArrowDownCircle className="h-3.5 w-3.5" />
                {t("مبالغ مستردة", "Refunded")}
              </span>
              <Badge tone={summary.refundedCount > 0 ? "danger" : "neutral"}>{summary.refundedCount}</Badge>
            </div>
            <div className="mt-2 text-3xl font-extrabold text-rose-700">
              {formatAed(summary.refundedFils)} <span className="text-base font-semibold text-rose-500">AED</span>
            </div>
            <div className="mt-1 text-xs text-ink-500">
              {t("محسومة من صافي الأرباح", "Deducted from net earnings")}
            </div>
          </CardBody>
        </Card>

        {/* Failed */}
        <Card>
          <CardBody className="py-5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-600">
                <XCircle className="h-3.5 w-3.5" />
                {t("فشلت", "Failed")}
              </span>
              <Badge tone={summary.failedCount > 0 ? "danger" : "neutral"}>{summary.failedCount}</Badge>
            </div>
            <div className="mt-2 text-3xl font-extrabold text-ink-900">
              {formatAed(summary.failedFils)} <span className="text-base font-semibold text-ink-500">AED</span>
            </div>
            <div className="mt-1 text-xs text-ink-500">
              {t("دفعات لم تكتمل", "Payments that didn't complete")}
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Hourly rate + chart */}
      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        {/* Hourly rate card */}
        <Card>
          <CardHeader
            title={t("سعر الساعة", "Hourly rate")}
            description={t("ساعتك المعتمدة للاستشارات", "Your rate for paid consultations")}
            icon={<ArrowUpCircle className="h-5 w-5 text-brand-600" />}
          />
          <CardBody>
            <div className="text-3xl font-extrabold text-ink-900">
              {summary.hourlyRateAed} <span className="text-base font-semibold text-ink-500">AED/h</span>
            </div>
            <p className="mt-2 text-xs text-ink-500">
              {t(
                "يضعه المشرف. لتغييره، تواصل مع الإدارة.",
                "Set by admin. Contact support to change.",
              )}
            </p>
          </CardBody>
        </Card>

        {/* Earnings chart — last 6 months */}
        <Card className="lg:col-span-2">
          <CardHeader
            title={t("الأرباح آخر 6 أشهر", "Earnings — last 6 months")}
            description={t("شهراً بشهر، صافي بعد الاسترداد", "Monthly, net of refunds")}
            icon={<TrendingUp className="h-5 w-5 text-emerald-600" />}
          />
          <CardBody>
            <AttorneyEarningsChart data={summary.monthly} isAr={isAr} />
          </CardBody>
        </Card>
      </div>

      {/* Payments table — full history with status filter */}
      <Card>
        <CardHeader
          title={t("سجل المدفوعات", "Payment history")}
          description={t("كل دفعة مرتبطة باستشارة أو موعد لك", "Every payment linked to your consultations or appointments")}
          icon={<Wallet className="h-5 w-5" />}
        />
        <CardBody className="p-0">
          <AttorneyPaymentsTable isAr={isAr} initialStatus="PAID" />
        </CardBody>
      </Card>
    </div>
  );
}
