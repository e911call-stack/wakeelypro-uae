import {cookies} from "next/headers";
import {requireSession} from "@/lib/session-server";
import {prisma} from "@/lib/db";
import {Card, CardBody} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {formatRelativeTime, formatDate} from "@/lib/utils";
import Link from "next/link";
import {Stethoscope, ArrowRight, ArrowLeft, Clock, CheckCircle2, FileText, CreditCard, Inbox} from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

const statusLabels: Record<string, { ar: string; en: string; tone: "neutral" | "info" | "success" | "warning" | "danger" }> = {
  REQUESTED: { ar: "تم الطلب", en: "Requested", tone: "warning" },
  PAID: { ar: "مدفوعة", en: "Paid", tone: "info" },
  ASSIGNED: { ar: "تم الإسناد", en: "Assigned", tone: "info" },
  COMPLETED: { ar: "مكتملة", en: "Completed", tone: "success" },
};

/**
 * My Consultations — /app/consultations
 *
 * Shows the user's consultations (paid legal question-and-answer sessions
 * with attorneys). Each consultation is linked to an AI analysis.
 *
 * Per spec §37: show upcoming, active, completed.
 * The ConsultationStatus enum has: REQUESTED, PAID, ASSIGNED, COMPLETED.
 *
 * Security: all queries scoped by session.id (Consultation.userId).
 */
export default async function UserConsultationsPage() {
  const session = await requireSession();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  let consultations: Array<{
    id: string;
    analysisId: string;
    status: string;
    question: string | null;
    attorneyNotes: string | null;
    roundNumber: number;
    createdAt: Date;
    completedAt: Date | null;
    analysis: { id: string; documentTitle: string; documentType: string } | null;
    lawyerId: string | null;
    payment: { status: string; amount: number; paymentRef: string | null } | null;
  }> = [];
  let lawyerMap = new Map<string, { id: string; user: { name: string }; rating: number; avatarUrl: string | null }>();
  try {
    consultations = await prisma.consultation.findMany({
      where: { userId: session.id },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        analysis: { select: { id: true, documentTitle: true, documentType: true } },
        payment: { select: { status: true, amount: true, paymentRef: true } },
      },
    });

    // Resolve lawyers manually (lawyerId is a plain string, not a Prisma relation).
    const lawyerIds = [...new Set(consultations.map((c) => c.lawyerId).filter(Boolean))] as string[];
    if (lawyerIds.length > 0) {
      const lawyers = await prisma.lawyerProfile.findMany({
        where: { id: { in: lawyerIds } },
        include: { user: { select: { name: true } } },
      });
      lawyerMap = new Map(lawyers.map((l) => [l.id, l]));
    }
  } catch {
    // empty list
  }

  const totalCount = consultations.length;
  const activeCount = consultations.filter((c) => c.status === "REQUESTED" || c.status === "PAID" || c.status === "ASSIGNED").length;
  const completedCount = consultations.filter((c) => c.status === "COMPLETED").length;

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mx-auto max-w-4xl">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-ink-900 sm:text-3xl">
            {t("استشاراتي القانونية", "My Consultations")}
          </h1>
          <p className="mt-1 text-sm text-ink-600">
            {t(
              "استشاراتك القانونية المدفوعة مع المحامين.",
              "Your paid legal consultations with attorneys.",
            )}
          </p>
        </div>

        {/* Stats */}
        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <Card>
            <CardBody className="flex items-center gap-3 py-3">
              <div className="grid h-9 w-9 place-items-center rounded-lg bg-brand-100 text-brand-600">
                <Stethoscope className="h-4 w-4" />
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
                <div className="text-xl font-extrabold text-ink-900">{activeCount}</div>
                <div className="text-xs text-ink-500">{t("نشطة", "Active")}</div>
              </div>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="flex items-center gap-3 py-3">
              <div className="grid h-9 w-9 place-items-center rounded-lg bg-emerald-100 text-emerald-600">
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xl font-extrabold text-ink-900">{completedCount}</div>
                <div className="text-xs text-ink-500">{t("مكتملة", "Completed")}</div>
              </div>
            </CardBody>
          </Card>
        </div>

        {/* Consultations list */}
        {consultations.length === 0 ? (
          <Card>
            <CardBody className="py-12 text-center">
              <Inbox className="mx-auto h-12 w-12 text-ink-300" />
              <h2 className="mt-4 text-lg font-semibold text-ink-900">
                {t("لا توجد استشارات بعد", "No consultations yet")}
              </h2>
              <p className="mt-1 text-sm text-ink-500">
                {t(
                  "احصل على تحليل قانوني أولاً، ثم اطلب استشارة مع محامٍ.",
                  "Get a legal analysis first, then request a consultation with an attorney.",
                )}
              </p>
              <Link href="/intake" className="mt-4 inline-block">
                <Button>
                  {t("ابدأ تحليلاً", "Start an analysis")}
                </Button>
              </Link>
            </CardBody>
          </Card>
        ) : (
          <div className="space-y-3">
            {consultations.map((c) => {
              const status = statusLabels[c.status] ?? { ar: c.status, en: c.status, tone: "neutral" as const };
              const lawyer = c.lawyerId ? lawyerMap.get(c.lawyerId) : null;
              return (
                <Link key={c.id} href={`/consultations/${c.id}`}>
                  <Card className="cursor-pointer transition-shadow hover:shadow-md">
                    <CardBody className="py-4">
                      <div className="flex items-start gap-3">
                        {/* Lawyer avatar (if assigned) */}
                        {lawyer && (
                           
                          <img
                            src={lawyer.avatarUrl ?? "/attorneys/placeholder.svg"}
                            alt={lawyer.user.name}
                            className="h-10 w-10 shrink-0 rounded-full object-cover"
                          />
                        )}

                        <div className="min-w-0 flex-1">
                          {/* Top row: status + time */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <Badge tone={status.tone}>{isAr ? status.ar : status.en}</Badge>
                              {lawyer ? (
                                <span className="text-sm font-bold text-ink-900">
                                  {lawyer.user.name}
                                </span>
                              ) : (
                                <span className="text-sm text-ink-500">
                                  {t("بانتظار الإسناد", "Awaiting assignment")}
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-ink-400">
                              {formatRelativeTime(c.createdAt)}
                            </span>
                          </div>

                          {/* Question excerpt */}
                          {c.question && (
                            <p className="mt-1 line-clamp-2 text-xs text-ink-600">{c.question}</p>
                          )}

                          {/* Bottom row: linked analysis + payment */}
                          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-ink-500">
                            {c.analysis && (
                              <span className="inline-flex items-center gap-1">
                                <FileText className="h-3 w-3" />
                                {c.analysis.documentTitle?.slice(0, 30) ?? t("تحليل", "Analysis")}
                              </span>
                            )}
                            {c.payment && (
                              <span className="inline-flex items-center gap-1">
                                <CreditCard className="h-3 w-3" />
                                {c.payment.status === "PAID"
                                  ? `${(c.payment.amount / 100).toFixed(0)} ${t("درهم مدفوعة", "AED paid")}`
                                  : t("بانتظار الدفع", "Payment pending")}
                              </span>
                            )}
                            {c.completedAt && (
                              <span>
                                {t("اكتملت", "Completed")} {formatDate(c.completedAt)}
                              </span>
                            )}
                            {c.roundNumber > 1 && (
                              <span>{t("الجولة", "Round")} {c.roundNumber}</span>
                            )}
                          </div>
                        </div>

                        <ArrowIcon className="h-4 w-4 shrink-0 text-ink-400" />
                      </div>
                    </CardBody>
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
