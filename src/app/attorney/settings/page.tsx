import {cookies} from "next/headers";
import {requireLawyer} from "@/lib/session-server";
import {prisma} from "@/lib/db";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Settings as SettingsIcon, Globe, Shield, Bell} from "lucide-react";
import {LanguageToggle, AvailabilityToggle, SignOutButton} from "./settings-forms";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AttorneySettingsPage() {
  const { lawyerId } = await requireLawyer();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const profile = await prisma.lawyerProfile.findUnique({
    where: { id: lawyerId },
    select: { id: true, isAvailable: true, user: { select: { name: true, email: true, phone: true, language: true } } },
  });

  return (
    <div className="container-page max-w-3xl py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><SettingsIcon className="h-6 w-6" /></div>
        <div><h1 className="text-2xl font-extrabold text-ink-900">{t("الإعدادات", "Settings")}</h1><p className="text-sm text-ink-500">{t("إدارة حسابك وتفضيلاتك", "Manage your account and preferences")}</p></div>
      </div>

      {/* Account */}
      <Card className="mb-4"><CardHeader title={t("الحساب", "Account")} icon={<Shield className="h-5 w-5" />} /><CardBody>
        <div className="space-y-2 text-sm">
          <div className="flex items-center justify-between"><span className="text-ink-500">{t("الاسم", "Name")}</span><span className="font-semibold text-ink-900">{profile?.user.name}</span></div>
          <div className="flex items-center justify-between"><span className="text-ink-500">{t("البريد", "Email")}</span><span className="font-semibold text-ink-900">{profile?.user.email ?? "—"}</span></div>
          <div className="flex items-center justify-between"><span className="text-ink-500">{t("الهاتف", "Phone")}</span><span className="font-semibold text-ink-900">{profile?.user.phone}</span></div>
          <div className="flex items-center justify-between"><span className="text-ink-500">{t("معرف المحامي", "Lawyer ID")}</span><span className="font-mono text-xs text-ink-700">{lawyerId.slice(0, 16)}…</span></div>
        </div>
      </CardBody></Card>

      {/* Language */}
      <Card className="mb-4"><CardHeader title={t("اللغة", "Language")} icon={<Globe className="h-5 w-5" />} /><CardBody>
        <LanguageToggle currentLocale={locale} isAr={isAr} />
      </CardBody></Card>

      {/* Availability toggle */}
      <Card className="mb-4"><CardHeader title={t("التوفر", "Availability")} icon={<Bell className="h-5 w-5" />} /><CardBody>
        <AvailabilityToggle lawyerId={lawyerId} isAvailable={profile?.isAvailable ?? false} isAr={isAr} />
      </CardBody></Card>

      {/* Security */}
      <Card><CardHeader title={t("الأمان", "Security")} icon={<Shield className="h-5 w-5" />} /><CardBody>
        <div className="space-y-3 text-sm">
          <div className="flex items-center justify-between"><span className="text-ink-600">{t("تسجيل الخروج من جميع الأجهزة", "Sign out from all devices")}</span>
            <SignOutButton isAr={isAr} />
          </div>
          <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-3">
            <p className="text-xs text-amber-700">{t("جلساتك محمية بإصدار جلسة — إذا تم تغيير دورك أو إيقاف حسابك، سيتم رفض جلساتك القديمة تلقائياً.", "Your sessions are protected by session versioning — if your role changes or your account is suspended, your old sessions are automatically rejected.")}</p>
          </div>
        </div>
      </CardBody></Card>
    </div>
  );
}
