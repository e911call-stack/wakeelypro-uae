import {cookies} from "next/headers";
import {requireSession} from "@/lib/session-server";
import {prisma} from "@/lib/db";
import {ProfileEditor} from "@/components/user/profile-editor";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {formatDate} from "@/lib/utils";
import {Shield, Calendar, Globe, CheckCircle2} from "lucide-react";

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
 * Profile — /app/profile
 *
 * Lets the user edit their name, email, phone, and language.
 * Also shows account info (role, verification status, join date).
 *
 * Per spec §48: allow management of name, email, phone, language.
 * Do NOT expose internal IDs, role metadata, DB fields, admin flags.
 */
export default async function UserProfilePage() {
  const session = await requireSession();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const user = await prisma.user.findUnique({
    where: { id: session.id },
    select: {
      id: true, name: true, email: true, phone: true, language: true,
      isVerified: true, createdAt: true, role: true,
    },
  });

  if (!user) {
    return (
      <div className="container-page py-8 text-center text-ink-500">
        {t("لم يتم العثور على المستخدم", "User not found")}
      </div>
    );
  }

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mx-auto max-w-2xl space-y-4">
        {/* Profile editor */}
        <ProfileEditor user={user} />

        {/* Account info */}
        <Card>
          <CardHeader title={t("معلومات الحساب", "Account Info")} icon={<Shield className="h-5 w-5" />} />
          <CardBody className="space-y-3">
            <InfoRow
              icon={<CheckCircle2 className="h-4 w-4" />}
              label={t("حالة التحقق", "Verification status")}
              value={
                user.isVerified
                  ? <Badge tone="success">{t("موثّق", "Verified")}</Badge>
                  : <Badge tone="warning">{t("غير موثّق", "Not verified")}</Badge>
              }
            />
            <InfoRow
              icon={<Calendar className="h-4 w-4" />}
              label={t("تاريخ الانضمام", "Joined")}
              value={<span className="text-sm text-ink-700">{formatDate(user.createdAt)}</span>}
            />
            <InfoRow
              icon={<Globe className="h-4 w-4" />}
              label={t("اللغة الحالية", "Current language")}
              value={<span className="text-sm text-ink-700">{user.language === "ar" ? t("العربية", "Arabic") : "English"}</span>}
            />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function InfoRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="flex items-center gap-2 text-xs font-medium text-ink-500">
        {icon}
        {label}
      </span>
      {value}
    </div>
  );
}
