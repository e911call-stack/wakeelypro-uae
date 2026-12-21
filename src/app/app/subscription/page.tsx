import {cookies} from "next/headers";
import {requireSession} from "@/lib/session-server";
import {prisma} from "@/lib/db";
import {getUserAnalyzeEntitlement, PLANS} from "@/lib/plans";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {formatDate} from "@/lib/utils";
import {formatAed} from "@/lib/admin/metrics";
import Link from "next/link";
import {CreditCard, CheckCircle2, Sparkles, ArrowRight, ArrowLeft, Calendar, Clock, Repeat} from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

const planLabels: Record<string, { ar: string; en: string }> = {
  free: { ar: "مجاني", en: "Free" },
  single: { ar: "تقرير واحد", en: "Single report" },
  monthly: { ar: "اشتراك شهري", en: "Monthly subscription" },
  lawyer_basic: { ar: "محامٍ أساسي", en: "Lawyer Basic" },
  lawyer_pro: { ar: "محامٍ برو", en: "Lawyer Pro" },
};

/**
 * Subscription — /app/subscription
 *
 * Shows the user's current plan + billing history.
 *
 * Per spec §42-43:
 *   - Show current plan, price, status, renewal date, benefits, billing history
 *   - Possible actions: upgrade, downgrade, cancel, renew
 *   - Only implement actions supported by the existing payment architecture
 *
 * NOTE: There is no `Subscription` model in the DB. User subscription state is
 * inferred from Payment rows where kind IN ('single_report', 'monthly_sub')
 * per src/lib/plans.ts. This page aggregates that data into a readable view.
 * Auto-renew, cancel, and plan management are NOT available yet — the buttons
 * link to /pricing for manual upgrade.
 */
