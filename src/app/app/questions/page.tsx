import {cookies} from "next/headers";
import {requireSession} from "@/lib/session-server";
import {prisma} from "@/lib/db";
import {Card, CardBody} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {formatRelativeTime} from "@/lib/utils";
import Link from "next/link";
import {HelpCircle, Plus, MessageSquare, Lock, Globe, Sparkles, ArrowRight, ArrowLeft, Inbox, CheckCircle2, Clock, AlertCircle} from "lucide-react";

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
  draft: { ar: "مسودة", en: "Draft", tone: "neutral" },
  submitted: { ar: "مُرسلة", en: "Submitted", tone: "info" },
  ai_processing: { ar: "قيد المعالجة", en: "AI processing", tone: "warning" },
  awaiting_user_info: { ar: "بانتظار معلومات", en: "Awaiting info", tone: "warning" },
  open_for_answers: { ar: "مفتوحة للإجابات", en: "Open for answers", tone: "info" },
  answered: { ar: "تمت الإجابة", en: "Answered", tone: "success" },
  lawyer_contacted: { ar: "تواصل محامٍ", en: "Lawyer contacted", tone: "info" },
  resolved: { ar: "تم الحل", en: "Resolved", tone: "success" },
  closed: { ar: "مغلقة", en: "Closed", tone: "neutral" },
  moderated: { ar: "خاضعة للإشراف", en: "Moderated", tone: "warning" },
  rejected: { ar: "مرفوضة", en: "Rejected", tone: "danger" },
};

const visibilityLabels: Record<string, { ar: string; en: string; icon: typeof Globe }> = {
  public_q: { ar: "عام", en: "Public", icon: Globe },
  private_q: { ar: "خاص", en: "Private", icon: Lock },
  ai_only: { ar: "ذكاء اصطناعي فقط", en: "AI only", icon: Sparkles },
};

/**
 * My Questions — /app/questions
 *
 * Shows the user's own legal questions (both private and public) in one place.
 *
 * Per spec §24-27:
 *   - Separates answered / unanswered / drafts
 *   - Each question links to the detail page (/questions/[slug])
 *   - Users can see attorney answers to their public questions
 *   - CTA to ask a new question (/questions/ask)
 *
 * Security: all queries scoped by session.id (the question's userId).
 * Users never see other users' private questions.
 */
