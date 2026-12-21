import {cookies} from "next/headers";
import { requireVerifiedLawyerPage } from "@/lib/session-server";
import {prisma} from "@/lib/db";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {BarChart3, TrendingUp, Inbox, Users, Calendar, Star, MessageSquare, CheckCircle2} from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AttorneyAnalyticsPage() {
  const { lawyerId } = await requireVerifiedLawyerPage();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  // Funnel data — all scoped to this lawyer
  const [totalLeads, acceptedLeads, convertedLeads, totalConsultations, _completedConsultations, totalAppointments, completedAppointments, totalAnswers, acceptedAnswers, _totalReviews, profile] = await Promise.all([
    prisma.lead.count({ where: { lawyerId } }),
    prisma.lead.count({ where: { lawyerId, status: { in: ["ACCEPTED", "CONVERTED"] } } }),
    prisma.lead.count({ where: { lawyerId, status: "CONVERTED" } }),
    prisma.consultation.count({ where: { lawyerId } }),
    prisma.consultation.count({ where: { lawyerId, status: "COMPLETED" } }),
    prisma.appointment.count({ where: { lawyerProfileId: lawyerId } }),
    prisma.appointment.count({ where: { lawyerProfileId: lawyerId, status: "COMPLETED" } }),
    prisma.legalAnswer.count({ where: { lawyerId } }),
    prisma.legalAnswer.count({ where: { lawyerId, isAccepted: true } }),
    prisma.review.count({ where: { lawyerId } }),
    prisma.lawyerProfile.findUnique({ where: { id: lawyerId }, select: { rating: true, totalReviews: true, specialties: true } }),
  ]);

  const avgRating = profile?.rating ?? 0;
  const totalReviewCount = profile?.totalReviews ?? 0;

  // Funnel stages
  const funnel = [
    { label: t("الطلبات المستلمة", "Leads Received"), count: totalLeads, icon: Inbox },
    { label: t("الطلبات المقبولة", "Leads Accepted"), count: acceptedLeads, icon: CheckCircle2 },
    { label: t("الاستشارات", "Consultations"), count: totalConsultations, icon: MessageSquare },
    { label: t("العملاء (قضايا مُسندة)", "Clients (Assigned Matters)"), count: convertedLeads, icon: Users },
    { label: t("المواعيد", "Appointments"), count: totalAppointments, icon: Calendar },
    { label: t("مواعيد مكتملة", "Completed Appointments"), count: completedAppointments, icon: CheckCircle2 },
  ];

  const conversionRate = totalLeads > 0 ? ((completedAppointments / totalLeads) * 100).toFixed(1) : "0";

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><BarChart3 className="h-6 w-6" /></div>
        <div><h1 className="text-2xl font-extrabold text-ink-900">{t("التحليلات", "Analytics")}</h1><p className="text-sm text-ink-500">{t("أداء ممارستك القانونية", "Your legal practice performance")}</p></div>
      </div>

      {/* Top stats */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card><CardBody className="flex items-center gap-3 py-4"><div className="grid h-10 w-10 place-items-center rounded-lg bg-ink-100 text-ink-600"><TrendingUp className="h-5 w-5" /></div><div><div className="text-2xl font-extrabold text-ink-900">{conversionRate}%</div><div className="text-xs text-ink-500">{t("معدل التحويل", "Conversion rate")}</div></div></CardBody></Card>
        <Card><CardBody className="flex items-center gap-3 py-4"><div className="grid h-10 w-10 place-items-center rounded-lg bg-amber-100 text-amber-600"><Star className="h-5 w-5" /></div><div><div className="text-2xl font-extrabold text-ink-900">{totalReviewCount > 0 ? avgRating.toFixed(1) : "—"}</div><div className="text-xs text-ink-500">{t("متوسط التقييم", "Avg rating")}</div></div></CardBody></Card>
        <Card><CardBody className="flex items-center gap-3 py-4"><div className="grid h-10 w-10 place-items-center rounded-lg bg-blue-100 text-blue-600"><MessageSquare className="h-5 w-5" /></div><div><div className="text-2xl font-extrabold text-ink-900">{totalAnswers}</div><div className="text-xs text-ink-500">{t("إجابات منشورة", "Public answers")}</div></div></CardBody></Card>
        <Card><CardBody className="flex items-center gap-3 py-4"><div className="grid h-10 w-10 place-items-center rounded-lg bg-emerald-100 text-emerald-600"><CheckCircle2 className="h-5 w-5" /></div><div><div className="text-2xl font-extrabold text-ink-900">{acceptedAnswers}</div><div className="text-xs text-ink-500">{t("إجابات مقبولة", "Accepted answers")}</div></div></CardBody></Card>
      </div>

      {/* Conversion funnel */}
      <Card className="mb-6"><CardHeader title={t("قمع التحويل", "Conversion Funnel")} description={t("من الطلب إلى الموعد المكتمل", "From inquiry to completed appointment")} icon={<TrendingUp className="h-5 w-5" />} /><CardBody>
        <div className="space-y-3">
          {funnel.map((stage, i) => {
            const pct = totalLeads > 0 ? Math.round((stage.count / totalLeads) * 100) : 0;
            const prevCount = i > 0 ? funnel[i - 1].count : totalLeads;
            const dropoff = prevCount > 0 ? Math.round(((prevCount - stage.count) / prevCount) * 100) : 0;
            const Icon = stage.icon;
            return (
              <div key={i}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="inline-flex items-center gap-2 font-medium text-ink-700"><Icon className="h-4 w-4 text-ink-400" />{stage.label}</span>
                  <span className="text-ink-500">{stage.count.toLocaleString(isAr ? "ar" : "en")} ({pct}%)</span>
                </div>
                <div className="h-3 overflow-hidden rounded-full bg-ink-100">
                  <div className="h-full rounded-full bg-gradient-to-l from-brand-500 to-brand-600 transition-all" style={{ width: `${pct}%` }} />
                </div>
                {i > 0 && dropoff > 0 && stage.count < prevCount && (
                  <div className="mt-0.5 text-xs text-rose-400">{t("معدل التسرب", "Drop-off")}: {dropoff}%</div>
                )}
              </div>
            );
          })}
        </div>
      </CardBody></Card>

      {/* Specialties breakdown */}
      {profile && profile.specialties.length > 0 && (
        <Card><CardHeader title={t("التخصصات", "Specialties")} /><CardBody>
          <div className="flex flex-wrap gap-2">{profile.specialties.map((s: string) => <Badge key={s} tone="info">{s}</Badge>)}</div>
        </CardBody></Card>
      )}
    </div>
  );
}
