import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/session-server";
import { getAdminLawyerById } from "@/lib/admin/lawyers";
import { AdminActionButton } from "@/components/admin/action-button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ArrowRight, ArrowLeft, ShieldCheck, ShieldAlert, Star, MapPin,
  Scale, TrendingUp, Calendar, MessageSquare, Phone, Mail, Award,
} from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

export default async function AdminLawyerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("lawyers:read");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const { id } = await params;
  const lawyer = await getAdminLawyerById(id);
  if (!lawyer) notFound();

  const BackIcon = isAr ? ArrowRight : ArrowLeft;

  return (
    <div className="container-page max-w-5xl py-8" dir={isAr ? "rtl" : "ltr"}>
      <Link href="/admin/lawyers" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900">
        <BackIcon className="h-3.5 w-3.5" />
        {t("العودة للمحامين", "Back to Lawyers")}
      </Link>

      {/* Header */}
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-600 to-brand-500 text-2xl font-bold text-white shadow-lg">
            {lawyer.name.slice(0, 1)}
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-ink-900">{lawyer.name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-ink-500">
              <span className="inline-flex items-center gap-1"><Scale className="h-3.5 w-3.5" /> {t("رقم النقابة", "Bar #")}: {lawyer.barNumber}</span>
              {lawyer.email && <span className="inline-flex items-center gap-1"><Mail className="h-3.5 w-3.5" /> {lawyer.email}</span>}
              <span className="inline-flex items-center gap-1"><Phone className="h-3.5 w-3.5" /> {lawyer.phone}</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {lawyer.verified ? (
                <Badge tone="success" icon={<ShieldCheck className="h-3 w-3" />}>{t("موثّق", "Verified")}</Badge>
              ) : (
                <Badge tone="warning" icon={<ShieldAlert className="h-3 w-3" />}>{t("بانتظار التوثيق", "Pending Verification")}</Badge>
              )}
              {lawyer.isAvailable ? (
                <Badge tone="info">{t("متاح", "Available")}</Badge>
              ) : (
                <Badge tone="neutral">{t("غير متاح", "Unavailable")}</Badge>
              )}
              {lawyer.isFeatured && <Badge tone="info" icon={<Award className="h-3 w-3" />}>{t("مميّز", "Featured")}</Badge>}
              {lawyer.totalReviews > 0 && (
                <Badge tone="warning" icon={<Star className="h-3 w-3" />}>{lawyer.rating.toFixed(1)} ({lawyer.totalReviews})</Badge>
              )}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          {!lawyer.verified && (
            <AdminActionButton
              href={`/api/admin/lawyers/${lawyer.id}/verify`}
              body={{ verified: true }}
              label={t("توثيق المحامي", "Verify Lawyer")}
              variant="default"
              icon={<ShieldCheck className="h-4 w-4" />}
            />
          )}
          {lawyer.verified && (
            <AdminActionButton
              href={`/api/admin/lawyers/${lawyer.id}/verify`}
              body={{ verified: false }}
              label={t("إلغاء التوثيق", "Revoke Verification")}
              variant="outline"
              icon={<ShieldAlert className="h-4 w-4" />}
              requireReason
              reasonLabel={t("سبب إلغاء التوثيق:", "Reason for revoking verification:")}
            />
          )}
          <Link href={`/admin/users/${lawyer.userId}`}>
            <Button variant="ghost" size="sm">
              {t("ملف المستخدم", "User Profile")}
            </Button>
          </Link>
        </div>
      </div>

      {/* Performance summary */}
      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={TrendingUp} label={t("طلبات", "Leads")} value={lawyer.recentLeads.length} isAr={isAr} />
        <StatCard icon={Calendar} label={t("مواعيد", "Appointments")} value={lawyer.recentAppointments.length} isAr={isAr} />
        <StatCard icon={MessageSquare} label={t("استشارات", "Consultations")} value={lawyer.recentConsultations.length} isAr={isAr} />
        <StatCard icon={Star} label={t("تقييمات", "Reviews")} value={lawyer.totalReviews} isAr={isAr} />
      </div>

      {/* Details */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Professional info */}
        <Card>
          <CardHeader title={t("المعلومات المهنية", "Professional Info")} icon={<Scale className="h-5 w-5" />} />
          <CardBody className="space-y-3">
            <DetailRow label={t("سنوات الخبرة", "Years of Experience")} value={`${lawyer.yearsExperience}`} isAr={isAr} />
            <DetailRow label={t("السعر/ساعة", "Hourly Rate")} value={`${lawyer.hourlyRate} ${t("درهم", "AED")}`} isAr={isAr} />
            <DetailRow label={t("قصص النجاح", "Success Stories")} value={`${lawyer.successStories}`} isAr={isAr} />
            <DetailRow label={t("اللغات", "Languages")} value={lawyer.languages.join(", ")} isAr={isAr} />
            <div>
              <div className="text-xs font-medium uppercase tracking-wide text-ink-400">{t("التخصصات", "Specialties")}</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {lawyer.specialties.map((s) => (
                  <span key={s} className="rounded bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">{s}</span>
                ))}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium uppercase tracking-wide text-ink-400">{t("المدن", "Cities")}</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {lawyer.cities.map((c) => (
                  <span key={c} className="inline-flex items-center gap-1 rounded bg-ink-100 px-2 py-0.5 text-xs text-ink-700">
                    <MapPin className="h-3 w-3" /> {c}
                  </span>
                ))}
              </div>
            </div>
          </CardBody>
        </Card>

        {/* Recent reviews */}
        <Card>
          <CardHeader title={t("آخر التقييمات", "Recent Reviews")} icon={<Star className="h-5 w-5" />} />
          <CardBody>
            {lawyer.recentReviews.length === 0 ? (
              <p className="text-sm text-ink-400">{t("لا تقييمات بعد.", "No reviews yet.")}</p>
            ) : (
              <ul className="space-y-3">
                {lawyer.recentReviews.slice(0, 5).map((r) => (
                  <li key={r.id} className="border-b border-ink-100 pb-2 last:border-0">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((i) => (
                          <Star
                            key={i}
                            className={`h-3 w-3 ${i <= r.rating ? "fill-amber-400 text-amber-400" : "text-ink-200"}`}
                          />
                        ))}
                      </div>
                      <span className="text-xs text-ink-400">{r.createdAt.toLocaleDateString(isAr ? "ar-AE" : "en-US")}</span>
                    </div>
                    {r.comment && <p className="mt-1 text-sm text-ink-700">{r.comment}</p>}
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        {/* Recent leads */}
        <Card>
          <CardHeader title={t("آخر الطلبات", "Recent Leads")} icon={<TrendingUp className="h-5 w-5" />} />
          <CardBody>
            {lawyer.recentLeads.length === 0 ? (
              <p className="text-sm text-ink-400">{t("لا طلبات.", "No leads.")}</p>
            ) : (
              <ul className="space-y-2">
                {lawyer.recentLeads.slice(0, 5).map((l) => (
                  <li key={l.id} className="flex items-center justify-between text-sm">
                    <span className="font-mono text-xs text-ink-500">{l.id.slice(0, 12)}…</span>
                    <Badge tone={l.status === "ACCEPTED" ? "success" : l.status === "REJECTED" ? "danger" : "neutral"}>{l.status}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        {/* Recent appointments */}
        <Card>
          <CardHeader title={t("آخر المواعيد", "Recent Appointments")} icon={<Calendar className="h-5 w-5" />} />
          <CardBody>
            {lawyer.recentAppointments.length === 0 ? (
              <p className="text-sm text-ink-400">{t("لا مواعيد.", "No appointments.")}</p>
            ) : (
              <ul className="space-y-2">
                {lawyer.recentAppointments.slice(0, 5).map((a) => (
                  <li key={a.id} className="flex items-center justify-between text-sm">
                    <span className="text-xs text-ink-500">{new Date(a.startAt).toLocaleDateString(isAr ? "ar-AE" : "en-US")}</span>
                    <Badge tone={a.status === "COMPLETED" ? "success" : a.status === "CANCELLED" ? "danger" : "neutral"}>{a.status}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, isAr }: { icon: React.ComponentType<{ className?: string }>; label: string; value: number; isAr: boolean }) {
  return (
    <Card>
      <CardBody className="flex items-center gap-3 py-4">
        <div className="grid h-10 w-10 place-items-center rounded-lg bg-ink-100 text-ink-600">
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <div className="text-2xl font-extrabold text-ink-900">{value.toLocaleString(isAr ? "ar" : "en")}</div>
          <div className="text-xs text-ink-500">{label}</div>
        </div>
      </CardBody>
    </Card>
  );
}

function DetailRow({ label, value, isAr }: { label: string; value: string; isAr: boolean }) {
  void isAr;
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-ink-500">{label}</span>
      <span className="font-semibold text-ink-900">{value}</span>
    </div>
  );
}
