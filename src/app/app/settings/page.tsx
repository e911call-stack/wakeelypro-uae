import {cookies} from "next/headers";
import {requireSession} from "@/lib/session-server";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {Alert} from "@/components/ui/alert";
import Link from "next/link";
import {Settings, Shield, LogOut, Globe, Bell, Trash2, ArrowRight, ArrowLeft, Lock} from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

/**
 * Settings — /app/settings
 *
 * Per spec §49-51: account, security, privacy, notifications, language, data.
 *
 * Only implement capabilities supported by the current architecture:
 *   - Language: links to /app/profile (where language is editable)
 *   - Security: sign out (existing /api/auth/signout endpoint)
 *   - Account: link to /app/profile for editing
 *
 * NOT implemented (would need new DB models / endpoints):
 *   - Notification preferences (no NotificationPreferences model)
 *   - Privacy controls (no privacy settings model)
 *   - Account deletion (no deletion flow)
 *   - Change password (auth is email-OTP, no password)
 *
 * These are shown as disabled / "coming soon" rather than fake-able.
 */
export default async function UserSettingsPage() {
  const _session = await requireSession();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mx-auto max-w-2xl space-y-4">
        {/* Header */}
        <div className="mb-2">
          <h1 className="text-2xl font-bold text-ink-900 sm:text-3xl">
            {t("الإعدادات", "Settings")}
          </h1>
          <p className="mt-1 text-sm text-ink-600">
            {t("إدارة حسابك وتفضيلاتك", "Manage your account and preferences")}
          </p>
        </div>

        {/* Account */}
        <Card>
          <CardHeader title={t("الحساب", "Account")} icon={<Settings className="h-5 w-5" />} />
          <CardBody className="space-y-3">
            <Link href="/app/profile" className="flex items-center justify-between rounded-lg p-2 hover:bg-ink-50">
              <div className="flex items-center gap-3">
                <Settings className="h-4 w-4 text-ink-500" />
                <div>
                  <div className="text-sm font-medium text-ink-900">{t("معلومات الملف الشخصي", "Profile information")}</div>
                  <div className="text-xs text-ink-500">{t("الاسم، البريد، الهاتف", "Name, email, phone")}</div>
                </div>
              </div>
              <ArrowIcon className="h-4 w-4 text-ink-400" />
            </Link>

            <Link href="/app/subscription" className="flex items-center justify-between rounded-lg p-2 hover:bg-ink-50">
              <div className="flex items-center gap-3">
                <Shield className="h-4 w-4 text-ink-500" />
                <div>
                  <div className="text-sm font-medium text-ink-900">{t("الاشتراك", "Subscription")}</div>
                  <div className="text-xs text-ink-500">{t("الخطة والاستخدام", "Plan and usage")}</div>
                </div>
              </div>
              <ArrowIcon className="h-4 w-4 text-ink-400" />
            </Link>
          </CardBody>
        </Card>

        {/* Language */}
        <Card>
          <CardHeader title={t("اللغة", "Language")} icon={<Globe className="h-5 w-5" />} />
          <CardBody>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-medium text-ink-900">
                  {isAr ? "العربية" : "English"}
                </div>
                <div className="text-xs text-ink-500">
                  {t("لغة الواجهة", "Interface language")}
                </div>
              </div>
              <Link href="/app/profile">
                <Button variant="outline" size="sm">
                  {t("تغيير", "Change")}
                </Button>
              </Link>
            </div>
          </CardBody>
        </Card>

        {/* Notifications */}
        <Card>
          <CardHeader title={t("الإشعارات", "Notifications")} icon={<Bell className="h-5 w-5" />} />
          <CardBody>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-medium text-ink-900">
                  {t("تفضيلات الإشعارات", "Notification preferences")}
                </div>
                <div className="text-xs text-ink-500">
                  {t("تحكم في أنواع الإشعارات التي تستقبلها", "Control which notifications you receive")}
                </div>
              </div>
              <Badge tone="neutral">{t("قريباً", "Coming soon")}</Badge>
            </div>
          </CardBody>
        </Card>

        {/* Security */}
        <Card>
          <CardHeader title={t("الأمان", "Security")} icon={<Lock className="h-5 w-5" />} />
          <CardBody className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-medium text-ink-900">
                  {t("تسجيل الخروج", "Sign out")}
                </div>
                <div className="text-xs text-ink-500">
                  {t("تسجيل الخروج من هذا الجهاز", "Sign out from this device")}
                </div>
              </div>
              <form action="/api/auth/signout" method="POST">
                <Button variant="outline" size="sm" icon={<LogOut className="h-3.5 w-3.5" />}>
                  {t("خروج", "Sign out")}
                </Button>
              </form>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-medium text-ink-900">
                  {t("المصادقة الثنائية", "Two-factor authentication")}
                </div>
                <div className="text-xs text-ink-500">
                  {t("حماية إضافية لحسابك", "Additional security for your account")}
                </div>
              </div>
              <Badge tone="neutral">{t("قريباً", "Coming soon")}</Badge>
            </div>
          </CardBody>
        </Card>

        {/* Data */}
        <Card>
          <CardHeader title={t("البيانات", "Data")} icon={<Trash2 className="h-5 w-5" />} />
          <CardBody>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-medium text-ink-900">
                  {t("حذف الحساب", "Delete account")}
                </div>
                <div className="text-xs text-ink-500">
                  {t("حذف حسابك وبياناتك نهائياً", "Permanently delete your account and data")}
                </div>
              </div>
              <Badge tone="neutral">{t("قريباً", "Coming soon")}</Badge>
            </div>
          </CardBody>
        </Card>

        {/* Privacy notice */}
        <Alert variant="info">
          <p className="text-xs">
            {t(
              "بياناتك محمية. لا نشارك معلوماتك مع أي طرف ثالث دون إذنك. المستندات خاصة ولا يراها المحامون إلا بإذنك عبر استشارة رسمية.",
              "Your data is protected. We don't share your information with any third party without your consent. Documents are private — attorneys can only see them when you authorize it via a formal consultation.",
            )}
          </p>
        </Alert>
      </div>
    </div>
  );
}
