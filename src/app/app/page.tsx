import {cookies} from "next/headers";
import {requireSession} from "@/lib/session-server";
import {getUserAttentionFeed, type AttentionItem} from "@/lib/user/attention";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import Link from "next/link";
import {Scale, Briefcase, FileText, HelpCircle, Calendar, MessageSquare, ArrowRight, ArrowLeft, Sparkles, Bell, CheckCircle2, AlertCircle, Inbox, FileCheck2} from "lucide-react";
import {prisma} from "@/lib/db";
import {formatRelativeTime} from "@/lib/utils";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

const TYPE_ICON: Record<AttentionItem["type"], typeof Bell> = {
  analysis_ready: Sparkles,
  inquiry_pending: Inbox,
  appointment_upcoming: Calendar,
  message_unread: MessageSquare,
  document_ready: FileCheck2,
};

const TYPE_TONE: Record<AttentionItem["type"], "info" | "success" | "warning" | "danger"> = {
  analysis_ready: "info",
  inquiry_pending: "warning",
  appointment_upcoming: "success",
  message_unread: "info",
  document_ready: "neutral" as "info",
};

const TYPE_LABEL: Record<AttentionItem["type"], { ar: string; en: string }> = {
  analysis_ready: { ar: "تحليل قانوني", en: "Legal analysis" },
  inquiry_pending: { ar: "طلب استشارة", en: "Inquiry" },
  appointment_upcoming: { ar: "موعد", en: "Appointment" },
  message_unread: { ar: "رسالة", en: "Message" },
  document_ready: { ar: "مستند", en: "Document" },
};

/**
 * User Legal Command Center — Home.
 *
 * Phase 3: full "Needs Your Attention" center.
 *
 * The home page answers the question: "What needs my attention right now?"
 *
 * It aggregates from 5 sources in parallel (see getUserAttentionFeed):
 *   - AI analyses ready or under review
 *   - Pending attorney inquiries
 *   - Upcoming appointments (next 7 days)
 *   - Unread messages from attorneys
 *   - Documents that finished processing
 *
 * Items are prioritized (appointments today = priority 1, approved analyses = 1,
 * inquiries/messages = 2, etc.) and sorted. The top of the page shows the
 * attention feed; below that are quick stats + quick actions.
 *
 * For new users (no matters, no documents), an onboarding card replaces the
 * attention feed with 3 CTAs to get started.
 */
