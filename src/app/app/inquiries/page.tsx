import {cookies} from "next/headers";
import {requireSession} from "@/lib/session-server";
import {prisma} from "@/lib/db";
import {Card, CardBody} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {formatRelativeTime} from "@/lib/utils";
import Link from "next/link";
import {Inbox, ArrowRight, ArrowLeft, Clock, CheckCircle2, XCircle, FileText, Gavel, Sparkles} from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

const statusLabels: Record<string, { ar: string; en: string; tone: "neutral" | "info" | "success" | "warning" | "danger"; icon: typeof Clock }> = {
  PENDING: { ar: "بانتظار الرد", en: "Pending", tone: "warning", icon: Clock },
  ACCEPTED: { ar: "مقبولة", en: "Accepted", tone: "success", icon: CheckCircle2 },
  REJECTED: { ar: "مرفوضة", en: "Rejected", tone: "danger", icon: XCircle },
  CONVERTED: { ar: "تم تحويلها", en: "Converted", tone: "info", icon: Sparkles },
};

/**
 * My Inquiries — /app/inquiries
 *
 * Shows the user's leads (inquiries sent to attorneys).
 *
 * Per spec §32-33:
 *   - Shows attorney, matter/analysis, date, status, last activity
 *   - Possible states: Submitted, Viewed, Responded, Accepted, Declined, etc.
 *   - Uses the actual Lead model's LeadStatus: PENDING / ACCEPTED / REJECTED / CONVERTED
 *
 * Security: all queries scoped by session.id (Lead.userId).
 */
