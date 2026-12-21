import {cookies} from "next/headers";
import { requireVerifiedLawyerPage } from "@/lib/session-server";
import {prisma} from "@/lib/db";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Clock, Calendar as CalendarIcon, Ban} from "lucide-react";
import {AvailabilityEditor} from "./availability-editor";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DAYS_AR = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

function formatTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export default async function AttorneyCalendarPage() {
  const { lawyerId } = await requireVerifiedLawyerPage();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const [availability, blockedDates] = await Promise.all([
    prisma.lawyerAvailability.findMany({ where: { lawyerProfileId: lawyerId }, orderBy: { dayOfWeek: "asc" } }),
    prisma.lawyerBlockedDate.findMany({ where: { lawyerProfileId: lawyerId }, orderBy: { date: "asc" } }),
  ]);

  return (
    <div className="container-page max-w-3xl py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><CalendarIcon className="h-6 w-6" /></div>
        <div><h1 className="text-2xl font-extrabold text-ink-900">{t("التقويم والتوفر", "Calendar & Availability")}</h1><p className="text-sm text-ink-500">{t("أدر ساعات العمل والتواريخ المحجوبة", "Manage working hours and blocked dates")}</p></div>
      </div>

      {/* Working hours */}
      <Card className="mb-6"><CardHeader title={t("ساعات العمل", "Working Hours")} icon={<Clock className="h-5 w-5" />} />
        <CardBody>
          {availability.length === 0 ? (
            <p className="py-4 text-center text-sm text-ink-400">{t("لم تحدد ساعات عمل بعد.", "No working hours set yet.")}</p>
          ) : (
            <div className="space-y-2">{availability.filter((a) => a.isActive).map((a) => (
              <div key={a.id} className="flex items-center justify-between rounded-lg border border-ink-200 px-3 py-2 text-sm">
                <span className="font-medium text-ink-900">{isAr ? DAYS_AR[a.dayOfWeek] : DAYS[a.dayOfWeek]}</span>
                <span className="text-ink-600">{formatTime(a.startMinutes)} — {formatTime(a.endMinutes)}</span>
              </div>
            ))}</div>
          )}
          <div className="mt-4"><AvailabilityEditor lawyerId={lawyerId} existingSlots={availability} isAr={isAr} /></div>
        </CardBody>
      </Card>

      {/* Blocked dates */}
      <Card><CardHeader title={t("التواريخ المحجوبة", "Blocked Dates")} icon={<Ban className="h-5 w-5" />} />
        <CardBody>
          {blockedDates.length === 0 ? (
            <p className="py-4 text-center text-sm text-ink-400">{t("لا تواريخ محجوبة.", "No blocked dates.")}</p>
          ) : (
            <ul className="space-y-2">{blockedDates.map((b) => (
              <li key={b.id} className="flex items-center justify-between rounded-lg border border-ink-200 px-3 py-2 text-sm">
                <span className="font-medium text-ink-900">{b.date.toLocaleDateString(isAr ? "ar-AE" : "en-US")}</span>
                {b.reason && <span className="text-xs text-ink-500">{b.reason}</span>}
              </li>
            ))}</ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
