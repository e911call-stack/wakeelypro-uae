import Link from "next/link";
import {cookies} from "next/headers";
import { requireVerifiedLawyerPage } from "@/lib/session-server";
import {getAttorneyMetrics, buildAttorneyAlerts} from "@/lib/attorney/queries";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {Inbox, Calendar, Users, Star, ShieldCheck, ShieldAlert, ArrowRight, ArrowLeft, CheckCircle2, AlertTriangle, TrendingUp} from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AttorneyDashboard() {
  const { lawyerId } = await requireVerifiedLawyerPage();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const metrics = await getAttorneyMetrics(lawyerId);
  const alerts = buildAttorneyAlerts(metrics);
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-2">
          {metrics.verified ? (
            <Badge tone="success" icon={<ShieldCheck className="h-3.5 w-3.5" />}>{t("محامٍ موثّق", "Verified Attorney")}</Badge>
          ) : (
            <Badge tone="warning" icon={<ShieldAlert className="h-3.5 w-3.5" />}>{t("بانتظار التوثيق", "Pending Verification")}</Badge>
          )}
          {metrics.isAvailable && <Badge tone="info">{t("متاح", "Available")}</Badge>}
        </div>
        <h1 className="mt-3 text-2xl font-extrabold text-ink-900 sm:text-3xl">
          {t("مرحباً،", "Welcome,")} {metrics.lawyerName}
        </h1>
        <p className="mt-1 text-sm text-ink-600">{t("ماذا يحدث في ممارستك القانونية اليوم؟", "What's happening in your legal practice today?")}</p>
      </div>

      {/* Needs Your Attention */}
      {alerts.length > 0 ? (
        <Card className="mb-8 border-amber-200 bg-amber-50/40">
          <CardHeader title={t("يتطلب انتباهك", "Needs Your Attention")} icon={<AlertTriangle className="h-5 w-5 text-amber-600" />} />
          <CardBody>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {alerts.map((alert) => (
                <Link key={alert.id} href={alert.href} className={`group flex items-center justify-between gap-3 rounded-lg border p-3 transition-colors ${
                  alert.severity === "danger" ? "border-rose-300 bg-rose-50 hover:bg-rose-100" :
                  alert.severity === "warning" ? "border-amber-300 bg-amber-50 hover:bg-amber-100" :
                  "border-blue-300 bg-blue-50 hover:bg-blue-100"
                }`}>
                  <div className="flex items-center gap-2.5">
                    <span className={`text-2xl font-extrabold ${
                      alert.severity === "danger" ? "text-rose-700" : alert.severity === "warning" ? "text-amber-700" : "text-blue-700"
                    }`}>{alert.count}</span>
                    <span className="text-xs leading-5 text-ink-700">{isAr ? alert.labelAr : alert.labelEn}</span>
                  </div>
                  <ArrowIcon className="h-4 w-4 shrink-0 text-ink-400 group-hover:text-ink-700" />
                </Link>
              ))}
            </div>
          </CardBody>
        </Card>
      ) : (
        <Card className="mb-8 border-emerald-200 bg-emerald-50/40">
          <CardBody className="flex items-center gap-3 py-6">
            <CheckCircle2 className="h-6 w-6 text-emerald-600" />
            <div>
              <p className="text-sm font-semibold text-emerald-900">{t("كل شيء تحت السيطرة", "All clear")}</p>
              <p className="text-xs text-emerald-700">{t("لا تنبيهات تتطلب إجراءً الآن.", "No alerts need action right now.")}</p>
            </div>
          </CardBody>
        </Card>
      )}

      {/* Top metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card><CardBody>
          <div className="flex items-center gap-2 text-ink-500"><Inbox className="h-4 w-4" /><span className="text-xs font-semibold uppercase tracking-wide">{t("الطلبات", "Inquiries")}</span></div>
          <div className="mt-2 text-3xl font-extrabold text-ink-900">{metrics.totalInquiries.toLocaleString(isAr ? "ar" : "en")}</div>
          <div className="mt-3 space-y-1">
            <div className="flex items-center justify-between text-xs"><span className="text-ink-500">{t("بانتظار الرد", "Pending")}</span><span className="font-bold text-amber-600">{metrics.pendingInquiries}</span></div>
            <div className="flex items-center justify-between text-xs"><span className="text-ink-500">{t("مقبولة", "Accepted")}</span><span className="font-bold text-emerald-600">{metrics.acceptedInquiries}</span></div>
          </div>
        </CardBody></Card>

        <Card><CardBody>
          <div className="flex items-center gap-2 text-ink-500"><Calendar className="h-4 w-4" /><span className="text-xs font-semibold uppercase tracking-wide">{t("المواعيد", "Appointments")}</span></div>
          <div className="mt-2 text-3xl font-extrabold text-ink-900">{metrics.upcomingAppointments.toLocaleString(isAr ? "ar" : "en")}</div>
          <div className="mt-3 space-y-1">
            <div className="flex items-center justify-between text-xs"><span className="text-ink-500">{t("اليوم", "Today")}</span><span className="font-bold text-blue-600">{metrics.todayAppointments}</span></div>
          </div>
        </CardBody></Card>

        <Card><CardBody>
          <div className="flex items-center gap-2 text-ink-500"><Users className="h-4 w-4" /><span className="text-xs font-semibold uppercase tracking-wide">{t("العملاء", "Clients")}</span></div>
          <div className="mt-2 text-3xl font-extrabold text-ink-900">{metrics.activeClients.toLocaleString(isAr ? "ar" : "en")}</div>
          <div className="mt-3 space-y-1">
            <div className="flex items-center justify-between text-xs"><span className="text-ink-500">{t("استشارات نشطة", "Active consults")}</span><span className="font-bold text-blue-600">{metrics.activeConsultations}</span></div>
          </div>
        </CardBody></Card>

        <Card><CardBody>
          <div className="flex items-center gap-2 text-ink-500"><Star className="h-4 w-4" /><span className="text-xs font-semibold uppercase tracking-wide">{t("التقييم", "Rating")}</span></div>
          <div className="mt-2 text-3xl font-extrabold text-ink-900">{metrics.totalReviews > 0 ? metrics.averageRating.toFixed(1) : "—"}</div>
          <div className="mt-3 space-y-1">
            <div className="flex items-center justify-between text-xs"><span className="text-ink-500">{t("مراجعات", "Reviews")}</span><span className="font-bold text-amber-600">{metrics.totalReviews}</span></div>
          </div>
        </CardBody></Card>
      </div>

      {/* Practice info */}
      <Card className="mt-6">
        <CardHeader title={t("معلومات الممارسة", "Practice Info")} icon={<TrendingUp className="h-5 w-5" />} />
        <CardBody>
          <div className="grid gap-4 text-sm sm:grid-cols-3">
            <div>
              <div className="text-xs font-medium uppercase tracking-wide text-ink-400">{t("التخصصات", "Specialties")}</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {metrics.lawyerSpecialties.length > 0 ? metrics.lawyerSpecialties.map((s: string) => (
                  <span key={s} className="rounded bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">{s}</span>
                )) : <span className="text-ink-400">—</span>}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium uppercase tracking-wide text-ink-400">{t("المدن", "Cities")}</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {metrics.lawyerCities.length > 0 ? metrics.lawyerCities.map((c: string) => (
                  <span key={c} className="rounded bg-ink-100 px-2 py-0.5 text-xs text-ink-700">{c}</span>
                )) : <span className="text-ink-400">—</span>}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium uppercase tracking-wide text-ink-400">{t("الرسائل غير المقروءة", "Unread Messages")}</div>
              <div className="mt-1 text-lg font-bold text-ink-900">{metrics.unreadMessages}</div>
            </div>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