export default async function UserHomePage() {
  const session = await requireSession();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  // Fetch the attention feed + quick stats in parallel.
  const [feed, matterCount, documentCount, appointmentCount, unreadMessages, unreadNotifications] = await Promise.all([
    getUserAttentionFeed(session.id),
    prisma.legalMatter.count({ where: { clientId: session.id } }),
    prisma.document.count({ where: { userId: session.id } }),
    prisma.appointment.count({
      where: {
        clientUserId: session.id,
        status: { in: ["PAID", "CONFIRMED", "IN_PROGRESS"] },
        startAt: { gte: new Date() },
      },
    }),
    prisma.message.count({
      where: {
        conversation: { clientUserId: session.id },
        readAt: null,
        senderId: { not: session.id },
      },
    }),
    prisma.notification.count({
      where: { userId: session.id, readAt: null },
    }),
  ]);

  const isNewUser = matterCount === 0 && documentCount === 0 && feed.items.length === 0;

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      {/* Header */}
      <div className="mb-8 flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Badge tone="info" icon={<Scale className="h-3.5 w-3.5" />}>
              {t("مركزك القانوني", "Legal Hub")}
            </Badge>
            {unreadNotifications > 0 && (
              <Link href="/app/notifications">
                <Badge tone="warning" icon={<Bell className="h-3.5 w-3.5" />} className="cursor-pointer hover:opacity-80">
                  {unreadNotifications} {t("جديد", "new")}
                </Badge>
              </Link>
            )}
          </div>
          <h1 className="mt-3 text-2xl font-extrabold text-ink-900 sm:text-3xl">
            {t("مرحباً بعودتك", "Welcome back")}, {session.name.split(" ")[0]}
          </h1>
          <p className="mt-1 text-sm text-ink-600">
            {feed.counts.total > 0
              ? t(
                  `لديك ${feed.counts.total} عناصر تحتاج انتباهك.`,
                  `You have ${feed.counts.total} item${feed.counts.total === 1 ? "" : "s"} needing your attention.`,
                )
              : t(
                  "إليك ما يحدث في رحلتك القانونية.",
                  "Here's what's happening with your legal journey.",
                )}
          </p>
        </div>
      </div>

      {/* New user onboarding */}
      {isNewUser ? (
        <Card className="mb-6 border-brand-200 bg-brand-50/40">
          <CardHeader
            title={t("ابدأ رحلتك القانونية", "Start your legal journey")}
            description={t(
              "لم تنشئ أي قضية قانونية بعد. ابدأ بوصف موقفك القانوني.",
              "You haven't created a legal matter yet. Start by describing your situation.",
            )}
            icon={<Sparkles className="h-5 w-5 text-brand-600" />}
          />
          <CardBody className="flex flex-wrap gap-3">
            <Link href="/intake">
              <Button icon={<ArrowIcon className="h-4 w-4" />}>
                {t("حلل وثيقتك القانونية", "Analyze your legal document")}
              </Button>
            </Link>
            <Link href="/questions/ask">
              <Button variant="outline" icon={<HelpCircle className="h-4 w-4" />}>
                {t("اطرح سؤالاً قانونياً", "Ask a legal question")}
              </Button>
            </Link>
            <Link href="/lawyers">
              <Button variant="outline" icon={<Scale className="h-4 w-4" />}>
                {t("ابحث عن محامٍ", "Find an attorney")}
              </Button>
            </Link>
          </CardBody>
        </Card>
      ) : (
        /* ─── Needs Your Attention — the main feature ─── */
        <div className="mb-8">
          <div className="mb-4 flex items-center gap-2">
            <AlertCircle className="h-5 w-5 text-amber-600" />
            <h2 className="text-lg font-bold text-ink-900">
              {t("يحتاج انتباهك", "Needs your attention")}
            </h2>
            {feed.counts.total > 0 && (
              <Badge tone="warning">{feed.counts.total}</Badge>
            )}
          </div>

          {feed.items.length === 0 ? (
            <Card>
              <CardBody className="py-8 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
                <p className="mt-3 text-sm font-medium text-ink-700">
                  {t("كل شيء تحت السيطرة", "All caught up")}
                </p>
                <p className="mt-1 text-xs text-ink-500">
                  {t(
                    "لا توجد عناصر تحتاج إجراءً الآن.",
                    "Nothing needs your action right now.",
                  )}
                </p>
              </CardBody>
            </Card>
          ) : (
            <div className="space-y-3">
              {feed.items.map((item) => {
                const Icon = TYPE_ICON[item.type];
                const label = TYPE_LABEL[item.type];
                return (
                  <Link key={item.id} href={item.href}>
                    <Card className="cursor-pointer transition-shadow hover:shadow-md">
                      <CardBody className="flex items-start gap-3 py-4">
                        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand-100 text-brand-700">
                          <Icon className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <Badge tone={TYPE_TONE[item.type]} className="shrink-0">
                                  {isAr ? label.ar : label.en}
                                </Badge>
                                <span className="text-xs text-ink-400">
                                  {formatRelativeTime(item.createdAt)}
                                </span>
                              </div>
                              <p className="mt-1 text-sm font-semibold text-ink-900">
                                {isAr ? item.titleAr : item.titleEn}
                              </p>
                              <p className="mt-0.5 text-xs text-ink-600 line-clamp-2">
                                {isAr ? item.descriptionAr : item.descriptionEn}
                              </p>
                            </div>
                            <ArrowIcon className="h-4 w-4 shrink-0 text-ink-400" />
                          </div>
                        </div>
                      </CardBody>
                    </Card>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Quick stats — real DB counts */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/matters">
          <Card className="transition-shadow hover:shadow-md">
            <CardBody className="flex items-center gap-3 py-4">
              <div className="grid h-10 w-10 place-items-center rounded-lg bg-brand-100 text-brand-600">
                <Briefcase className="h-5 w-5" />
              </div>
              <div>
                <div className="text-2xl font-extrabold text-ink-900">
                  {matterCount.toLocaleString(isAr ? "ar" : "en")}
                </div>
                <div className="text-xs text-ink-500">{t("قضاياي", "My Matters")}</div>
              </div>
            </CardBody>
          </Card>
        </Link>

        <Link href="/app/documents">
          <Card className="transition-shadow hover:shadow-md">
            <CardBody className="flex items-center gap-3 py-4">
              <div className="grid h-10 w-10 place-items-center rounded-lg bg-blue-100 text-blue-600">
                <FileText className="h-5 w-5" />
              </div>
              <div>
                <div className="text-2xl font-extrabold text-ink-900">
                  {documentCount.toLocaleString(isAr ? "ar" : "en")}
                </div>
                <div className="text-xs text-ink-500">{t("المستندات", "Documents")}</div>
              </div>
            </CardBody>
          </Card>
        </Link>

        <Link href="/appointments">
          <Card className="transition-shadow hover:shadow-md">
            <CardBody className="flex items-center gap-3 py-4">
              <div className="grid h-10 w-10 place-items-center rounded-lg bg-emerald-100 text-emerald-600">
                <Calendar className="h-5 w-5" />
              </div>
              <div>
                <div className="text-2xl font-extrabold text-ink-900">
                  {appointmentCount.toLocaleString(isAr ? "ar" : "en")}
                </div>
                <div className="text-xs text-ink-500">{t("مواعيد قادمة", "Upcoming")}</div>
              </div>
            </CardBody>
          </Card>
        </Link>

        <Link href="/app/messages">
          <Card className="transition-shadow hover:shadow-md">
            <CardBody className="flex items-center gap-3 py-4">
              <div className="grid h-10 w-10 place-items-center rounded-lg bg-amber-100 text-amber-600">
                <MessageSquare className="h-5 w-5" />
              </div>
              <div>
                <div className="text-2xl font-extrabold text-ink-900">
                  {unreadMessages.toLocaleString(isAr ? "ar" : "en")}
                </div>
                <div className="text-xs text-ink-500">{t("رسائل غير مقروءة", "Unread messages")}</div>
              </div>
            </CardBody>
          </Card>
        </Link>
      </div>

      {/* Quick actions */}
      <div className="mt-6">
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-ink-500">
          {t("إجراءات سريعة", "Quick Actions")}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Link href="/intake">
            <Card className="transition-shadow hover:shadow-md">
              <CardBody className="flex items-center gap-3 py-4">
                <Sparkles className="h-5 w-5 text-brand-600" />
                <div>
                  <div className="text-sm font-semibold text-ink-900">
                    {t("حلل وثيقة", "Analyze a document")}
                  </div>
                  <div className="text-xs text-ink-500">
                    {t("احصل على فهم قانوني بالذكاء الاصطناعي", "Get AI-assisted legal understanding")}
                  </div>
                </div>
                <ArrowIcon className="ms-auto h-4 w-4 text-ink-400" />
              </CardBody>
            </Card>
          </Link>

          <Link href="/questions/ask">
            <Card className="transition-shadow hover:shadow-md">
              <CardBody className="flex items-center gap-3 py-4">
                <HelpCircle className="h-5 w-5 text-blue-600" />
                <div>
                  <div className="text-sm font-semibold text-ink-900">
                    {t("اطرح سؤالاً", "Ask a question")}
                  </div>
                  <div className="text-xs text-ink-500">
                    {t("سؤال خاص أو عام", "Private or public question")}
                  </div>
                </div>
                <ArrowIcon className="ms-auto h-4 w-4 text-ink-400" />
              </CardBody>
            </Card>
          </Link>

          <Link href="/lawyers">
            <Card className="transition-shadow hover:shadow-md">
              <CardBody className="flex items-center gap-3 py-4">
                <Scale className="h-5 w-5 text-emerald-600" />
                <div>
                  <div className="text-sm font-semibold text-ink-900">
                    {t("ابحث عن محامٍ", "Find an attorney")}
                  </div>
                  <div className="text-xs text-ink-500">
                    {t("محامون موثّقون في الإمارات", "Verified attorneys in UAE")}
                  </div>
                </div>
                <ArrowIcon className="ms-auto h-4 w-4 text-ink-400" />
              </CardBody>
            </Card>
          </Link>
        </div>
      </div>
    </div>
  );
}
