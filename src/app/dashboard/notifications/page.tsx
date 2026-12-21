import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session-server";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatRelativeTime } from "@/lib/utils";
import Link from "next/link";
import { Bell, CheckCircle2, MessageSquare, Gavel, Sparkles, ShieldAlert, FileText, AlertCircle } from "lucide-react";

export const dynamic = "force-dynamic";

const kindIcons: Record<string, typeof Bell> = {
  new_answer: MessageSquare,
  answer_helpful: CheckCircle2,
  lawyer_responded: Gavel,
  matched_lawyer: Gavel,
  lawyer_accepted: CheckCircle2,
  new_message: MessageSquare,
  document_uploaded: FileText,
  ai_analysis_completed: Sparkles,
  deadline_approaching: AlertCircle,
  moderation_action: ShieldAlert,
  new_lead: Gavel,
  new_question: MessageSquare,
};

export default async function NotificationsPage() {
  const session = await requireSession();

  let notifications: Array<{
    id: string;
    kind: string;
    title: string;
    body: string | null;
    link: string | null;
    readAt: Date | null;
    createdAt: Date;
  }> = [];
  try {
    notifications = await prisma.notification.findMany({
      where: { userId: session.id },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
  } catch {
    // ignore
  }

  const unreadCount = notifications.filter((n) => !n.readAt).length;

  return (
    <div className="container-page py-8 lg:py-12">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-ink-900">الإشعارات</h1>
            <p className="text-sm text-ink-600">
              {unreadCount > 0 ? `${unreadCount} إشعار غير مقروء` : "كل الإشعارات مقروءة"}
            </p>
          </div>
          {unreadCount > 0 && (
            <form action="/api/notifications" method="POST">
              <input type="hidden" name="action" value="mark_all_read" />
              <button
                type="submit"
                className="rounded-lg border border-ink-200 bg-white px-3 py-1.5 text-xs font-semibold text-ink-700 hover:bg-ink-50"
              >
                تعليم الكل كمقروء
              </button>
            </form>
          )}
        </div>

        {notifications.length === 0 ? (
          <Card>
            <CardBody>
              <div className="py-12 text-center">
                <Bell className="mx-auto h-12 w-12 text-ink-300" />
                <h2 className="mt-4 text-lg font-semibold text-ink-900">لا توجد إشعارات</h2>
                <p className="mt-1 text-sm text-ink-500">ستظهر هنا التحديثات المتعلقة بقضاياك وأسئلتك.</p>
              </div>
            </CardBody>
          </Card>
        ) : (
          <div className="space-y-2">
            {notifications.map((n) => {
              const Icon = kindIcons[n.kind] ?? Bell;
              return (
                <Link
                  key={n.id}
                  href={n.link ?? "#"}
                  className={`block rounded-xl border bg-white p-3 transition-shadow hover:shadow-md ${
                    n.readAt ? "border-ink-200" : "border-brand-200 bg-brand-50/50"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="grid h-9 w-9 flex-shrink-0 place-items-center rounded-lg bg-brand-100 text-brand-700">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-ink-900">{n.title}</span>
                        <span className="text-xs text-ink-500">{formatRelativeTime(n.createdAt)}</span>
                      </div>
                      {n.body && <p className="mt-0.5 text-sm text-ink-600 line-clamp-2">{n.body}</p>}
                      {!n.readAt && (
                        <Badge variant="info" className="mt-1">
                          جديد
                        </Badge>
                      )}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
