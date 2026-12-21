import {cookies} from "next/headers";
import { requireVerifiedLawyerPage } from "@/lib/session-server";
import {prisma} from "@/lib/db";
import {Card, CardBody} from "@/components/ui/card";
import {Bell, BellOff} from "lucide-react";
import {NotificationMarkAll} from "./mark-all";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AttorneyNotificationsPage() {
  const { session } = await requireVerifiedLawyerPage();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const notifications = await prisma.notification.findMany({
    where: { userId: session.id },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  const unreadCount = notifications.filter((n) => !n.readAt).length;

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><Bell className="h-6 w-6" /></div>
          <div><h1 className="text-2xl font-extrabold text-ink-900">{t("الإشعارات", "Notifications")}</h1><p className="text-sm text-ink-500">{t(`${unreadCount} غير مقروء`, `${unreadCount} unread`)}</p></div>
        </div>
        {unreadCount > 0 && <NotificationMarkAll userId={session.id} isAr={isAr} />}
      </div>
      {notifications.length === 0 ? (
        <Card><CardBody className="py-16 text-center"><BellOff className="mx-auto h-12 w-12 text-ink-300" /><p className="mt-4 text-sm font-medium text-ink-600">{t("لا إشعارات بعد.", "No notifications yet.")}</p></CardBody></Card>
      ) : (
        <div className="space-y-2">
          {notifications.map((n: any) => (
            <Card key={n.id} className={n.readAt ? "opacity-60" : "border-brand-200"}>
              <CardBody className="flex items-start justify-between gap-3 py-3">
                <div className="flex items-start gap-3">
                  {!n.readAt && <div className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-500" />}
                  <div className={n.readAt ? "" : "ps-0"}>
                    <p className="text-sm font-medium text-ink-900">{n.title}</p>
                    {n.body && <p className="mt-0.5 text-xs text-ink-500">{n.body}</p>}
                    <span className="mt-1 block text-xs text-ink-400">{new Date(n.createdAt).toLocaleString(isAr ? "ar-AE" : "en-US")}</span>
                  </div>
                </div>
                {!n.readAt && (
                  <a href={`/api/attorney/notifications/${n.id}/read`} className="text-xs font-semibold text-brand-700 hover:underline">{t("مقروء", "Read")}</a>
                )}
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
