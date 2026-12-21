import { cookies } from "next/headers";
import { requireLawyer } from "@/lib/session-server";
import { prisma } from "@/lib/db";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Scale, CheckCircle2, XCircle, Star, Award } from "lucide-react";
import { ProfileEditForm } from "./edit-form";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AttorneyProfilePage() {
  const { lawyerId } = await requireLawyer();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const profile = await prisma.lawyerProfile.findUnique({
    where: { id: lawyerId },
    select: { id: true, barNumber: true, bio: true, specialties: true, cities: true, hourlyRate: true, yearsExperience: true, languages: true, verified: true, isAvailable: true, isFeatured: true, rating: true, totalReviews: true, avatarUrl: true, subscriptionTier: true, user: { select: { name: true, email: true, phone: true } } },
  });
  if (!profile) return null;

  // Calculate completeness
  const checks = [
    { label: isAr ? "الاسم" : "Name", done: !!profile.user.name },
    { label: isAr ? "البريد الإلكتروني" : "Email", done: !!profile.user.email },
    { label: isAr ? "رقم النقابة" : "Bar Number", done: !!profile.barNumber },
    { label: isAr ? "التخصصات" : "Specialties", done: profile.specialties.length > 0 },
    { label: isAr ? "المدن" : "Cities", done: profile.cities.length > 0 },
    { label: isAr ? "السيرة الذاتية" : "Biography", done: JSON.stringify(profile.bio) !== JSON.stringify({}) },
    { label: isAr ? "السعر/ساعة" : "Hourly Rate", done: profile.hourlyRate > 0 },
    { label: isAr ? "سنوات الخبرة" : "Years Experience", done: profile.yearsExperience > 0 },
    { label: isAr ? "اللغات" : "Languages", done: profile.languages.length > 0 },
    { label: isAr ? "الصورة" : "Photo", done: !!profile.avatarUrl },
  ];
  const completedCount = checks.filter((c) => c.done).length;
  const completenessPct = Math.round((completedCount / checks.length) * 100);

  return (
    <div className="container-page max-w-3xl py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><Scale className="h-6 w-6" /></div>
        <div><h1 className="text-2xl font-extrabold text-ink-900">{t("الملف الشخصي", "Profile")}</h1><p className="text-sm text-ink-500">{t("حرّر ملفك المهني العام", "Edit your public professional profile")}</p></div>
      </div>

      {/* Status + completeness */}
      <Card className="mb-6"><CardBody>
        <div className="flex flex-wrap items-center gap-3">
          {profile.verified ? <Badge tone="success" icon={<CheckCircle2 className="h-3 w-3" />}>{t("موثّق", "Verified")}</Badge> : <Badge tone="warning" icon={<XCircle className="h-3 w-3" />}>{t("بانتظار التوثيق", "Pending")}</Badge>}
          {profile.isAvailable ? <Badge tone="info">{t("متاح", "Available")}</Badge> : <Badge tone="neutral">{t("غير متاح", "Unavailable")}</Badge>}
          {profile.isFeatured && <Badge tone="info" icon={<Award className="h-3 w-3" />}>{t("مميّز", "Featured")}</Badge>}
          {profile.totalReviews > 0 && <Badge tone="warning" icon={<Star className="h-3 w-3" />}>{profile.rating.toFixed(1)} ({profile.totalReviews})</Badge>}
          <div className="ms-auto flex items-center gap-2">
            <span className="text-sm font-semibold text-ink-700">{completenessPct}%</span>
            <div className="h-2 w-24 overflow-hidden rounded-full bg-ink-100"><div className="h-full bg-gradient-to-l from-brand-500 to-brand-600" style={{ width: `${completenessPct}%` }} /></div>
          </div>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-5">
          {checks.map((c, i) => (
            <div key={i} className="flex items-center gap-1.5 text-xs">
              {c.done ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : <XCircle className="h-3.5 w-3.5 text-ink-300" />}
              <span className={c.done ? "text-ink-700" : "text-ink-400"}>{c.label}</span>
            </div>
          ))}
        </div>
      </CardBody></Card>

      {/* Edit form */}
      <Card><CardHeader title={t("تعديل الملف", "Edit Profile")} /><CardBody><ProfileEditForm profile={profile} isAr={isAr} /></CardBody></Card>
    </div>
  );
}