export default async function UserInquiriesPage() {
  const session = await requireSession();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const _ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  let leads: Array<{
    id: string;
    message: string;
    feeOffered: number | null;
    status: string;
    respondedAt: Date | null;
    convertedAt: Date | null;
    createdAt: Date;
    lawyer: {
      id: string;
      user: { name: string };
      specialties: string[];
      cities: string[];
      rating: number;
      avatarUrl: string | null;
    } | null;
    analysis: { id: string; documentTitle: string } | null;
  }> = [];
  try {
    leads = await prisma.lead.findMany({
      where: { userId: session.id },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        lawyer: {
          include: {
            user: { select: { name: true } },
          },
        },
        analysis: { select: { id: true, documentTitle: true } },
      },
    });
  } catch {
    // empty list
  }

  const totalCount = leads.length;
  const pendingCount = leads.filter((l) => l.status === "PENDING").length;
  const acceptedCount = leads.filter((l) => l.status === "ACCEPTED" || l.status === "CONVERTED").length;
  const rejectedCount = leads.filter((l) => l.status === "REJECTED").length;

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mx-auto max-w-4xl">
        {/* Header */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-ink-900 sm:text-3xl">
              {t("طلبات الاستشارة", "My Inquiries")}
            </h1>
            <p className="mt-1 text-sm text-ink-600">
              {t(
                "الطلبات التي أرسلتها للمحامين وحالتها.",
                "Inquiries you've sent to attorneys and their status.",
              )}
            </p>
          </div>
          <Link href="/lawyers">
            <Button icon={<Gavel className="h-4 w-4" />}>
              {t("ابحث عن محامٍ", "Find an attorney")}
            </Button>
          </Link>
        </div>

        {/* Stats */}
        <div className="mb-6 grid gap-4 sm:grid-cols-4">
          <Card>
            <CardBody className="flex items-center gap-3 py-3">
              <div className="grid h-9 w-9 place-items-center rounded-lg bg-brand-100 text-brand-600">
                <Inbox className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xl font-extrabold text-ink-900">{totalCount}</div>
                <div className="text-xs text-ink-500">{t("إجمالي", "Total")}</div>
              </div>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="flex items-center gap-3 py-3">
              <div className="grid h-9 w-9 place-items-center rounded-lg bg-amber-100 text-amber-600">
                <Clock className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xl font-extrabold text-ink-900">{pendingCount}</div>
                <div className="text-xs text-ink-500">{t("بانتظار الرد", "Pending")}</div>
              </div>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="flex items-center gap-3 py-3">
              <div className="grid h-9 w-9 place-items-center rounded-lg bg-emerald-100 text-emerald-600">
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xl font-extrabold text-ink-900">{acceptedCount}</div>
                <div className="text-xs text-ink-500">{t("مقبولة", "Accepted")}</div>
              </div>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="flex items-center gap-3 py-3">
              <div className="grid h-9 w-9 place-items-center rounded-lg bg-rose-100 text-rose-600">
                <XCircle className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xl font-extrabold text-ink-900">{rejectedCount}</div>
                <div className="text-xs text-ink-500">{t("مرفوضة", "Rejected")}</div>
              </div>
            </CardBody>
          </Card>
        </div>

        {/* Inquiries list */}
        {leads.length === 0 ? (
          <Card>
            <CardBody className="py-12 text-center">
              <Inbox className="mx-auto h-12 w-12 text-ink-300" />
              <h2 className="mt-4 text-lg font-semibold text-ink-900">
                {t("لا توجد طلبات بعد", "No inquiries yet")}
              </h2>
              <p className="mt-1 text-sm text-ink-500">
                {t(
                  "ابحث عن محامٍ وأرسل طلب استشارة.",
                  "Find an attorney and send an inquiry.",
                )}
              </p>
              <Link href="/lawyers" className="mt-4 inline-block">
                <Button icon={<Gavel className="h-4 w-4" />}>
                  {t("ابحث عن محامٍ", "Find an attorney")}
                </Button>
              </Link>
            </CardBody>
          </Card>
        ) : (
          <div className="space-y-3">
            {leads.map((lead) => {
              const status = statusLabels[lead.status] ?? {
                ar: lead.status,
                en: lead.status,
                tone: "neutral" as const,
                icon: Inbox,
              };
              const StatusIcon = status.icon;
              return (
                <Card key={lead.id} className="transition-shadow hover:shadow-md">
                  <CardBody className="py-4">
                    <div className="flex items-start gap-3">
                      {/* Attorney avatar */}
                      {lead.lawyer && (
                        <Link href={`/lawyers/${lead.lawyer.id}`} className="shrink-0">
                          { }
                          <img
                            src={lead.lawyer.avatarUrl ?? "/attorneys/placeholder.svg"}
                            alt={lead.lawyer.user.name}
                            className="h-12 w-12 rounded-full object-cover"
                          />
                        </Link>
                      )}

                      <div className="min-w-0 flex-1">
                        {/* Top row: attorney name + status */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {lead.lawyer ? (
                              <Link
                                href={`/lawyers/${lead.lawyer.id}`}
                                className="text-sm font-bold text-ink-900 hover:text-brand-700"
                              >
                                {lead.lawyer.user.name}
                              </Link>
                            ) : (
                              <span className="text-sm text-ink-500">
                                {t("محامٍ غير معروف", "Unknown attorney")}
                              </span>
                            )}
                            <Badge tone={status.tone} icon={<StatusIcon className="h-3 w-3" />}>
                              {isAr ? status.ar : status.en}
                            </Badge>
                          </div>
                          <span className="text-xs text-ink-400">
                            {formatRelativeTime(lead.createdAt)}
                          </span>
                        </div>

                        {/* Message excerpt */}
                        <p className="mt-1 line-clamp-2 text-xs text-ink-600">{lead.message}</p>

                        {/* Bottom row: linked analysis + fee */}
                        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-ink-500">
                          {lead.analysis && (
                            <Link
                              href={`/analyses/${lead.analysis.id}`}
                              className="inline-flex items-center gap-1 hover:text-brand-700"
                            >
                              <FileText className="h-3 w-3" />
                              {lead.analysis.documentTitle?.slice(0, 30) ?? t("تحليل", "Analysis")}
                            </Link>
                          )}
                          {lead.feeOffered != null && (
                            <span className="inline-flex items-center gap-1">
                              {t("رسوم مقترحة:", "Fee offered:")} {lead.feeOffered} {t("درهم", "AED")}
                            </span>
                          )}
                          {lead.lawyer && (
                            <span className="inline-flex items-center gap-1">
                              ⭐ {lead.lawyer.rating.toFixed(1)}
                            </span>
                          )}
                          {lead.respondedAt && (
                            <span>
                              {t("رد:", "Replied:")} {formatRelativeTime(lead.respondedAt)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </CardBody>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
