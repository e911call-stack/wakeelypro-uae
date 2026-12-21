import { cookies } from "next/headers";
import { AdminComingSoon } from "@/components/admin/coming-soon";

export const dynamic = "force-dynamic";

export default async function Page() {
  let locale: "ar" | "en" = "ar";
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") locale = raw;
  } catch {}

  return (
    <AdminComingSoon
      titleAr="الإشعارات"
      titleEn="Notifications"
      phase={13}
      descriptionAr="إدارة الإشعارات المرسلة للمستخدمين."
      descriptionEn="Manage notifications sent to users."
      capabilitiesAr={["عرض جميع الإشعارات مع الفلترة حسب المستلم", "تتبع حالة التسليم", "إرسال إعلان للجمهور (عربي/إنجليزي)", "معاينة قبل الإرسال", "تأكيد قبل الإرسال الجماعي"]}
      capabilitiesEn={["View all notifications with filters by recipient", "Track delivery state", "Send a public announcement (Ar/En)", "Preview before sending", "Confirm before mass send"]}
      locale={locale}
    />
  );
}
