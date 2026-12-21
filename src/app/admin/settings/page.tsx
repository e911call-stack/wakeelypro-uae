import { cookies } from "next/headers";
import { requirePermission } from "@/lib/session-server";
import { getFeatureFlags, getPlatformSettings } from "@/lib/admin/settings";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Settings, ToggleLeft, ToggleRight, Database } from "lucide-react";
import { FeatureFlagToggle } from "./flag-toggle";
import { SettingEditForm } from "./setting-edit-form";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AdminSettingsPage() {
  await requirePermission("settings:read");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const [flags, settings] = await Promise.all([getFeatureFlags(), getPlatformSettings()]);
  const isProd = process.env.NODE_ENV === "production";

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><Settings className="h-6 w-6" /></div>
        <div>
          <h1 className="text-2xl font-extrabold text-ink-900">{t("الإعدادات", "Settings")}</h1>
          <p className="text-sm text-ink-500">{t("ميزات المنصة والإعدادات التشغيلية", "Feature flags and operational settings")}</p>
        </div>
      </div>

      {/* Maintenance Mode — prominent card at the top */}
      {(() => {
        const mm = flags.find((f: any) => f.key === "maintenance_mode");
        if (!mm) return null;
        const enabled = isProd ? (mm.enabledProd ?? mm.enabled) : mm.enabled;
        return (
          <Card className={`mb-6 ${enabled ? "border-rose-300 bg-rose-50/40" : "border-ink-200"}`}>
            <CardBody className="space-y-4 py-5">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className={`grid h-10 w-10 place-items-center rounded-lg ${enabled ? "bg-rose-100 text-rose-600" : "bg-emerald-100 text-emerald-600"}`}>
                    {enabled ? <ToggleRight className="h-5 w-5" /> : <ToggleLeft className="h-5 w-5" />}
                  </div>
                  <div>
                    <div className="text-sm font-bold text-ink-900">{t("وضع الصيانة", "Maintenance Mode")}</div>
                    <div className="text-xs text-ink-500">
                      {enabled
                        ? (isAr ? "🚨 مفعّل — المستخدمون العاديون يُعاد توجيههم إلى صفحة الصيانة." : "🚨 ON — non-admin users are redirected to the maintenance page.")
                        : (isAr ? "المنصة تعمل بشكل طبيعي." : "Platform is operating normally.")}
                    </div>
                  </div>
                </div>
                <FeatureFlagToggle flagKey={mm.key} enabled={enabled} isAr={isAr} />
              </div>
              {enabled && (
                <div className="rounded-lg border border-rose-200 bg-white p-3 text-xs text-rose-700">
                  <p className="font-semibold">
                    {t("تنبيه:", "Heads up:")}
                  </p>
                  <ul className="mt-1 space-y-0.5">
                    <li>{t("• جميع المستخدمين غير الإداريين سيُسجَّل خروجهم قسراً.", "• All non-admin users will be force-logged-out.")}</li>
                    <li>{t("• الإداريون يبقون قادرين على الدخول لتعطيل الوضع.", "• Admins can still sign in to disable it.")}</li>
                    <li>{t("• صفحة الصيانة تعرض الرسالة المعرفة أدناه (إذا تُركت فارغة، تُستخدم رسالة افتراضية).", "• The maintenance page shows the message defined below (defaults if left empty).")}</li>
                  </ul>
                </div>
              )}
            </CardBody>
          </Card>
        );
      })()}

      {/* Feature Flags */}
      <Card className="mb-6">
        <CardHeader title={t("ميزات المنصة", "Feature Flags")} description={t("تفعيل/إيقاف الميزات", "Toggle platform features")} icon={<ToggleLeft className="h-5 w-5" />} />
        <CardBody className="p-0">
          <div className="divide-y divide-ink-100">
            {flags.filter((f: any) => f.key !== "maintenance_mode").map((f: any) => {
              const enabled = isProd ? (f.enabledProd ?? f.enabled) : f.enabled;
              return (
                <div key={f.id} className="flex items-center justify-between px-4 py-3">
                  <div>
                    <div className="text-sm font-semibold text-ink-900">{f.label}</div>
                    {f.description && <div className="text-xs text-ink-500">{f.description}</div>}
                    <div className="mt-1 flex items-center gap-2">
                      <Badge tone="neutral">{f.key}</Badge>
                      
                    </div>
                  </div>
                  <FeatureFlagToggle flagKey={f.key} enabled={enabled} isAr={isAr} />
                </div>
              );
            })}
          </div>
        </CardBody>
      </Card>

      {/* Platform Settings */}
      <Card>
        <CardHeader title={t("الإعدادات التشغيلية", "Operational Settings")} description={t("قيم قابلة للتعديل دون إعادة النشر", "Editable without redeploy")} icon={<Database className="h-5 w-5" />} />
        <CardBody className="p-0">
          <div className="divide-y divide-ink-100">
            {settings.map((s: any) => (
              <SettingEditForm key={s.id} setting={s} isAr={isAr} />
            ))}
          </div>
        </CardBody>
      </Card>

      <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50/40 p-4">
        <p className="text-xs text-amber-700">
          {isAr
            ? "⚠ لا تعرض هذه الصفحة أي أسرار بيئية (مفاتيح API، كلمات مرور، اتصالات قاعدة البيانات). الإعدادات هنا تشغيلية فقط."
            : "⚠ This page never exposes environment secrets (API keys, passwords, DB connection strings). Settings here are operational only."}
        </p>
      </div>
    </div>
  );
}