export default async function UserQuestionsPage() {
  const session = await requireSession();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  let questions: Array<{
    id: string;
    slug: string;
    title: string;
    status: string;
    visibility: string;
    moderationStatus: string;
    createdAt: Date;
    updatedAt: Date;
    aiSummary: string | null;
    _count: { answers: number };
  }> = [];
  try {
    questions = await prisma.legalQuestion.findMany({
      where: { userId: session.id },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true, slug: true, title: true, status: true,
        visibility: true, moderationStatus: true,
        createdAt: true, updatedAt: true, aiSummary: true,
        _count: { select: { answers: true } },
      },
    });
  } catch {
    // empty list
  }

  const answered = questions.filter((q) => q.status === "answered" || q._count.answers > 0);
  const unanswered = questions.filter((q) => q.status !== "answered" && q._count.answers === 0 && q.status !== "draft");
  const drafts = questions.filter((q) => q.status === "draft");

  const totalCount = questions.length;
  const publicCount = questions.filter((q) => q.visibility === "public_q").length;
  const privateCount = questions.filter((q) => q.visibility === "private_q").length;

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mx-auto max-w-4xl">
        {/* Header */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-ink-900 sm:text-3xl">
              {t("أسئلتي القانونية", "My Questions")}
            </h1>
            <p className="mt-1 text-sm text-ink-600">
              {t(
                "أسئلتك القانونية — خاصة وعامة — في مكان واحد.",
                "Your legal questions — private and public — in one place.",
              )}
            </p>
          </div>
          <Link href="/questions/ask">
            <Button icon={<Plus className="h-4 w-4" />}>
              {t("اطرح سؤالاً", "Ask a question")}
            </Button>
          </Link>
        </div>

        {/* Stats */}
        <div className="mb-6 grid gap-4 sm:grid-cols-4">
          <Card>
            <CardBody className="flex items-center gap-3 py-3">
              <div className="grid h-9 w-9 place-items-center rounded-lg bg-brand-100 text-brand-600">
                <HelpCircle className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xl font-extrabold text-ink-900">{totalCount}</div>
                <div className="text-xs text-ink-500">{t("إجمالي", "Total")}</div>
              </div>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="flex items-center gap-3 py-3">
              <div className="grid h-9 w-9 place-items-center rounded-lg bg-emerald-100 text-emerald-600">
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xl font-extrabold text-ink-900">{answered.length}</div>
                <div className="text-xs text-ink-500">{t("تمت الإجابة", "Answered")}</div>
              </div>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="flex items-center gap-3 py-3">
              <div className="grid h-9 w-9 place-items-center rounded-lg bg-blue-100 text-blue-600">
                <Globe className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xl font-extrabold text-ink-900">{publicCount}</div>
                <div className="text-xs text-ink-500">{t("عامة", "Public")}</div>
              </div>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="flex items-center gap-3 py-3">
              <div className="grid h-9 w-9 place-items-center rounded-lg bg-amber-100 text-amber-600">
                <Lock className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xl font-extrabold text-ink-900">{privateCount}</div>
                <div className="text-xs text-ink-500">{t("خاصة", "Private")}</div>
              </div>
            </CardBody>
          </Card>
        </div>

        {/* Questions list */}
        {questions.length === 0 ? (
          <Card>
            <CardBody className="py-12 text-center">
              <Inbox className="mx-auto h-12 w-12 text-ink-300" />
              <h2 className="mt-4 text-lg font-semibold text-ink-900">
                {t("لا توجد أسئلة بعد", "No questions yet")}
              </h2>
              <p className="mt-1 text-sm text-ink-500">
                {t(
                  "اطرح سؤالك القانوني الأول — خاصاً أو عاماً.",
                  "Ask your first legal question — private or public.",
                )}
              </p>
              <Link href="/questions/ask" className="mt-4 inline-block">
                <Button icon={<Plus className="h-4 w-4" />}>
                  {t("اطرح سؤالاً", "Ask a question")}
                </Button>
              </Link>
            </CardBody>
          </Card>
        ) : (
          <div className="space-y-6">
            {answered.length > 0 && (
              <div>
                <h2 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-ink-500">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  {t("تمت الإجابة", "Answered")} ({answered.length})
                </h2>
                <div className="space-y-2">
                  {answered.map((q) => (
                    <QuestionCard key={q.id} q={q} isAr={isAr} ArrowIcon={ArrowIcon} />
                  ))}
                </div>
              </div>
            )}

            {unanswered.length > 0 && (
              <div>
                <h2 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-ink-500">
                  <Clock className="h-4 w-4 text-amber-600" />
                  {t("بانتظار الإجابة", "Awaiting answer")} ({unanswered.length})
                </h2>
                <div className="space-y-2">
                  {unanswered.map((q) => (
                    <QuestionCard key={q.id} q={q} isAr={isAr} ArrowIcon={ArrowIcon} />
                  ))}
                </div>
              </div>
            )}

            {drafts.length > 0 && (
              <div>
                <h2 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-ink-500">
                  <Inbox className="h-4 w-4 text-ink-500" />
                  {t("مسودات", "Drafts")} ({drafts.length})
                </h2>
                <div className="space-y-2">
                  {drafts.map((q) => (
                    <QuestionCard key={q.id} q={q} isAr={isAr} ArrowIcon={ArrowIcon} />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function QuestionCard({
  q,
  isAr,
  ArrowIcon,
}: {
  q: {
    id: string;
    slug: string;
    title: string;
    status: string;
    visibility: string;
    moderationStatus: string;
    createdAt: Date;
    updatedAt: Date;
    aiSummary: string | null;
    _count: { answers: number };
  };
  isAr: boolean;
  ArrowIcon: typeof ArrowLeft;
}) {
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const status = statusLabels[q.status] ?? { ar: q.status, en: q.status, tone: "neutral" as const };
  const vis = visibilityLabels[q.visibility] ?? { ar: q.visibility, en: q.visibility, icon: HelpCircle };
  const VisIcon = vis.icon;
  const isModerated = q.moderationStatus !== "ok";

  return (
    <Link href={`/questions/${q.slug}`}>
      <Card className="cursor-pointer transition-shadow hover:shadow-md">
        <CardBody className="flex items-start gap-3 py-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-100 text-brand-700">
            <HelpCircle className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-ink-900">{q.title}</span>
              <Badge tone={status.tone}>{isAr ? status.ar : status.en}</Badge>
              <Badge tone="neutral" icon={<VisIcon className="h-3 w-3" />}>
                {isAr ? vis.ar : vis.en}
              </Badge>
              {q._count.answers > 0 && (
                <Badge tone="info" icon={<MessageSquare className="h-3 w-3" />}>
                  {q._count.answers} {t("إجابة", "answers")}
                </Badge>
              )}
              {isModerated && (
                <Badge tone="warning" icon={<AlertCircle className="h-3 w-3" />}>
                  {t("خاضعة للإشراف", "Moderated")}
                </Badge>
              )}
            </div>
            {q.aiSummary && (
              <p className="mt-1 line-clamp-2 text-xs text-ink-600">{q.aiSummary}</p>
            )}
            <div className="mt-1 text-xs text-ink-400">
              {formatRelativeTime(q.createdAt)}
              {q.updatedAt.getTime() !== q.createdAt.getTime() && (
                <span> · {t("آخر تحديث", "updated")} {formatRelativeTime(q.updatedAt)}</span>
              )}
            </div>
          </div>
          <ArrowIcon className="h-4 w-4 shrink-0 text-ink-400" />
        </CardBody>
      </Card>
    </Link>
  );
}