export default async function UserSubscriptionPage() {
  const session = await requireSession();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  // Resolve current entitlement (plan + usage).
  const entitlement = await getUserAnalyzeEntitlement(session.id);
  const plan = PLANS[entitlement.planId] ?? PLANS.free;
  const planLabel = planLabels[entitlement.planId] ?? planLabels.free;

  // Fetch subscription-related payments (single_report + monthly_sub).
  let billingHistory: Array<{
    id: string;
    amount: number;
    currency: string;
    status: string;
    kind: string;
    paymentRef: string | null;
    createdAt: Date;
  }> = [];
  try {
    billingHistory = await prisma.payment.findMany({
      where: {
        userId: session.id,
        kind: { in: ["single_report", "monthly_sub"] },
      },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        amount: true,
        currency: true,
        status: true,
        kind: true,
        paymentRef: true,
        createdAt: true,
      },
    });
  } catch {
    // empty
  }

  const isFree = entitlement.planId === "free";
  const isMonthly = entitlement.planId === "monthly";
  const isSingle = entitlement.planId === "single";

  // For monthly subscriptions, "renewal date" is 30 days from the last payment.
  const lastPayment = billingHistory.find((p) => p.status === "PAID" && p.kind === "monthly_sub");
  const renewalDate = lastPayment
    ? new Date(lastPayment.createdAt.getTime() + 30 * 24 * 60 * 60 * 1000)
    : null;

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mx-auto max-w-3xl">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-ink-900 sm:text-3xl">
            {t("اشتراكي", "My Subscription")}
          </h1>
          <p className="mt-1 text-sm text-ink-600">
            {t("خطة الاشتراك الحالية واستخدامك.", "Your current plan and usage.")}
          </p>
        </div>

        {/* Current plan card */}
        <Card className="mb-6 border-brand-200 bg-brand-50/30">
          <CardHeader
            title={t("الخطة الحالية", "Current Plan")}
            icon={<Sparkles className="h-5 w-5 text-brand-600" />}
          />
          <CardBody className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-xl font-extrabold text-ink-900">
                    {isAr ? planLabel.ar : planLabel.en}
                  </h3>
                  <Badge tone={isFree ? "neutral" : "success"}>
                    {isFree ? t("مجاني", "Free") : t("نشط", "Active")}
                  </Badge>
                </div>
                <p className="mt-1 text-sm text-ink-600">
                  {plan.priceAed === 0
                    ? t("بدون رسوم", "No charge")
                    : `${plan.priceAed} ${t("درهم / شهر", "AED / month")}`}
                </p>
              </div>
              <Link href="/pricing">
                <Button variant={isFree ? "default" : "outline"} icon={<ArrowIcon className="h-4 w-4" />}>
                  {isFree ? t("ترقية", "Upgrade") : t("تغيير الخطة", "Change plan")}
                </Button>
              </Link>
            </div>

            {/* Usage */}
            <div className="rounded-lg border border-ink-200 bg-white p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-ink-600">
                  {t("تحليلات هذا الشهر", "Analyses this month")}
                </span>
                <span className="font-bold text-ink-900">
                  {entitlement.used}
                  {entitlement.limit !== null && ` / ${entitlement.limit}`}
                  {entitlement.limit === null && ` ${t("(غير محدود)", "(unlimited)")}`}
                </span>
              </div>
              {entitlement.limit !== null && entitlement.limit > 0 && (
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-ink-100">
                  <div
                    className="h-full bg-brand-500 transition-all"
                    style={{ width: `${Math.min(100, (entitlement.used / entitlement.limit) * 100)}%` }}
                  />
                </div>
              )}
              {entitlement.limit !== null && entitlement.used >= entitlement.limit && (
                <p className="mt-2 text-xs text-rose-600">
                  {t("وصلت إلى حد الخطة. ترقَّ للمتابعة.", "You've reached your plan limit. Upgrade to continue.")}
                </p>
              )}
            </div>

            {/* Renewal date for monthly subscriptions */}
            {isMonthly && renewalDate && (
              <div className="flex items-center gap-2 text-sm text-ink-600">
                <Calendar className="h-4 w-4 text-brand-600" />
                {t("ينتهي الاشتراك في", "Plan ends on")} {formatDate(renewalDate)}{" "}
                {t("— لا يتجدد تلقائياً، جدّده يدوياً للمتابعة.", "— it does not renew automatically; renew manually to keep access.")}
              </div>
            )}

            {/* Single report note */}
            {isSingle && (
              <div className="flex items-center gap-2 text-sm text-ink-600">
                <Clock className="h-4 w-4 text-amber-600" />
                {t("تقرير واحد للاستخدام مرة واحدة.", "One-time report — single use.")}
              </div>
            )}

            {/* Benefits list */}
            <div className="space-y-1.5 border-t border-ink-100 pt-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">
                {t("مزايا الخطة", "Plan benefits")}
              </p>
              <ul className="space-y-1 text-xs text-ink-600">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  {entitlement.limit === null
                    ? t("تحليلات غير محدودة", "Unlimited analyses")
                    : `${entitlement.limit} ${t("تحليل شهرياً", "analyses per month")}`}
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  {t("تحليل قانوني بالذكاء الاصطناعي", "AI-powered legal analysis")}
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  {t("الوصول إلى دليل المحامين المرخصين", "Access to the directory of licensed lawyers")}
                </li>
              </ul>
            </div>
          </CardBody>
        </Card>

        {/* Billing history */}
        <Card>
          <CardHeader
            title={t("سجل الفواتير", "Billing History")}
            description={t(`${billingHistory.length} عملية`, `${billingHistory.length} transactions`)}
            icon={<CreditCard className="h-5 w-5" />}
          />
          <CardBody className="p-0">
            {billingHistory.length === 0 ? (
              <div className="py-8 text-center text-sm text-ink-500">
                {t("لا توجد فواتير بعد.", "No billing history yet.")}
              </div>
            ) : (
              <ul className="divide-y divide-ink-100">
                {billingHistory.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-ink-900">
                          {formatAed(p.amount)} {p.currency}
                        </span>
                        <Badge tone={p.status === "PAID" ? "success" : p.status === "PENDING" ? "warning" : p.status === "REFUNDED" ? "neutral" : "danger"}>
                          {p.status}
                        </Badge>
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-ink-500">
                        {p.kind === "monthly_sub" ? (
                          <Repeat className="h-3 w-3" />
                        ) : (
                          <CreditCard className="h-3 w-3" />
                        )}
                        {formatDate(p.createdAt)}
                        {p.paymentRef && <span dir="ltr">· {p.paymentRef}</span>}
                      </div>
                    </div>
                    <Link href="/app/payments">
                      <Button size="sm" variant="outline">
                        {t("عرض", "View")}
                      </Button>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        <div className="mt-6 flex items-center justify-between">
          <Link href="/app/payments">
            <Button variant="outline" size="sm">
              {t("كل المدفوعات", "All payments")}
            </Button>
          </Link>
          <Link href="/pricing">
            <Button variant="outline" size="sm">
              {t("مقارنة الخطط", "Compare plans")}
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
