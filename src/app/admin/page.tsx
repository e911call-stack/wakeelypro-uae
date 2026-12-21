import Link from "next/link";
import {cookies} from "next/headers";
import {requireAdmin} from "@/lib/session-server";
import {getAdminMetrics, buildAttentionAlerts, formatAed, type AdminAlert} from "@/lib/admin/metrics";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {Users, Scale, Briefcase, Sparkles, FileText, CreditCard, TrendingUp, Bell, BookOpen, Activity, ShieldCheck, ShieldAlert, ArrowRight, ArrowLeft, AlertTriangle, CheckCircle2, Clock} from "lucide-react";

export const dynamic = "force-dynamic";
export const revalidate = 0;

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

export default async function AdminCommandCenter({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { session } = await requireAdmin();
  const sp = await searchParams;
  const errorCode = typeof sp.error === "string" ? sp.error : null;
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  // Fetch ALL metrics in parallel — no N+1, real DB counts.
  const metrics = await getAdminMetrics();
  const alerts = buildAttentionAlerts(metrics);

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      {/* Forbidden banner — shown when requirePermission() redirected here. */}
      {errorCode === "forbidden" && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-rose-300 bg-rose-50 p-4">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
          <div>
            <p className="text-sm font-bold text-rose-900">
              {t("تم رفض الوصول", "Access denied")}
            </p>
            <p className="mt-0.5 text-xs text-rose-700">
              {t(
                "لا تملك الصلاحية اللازمة للوصول إلى هذه الصفحة. تواصل مع مدير النظام لطلب الصلاحية.",
                "You don't have permission to access that page. Contact your administrator to request access.",
              )}
            </p>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Badge tone="info" icon={<ShieldCheck className="h-3.5 w-3.5" />}>
              {t("مركز القيادة", "Command Center")}
            </Badge>
            <Badge tone="success">
              {t("بيانات حقيقية", "Live data")}
            </Badge>
          </div>
          <h1 className="mt-3 text-2xl font-extrabold text-ink-900 sm:text-3xl">
            {t("ماذا يحدث في ويكيلي برو الآن؟", "What's happening across WakeelyPro right now?")}
          </h1>
          <p className="mt-1 text-sm text-ink-600">
            {t("مرحباً،", "Welcome,")} {session.name} — {t("نظرة شاملة على المنصة.", "a complete view of the platform.")}
          </p>
        </div>
        <Link href="/admin/system">
          <Button variant="outline" size="sm" icon={<Activity className="h-3.5 w-3.5" />}>
            {t("صحة النظام", "System Health")}
          </Button>
        </Link>
      </div>

      {/* Requires Your Attention — the most important section */}
      {alerts.length > 0 ? (
        <Card className="mb-8 border-amber-200 bg-amber-50/40">
          <CardHeader
            title={t("يتطلب انتباهك", "Requires Your Attention")}
            description={t(
              `${alerts.length} ${alerts.length === 1 ? "تنبيه" : "تنبيهات"} تحتاج إجراءً`,
              `${alerts.length} ${alerts.length === 1 ? "alert" : "alerts"} need action`,
            )}
            icon={<AlertTriangle className="h-5 w-5 text-amber-600" />}
          />
          <CardBody>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {alerts.map((alert) => (
                <AlertCard key={alert.id} alert={alert} isAr={isAr} />
              ))}
            </div>
          </CardBody>
        </Card>
      ) : (
        <Card className="mb-8 border-emerald-200 bg-emerald-50/40">
          <CardBody className="flex items-center gap-3 py-6">
            <CheckCircle2 className="h-6 w-6 text-emerald-600" />
            <div>
              <p className="text-sm font-semibold text-emerald-900">
                {t("كل شيء تحت السيطرة", "All clear")}
              </p>
              <p className="text-xs text-emerald-700">
                {t(
                  "لا توجد تنبيهات تتطلب إجراءً الآن.",
                  "No alerts need action right now.",
                )}
              </p>
            </div>
          </CardBody>
        </Card>
      )}

      {/* Top metrics row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          icon={Users}
          label={t("المستخدمون", "Users")}
          value={metrics.users.total}
          sub={[
            { label: t("مواطن", "Citizens"), value: metrics.users.citizens },
            { label: t("محامٍ", "Lawyers"), value: metrics.users.lawyers },
            { label: t("جديد (7 أيام)", "New (7d)"), value: metrics.users.newThisWeek },
          ]}
          isAr={isAr}
        />
        <MetricCard
          icon={Scale}
          label={t("المحامون", "Lawyers")}
          value={metrics.lawyers.total}
          sub={[
            { label: t("موثّق", "Verified"), value: metrics.lawyers.verified },
            { label: t("بانتظار التوثيق", "Pending"), value: metrics.lawyers.pendingVerification },
            { label: t("متاح", "Available"), value: metrics.lawyers.available },
          ]}
          isAr={isAr}
          accent={metrics.lawyers.pendingVerification > 0 ? "warning" : undefined}
        />
        <MetricCard
          icon={Briefcase}
          label={t("القضايا", "Cases")}
          value={metrics.cases.total}
          sub={[
            { label: t("نشط", "Active"), value: metrics.cases.active },
            { label: t("جديد/استيعاب", "New/Intake"), value: metrics.cases.newOrIntake },
            { label: t("متوقف (30 يوم)", "Stale (30d)"), value: metrics.cases.stale30d },
          ]}
          isAr={isAr}
          accent={metrics.cases.stale30d > 0 ? "warning" : undefined}
        />
        <MetricCard
          icon={Sparkles}
          label={t("التحليل القانوني", "Legal Analysis")}
          value={metrics.analysis.total}
          sub={[
            { label: t("بانتظار المراجعة", "Pending review"), value: metrics.analysis.pendingReview },
            { label: t("موافَق", "Approved"), value: metrics.analysis.approved },
            { label: t("مرفوض", "Rejected"), value: metrics.analysis.rejected },
          ]}
          isAr={isAr}
          accent={metrics.analysis.pendingReview > 0 ? "warning" : undefined}
        />
      </div>

      {/* Second row */}
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          icon={FileText}
          label={t("المستندات", "Documents")}
          value={metrics.documents.total}
          sub={[
            { label: t("قيد المعالجة", "Processing"), value: metrics.documents.pending },
            { label: t("معالَج", "Processed"), value: metrics.documents.processed },
            { label: t("فشل", "Failed"), value: metrics.documents.failed },
          ]}
          isAr={isAr}
          accent={metrics.documents.failed > 0 ? "danger" : undefined}
        />
        <MetricCard
          icon={CreditCard}
          label={t("المدفوعات", "Payments")}
          value={metrics.payments.total}
          sub={[
            { label: t("ناجح", "Paid"), value: metrics.payments.paid },
            { label: t("معلّق", "Pending"), value: metrics.payments.pending },
            { label: t("فشل", "Failed"), value: metrics.payments.failed },
          ]}
          isAr={isAr}
          accent={metrics.payments.failed > 0 ? "danger" : undefined}
        />
        <MetricCard
          icon={TrendingUp}
          label={t("الإيرادات (درهم)", "Revenue (AED)")}
          value={formatAed(metrics.payments.paidRevenueFils)}
          sub={[
            { label: t("مسترد", "Refunded"), value: metrics.payments.refunded },
            { label: t("استشارات", "Consultations"), value: metrics.consultations.total },
            { label: t("مواعيد", "Appointments"), value: metrics.appointments.total },
          ]}
          isAr={isAr}
        />
        <MetricCard
          icon={Bell}
          label={t("الإشعارات", "Notifications")}
          value={metrics.legalQuestions.total}
          sub={[
            { label: t("بدون إجابة", "Unanswered"), value: metrics.legalQuestions.openForAnswers },
            { label: t("تمت الإجابة", "Answered"), value: metrics.legalQuestions.answered },
            { label: t("محلول", "Resolved"), value: metrics.legalQuestions.resolved },
          ]}
          isAr={isAr}
          accent={metrics.legalQuestions.openForAnswers > 0 ? "warning" : undefined}
        />
      </div>

      {/* Third row — funnel + legal corpus + AI */}
      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        {/* Legal journey funnel */}
        <Card className="lg:col-span-2">
          <CardHeader
            title={t("رحلة المستخدم القانونية", "Legal User Journey")}
            description={t(
              "تتبع المستخدمين عبر مراحل حل مشكلتهم القانونية.",
              "Track users through the stages of solving their legal problem.",
            )}
            icon={<TrendingUp className="h-5 w-5" />}
          />
          <CardBody>
            <FunnelBar
              label={t("بدأ موقفاً قانونياً", "Started a legal situation")}
              count={metrics.cases.total}
              total={metrics.users.total || 1}
              isAr={isAr}
            />
            <FunnelBar
              label={t("أكمل الاستيعاب", "Completed intake")}
              count={metrics.cases.newOrIntake}
              total={metrics.cases.total || 1}
              isAr={isAr}
            />
            <FunnelBar
              label={t("رفع مستندات", "Uploaded documents")}
              count={metrics.documents.total}
              total={metrics.cases.total || 1}
              isAr={isAr}
            />
            <FunnelBar
              label={t("حصل على تحليل", "Received analysis")}
              count={metrics.analysis.total}
              total={metrics.documents.total || 1}
              isAr={isAr}
            />
            <FunnelBar
              label={t("طلب محامياً", "Requested a lawyer")}
              count={metrics.leads.total}
              total={metrics.analysis.total || 1}
              isAr={isAr}
            />
            <FunnelBar
              label={t("حجز استشارة", "Booked a consultation")}
              count={metrics.consultations.total}
              total={metrics.leads.total || 1}
              isAr={isAr}
            />
            <FunnelBar
              label={t("أكمل المواعيد", "Completed appointments")}
              count={metrics.appointments.completed}
              total={metrics.appointments.total || 1}
              isAr={isAr}
              last
            />
          </CardBody>
        </Card>

        {/* Right column — legal corpus + AI logs */}
        <div className="space-y-4">
          <Card>
            <CardHeader
              title={t("قاعدة المعرفة القانونية", "Legal Knowledge")}
              icon={<BookOpen className="h-5 w-5" />}
            />
            <CardBody className="space-y-3">
              <StatRow label={t("إجمالي المقالات", "Total articles")} value={metrics.legalCorpus.total} isAr={isAr} />
              <StatRow label={t("سارية المفعول", "In force")} value={metrics.legalCorpus.inForce} isAr={isAr} good />
              <StatRow label={t("معدّلة", "Amended")} value={metrics.legalCorpus.amended} isAr={isAr} />
              <StatRow label={t("ملغاة", "Repealed")} value={metrics.legalCorpus.repealed} isAr={isAr} />
              <StatRow
                label={t("مع تضمين (RAG)", "With embeddings")}
                value={`${metrics.legalCorpus.withEmbeddings}/${metrics.legalCorpus.total}`}
                isAr={isAr}
                good={metrics.legalCorpus.withEmbeddings === metrics.legalCorpus.total}
              />
              <Link href="/admin/law" className="block pt-2">
                <Button variant="outline" size="sm" className="w-full">
                  {t("إدارة المعرفة القانونية", "Manage Legal Knowledge")}
                </Button>
              </Link>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title={t("سجلات الذكاء الاصطناعي", "AI Logs")}
              icon={<Sparkles className="h-5 w-5" />}
            />
            <CardBody className="space-y-3">
              <StatRow label={t("إجمالي", "Total")} value={metrics.aiLogs.total} isAr={isAr} />
              <StatRow label={t("آخر 7 أيام", "Last 7 days")} value={metrics.aiLogs.recent} isAr={isAr} />
              <Link href="/admin/ai" className="block pt-2">
                <Button variant="outline" size="sm" className="w-full">
                  {t("حوكمة الذكاء الاصطناعي", "AI Governance")}
                </Button>
              </Link>
            </CardBody>
          </Card>
        </div>
      </div>

      {/* Leads + Moderation + Appointments summary */}
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader
            title={t("الطلبات", "Leads")}
            icon={<TrendingUp className="h-5 w-5" />}
          />
          <CardBody className="space-y-2">
            <StatRow label={t("إجمالي", "Total")} value={metrics.leads.total} isAr={isAr} />
            <StatRow label={t("معلّق", "Pending")} value={metrics.leads.pending} isAr={isAr} accent={metrics.leads.pending > 0 ? "warning" : undefined} />
            <StatRow label={t("مقبول", "Accepted")} value={metrics.leads.accepted} isAr={isAr} good />
            <StatRow label={t("محوّل", "Converted")} value={metrics.leads.converted} isAr={isAr} good />
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title={t("المواعيد", "Appointments")}
            icon={<Clock className="h-5 w-5" />}
          />
          <CardBody className="space-y-2">
            <StatRow label={t("إجمالي", "Total")} value={metrics.appointments.total} isAr={isAr} />
            <StatRow label={t("مؤكد", "Confirmed")} value={metrics.appointments.confirmed} isAr={isAr} good />
            <StatRow label={t("مكتمل", "Completed")} value={metrics.appointments.completed} isAr={isAr} good />
            <StatRow label={t("ملغى / لم يحضر", "Cancelled / No-show")} value={metrics.appointments.cancelled + metrics.appointments.noShow} isAr={isAr} accent={(metrics.appointments.cancelled + metrics.appointments.noShow) > 0 ? "warning" : undefined} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title={t("الإشراف", "Moderation")}
            icon={<ShieldCheck className="h-5 w-5" />}
          />
          <CardBody className="space-y-2">
            <StatRow label={t("بلاغات معلّقة", "Pending reports")} value={metrics.moderation.pendingReports} isAr={isAr} accent={metrics.moderation.pendingReports > 0 ? "warning" : undefined} />
            <Link href="/admin/moderation" className="block pt-2">
              <Button variant="outline" size="sm" className="w-full">
                {t("مركز الإشراف", "Moderation Center")}
              </Button>
            </Link>
          </CardBody>
        </Card>
      </div>

      {/* Footer note */}
      <div className="mt-8 flex items-center justify-center gap-2 text-xs text-ink-400">
        <Activity className="h-3.5 w-3.5" />
        {t(
          "جميع الأرقام بيانات حقيقية من قاعدة البيانات. لا بيانات وهمية.",
          "All numbers are real data from the database. No mock data.",
        )}
      </div>
    </div>
  );
}

// ─── Sub-components ──────────────────────────────────────────────────────

interface MetricCardProps {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number | string;
  sub: { label: string; value: number }[];
  isAr: boolean;
  accent?: "warning" | "danger";
}

function MetricCard({ icon: Icon, label, value, sub, isAr, accent }: MetricCardProps) {
  const accentClasses =
    accent === "warning" ? "border-amber-200 bg-amber-50/30"
    : accent === "danger" ? "border-rose-200 bg-rose-50/30"
    : "";
  return (
    <Card className={accentClasses}>
      <CardBody>
        <div className="flex items-center gap-2 text-ink-500">
          <Icon className="h-4 w-4" />
          <span className="text-xs font-semibold uppercase tracking-wide">{label}</span>
        </div>
        <div className="mt-2 text-3xl font-extrabold text-ink-900">
          {typeof value === "number" ? value.toLocaleString(isAr ? "ar" : "en") : value}
        </div>
        <div className="mt-3 space-y-1">
          {sub.map((s, i) => (
            <div key={i} className="flex items-center justify-between text-xs">
              <span className="text-ink-500">{s.label}</span>
              <span className={`font-bold ${s.value > 0 && accent ? "text-ink-900" : "text-ink-700"}`}>
                {s.value.toLocaleString(isAr ? "ar" : "en")}
              </span>
            </div>
          ))}
        </div>
      </CardBody>
    </Card>
  );
}

interface AlertCardProps {
  alert: AdminAlert;
  isAr: boolean;
}

function AlertCard({ alert, isAr }: AlertCardProps) {
  const accentClasses =
    alert.severity === "danger"
      ? "border-rose-300 bg-rose-50 hover:bg-rose-100"
      : alert.severity === "warning"
      ? "border-amber-300 bg-amber-50 hover:bg-amber-100"
      : "border-blue-300 bg-blue-50 hover:bg-blue-100";

  const countColor =
    alert.severity === "danger" ? "text-rose-700"
    : alert.severity === "warning" ? "text-amber-700"
    : "text-blue-700";

  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  return (
    <Link
      href={alert.href}
      className={`group flex items-center justify-between gap-3 rounded-lg border p-3 transition-colors ${accentClasses}`}
    >
      <div className="flex items-center gap-2.5">
        <span className={`text-2xl font-extrabold ${countColor}`}>
          {alert.count.toLocaleString(isAr ? "ar" : "en")}
        </span>
        <span className="text-xs leading-5 text-ink-700">
          {isAr ? alert.labelAr : alert.labelEn}
        </span>
      </div>
      <ArrowIcon className="h-4 w-4 shrink-0 text-ink-400 group-hover:text-ink-700" />
    </Link>
  );
}

interface FunnelBarProps {
  label: string;
  count: number;
  total: number;
  isAr: boolean;
  last?: boolean;
}

function FunnelBar({ label, count, total, isAr, last }: FunnelBarProps) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  return (
    <div className={last ? "" : "mb-3"}>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="font-medium text-ink-700">{label}</span>
        <span className="text-ink-500">
          {count.toLocaleString(isAr ? "ar" : "en")} ({pct}%)
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-ink-100">
        <div
          className="h-full rounded-full bg-gradient-to-l from-brand-500 to-brand-600 transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

interface StatRowProps {
  label: string;
  value: number | string;
  isAr: boolean;
  good?: boolean;
  accent?: "warning" | "danger";
}

function StatRow({ label, value, isAr, good, accent }: StatRowProps) {
  const valueColor =
    accent === "danger" ? "text-rose-700"
    : accent === "warning" ? "text-amber-700"
    : good ? "text-emerald-700"
    : "text-ink-900";
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-ink-600">{label}</span>
      <span className={`font-bold ${valueColor}`}>
        {typeof value === "number"
          ? value.toLocaleString(isAr ? "ar" : "en")
          : value}
      </span>
    </div>
  );
}
