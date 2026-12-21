import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { requireVerifiedLawyerPage } from "@/lib/session-server";
import { prisma } from "@/lib/db";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowRight, ArrowLeft, MessageSquare, Eye, Clock, FileText } from "lucide-react";
import { AnswerForm } from "./answer-form";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AttorneyQuestionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { lawyerId } = await requireVerifiedLawyerPage();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const { id } = await params;

  const [question, myAnswer] = await Promise.all([
    prisma.legalQuestion.findUnique({
      where: { id },
      select: { id: true, title: true, originalQuestion: true, status: true, city: true, urgency: true, viewCount: true, answerCount: true, createdAt: true, aiSummary: true, aiDisclaimer: true, practiceArea: { select: { nameAr: true, nameEn: true } } },
    }),
    prisma.legalAnswer.findFirst({ where: { lawyerId, questionId: id }, select: { id: true, body: true, helpfulVotes: true, isAccepted: true, createdAt: true } }),
  ]);
  if (!question) notFound();
  const BackIcon = isAr ? ArrowRight : ArrowLeft;

  // Fetch other answers on this question
  const otherAnswers = await prisma.legalAnswer.findMany({
    where: { questionId: id, lawyerId: { not: lawyerId } },
    select: { id: true, body: true, helpfulVotes: true, isAccepted: true, createdAt: true, lawyer: { select: { user: { select: { name: true } } } } },
    orderBy: [{ isAccepted: "desc" }, { helpfulVotes: "desc" }],
    take: 5,
  });

  return (
    <div className="container-page max-w-3xl py-8" dir={isAr ? "rtl" : "ltr"}>
      <a href="/attorney/questions" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900">
        <BackIcon className="h-3.5 w-3.5" />
        {t("العودة للأسئلة", "Back to Questions")}
      </a>

      <div className="mb-6">
        <div className="flex flex-wrap items-center gap-2">
          {question.practiceArea && <Badge tone="info">{isAr ? question.practiceArea.nameAr : question.practiceArea.nameEn}</Badge>}
          {question.city && <Badge tone="neutral">{question.city}</Badge>}
          {question.urgency && <Badge tone={question.urgency === "high" ? "danger" : "warning"}>{question.urgency}</Badge>}
          <Badge tone="neutral">{question.status}</Badge>
        </div>
        <h1 className="mt-3 text-xl font-extrabold text-ink-900">{question.title}</h1>
        <div className="mt-1 flex items-center gap-3 text-xs text-ink-400">
          <span className="inline-flex items-center gap-1"><Eye className="h-3 w-3" />{question.viewCount}</span>
          <span className="inline-flex items-center gap-1"><MessageSquare className="h-3 w-3" />{question.answerCount}</span>
          <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" />{question.createdAt.toLocaleDateString(isAr ? "ar-AE" : "en-US")}</span>
        </div>
      </div>

      <Card className="mb-6"><CardHeader title={t("السؤال", "Question")} icon={<FileText className="h-5 w-5" />} /><CardBody><p className="whitespace-pre-wrap text-sm leading-7 text-ink-800">{question.originalQuestion}</p></CardBody></Card>

      {question.aiSummary && (
        <Card className="mb-6 border-blue-200 bg-blue-50/30"><CardHeader title={t("ملخص الذكاء الاصطناعي", "AI Summary")} description={t("مُولّد تلقائياً — ليس استشارة قانونية", "Auto-generated — not legal advice")} /><CardBody><p className="text-sm leading-7 text-ink-700">{question.aiSummary}</p></CardBody></Card>
      )}

      {/* My answer (if exists) */}
      {myAnswer ? (
        <Card className="mb-6 border-emerald-200"><CardHeader title={t("إجابتك", "Your Answer")} icon={<MessageSquare className="h-5 w-5 text-emerald-600" />} /><CardBody>
          <p className="whitespace-pre-wrap text-sm leading-7 text-ink-800">{myAnswer.body}</p>
          <div className="mt-3 flex items-center gap-2 text-xs text-ink-400">
            <span>{t("تصويتات مفيدة", "Helpful votes")}: {myAnswer.helpfulVotes}</span>
            {myAnswer.isAccepted && <Badge tone="success">{t("مقبولة", "Accepted")}</Badge>}
            <span>{myAnswer.createdAt.toLocaleDateString(isAr ? "ar-AE" : "en-US")}</span>
          </div>
        </CardBody></Card>
      ) : (
        <Card className="mb-6"><CardHeader title={t("قدّم إجابتك", "Provide Your Answer")} icon={<MessageSquare className="h-5 w-5" />} /><CardBody><AnswerForm questionId={id} lawyerId={lawyerId} isAr={isAr} /></CardBody></Card>
      )}

      {/* Other answers */}
      {otherAnswers.length > 0 && (
        <Card><CardHeader title={t(`إجابات أخرى (${otherAnswers.length})`, `Other Answers (${otherAnswers.length})`)} /><CardBody>
          <ul className="space-y-3">{otherAnswers.map((a: any) => (
            <li key={a.id} className="border-b border-ink-100 pb-3 last:border-0">
              <div className="flex items-center justify-between"><span className="text-sm font-semibold text-ink-900">{a.lawyer?.user?.name ?? t("محامٍ", "Attorney")}</span>{a.isAccepted && <Badge tone="success">{t("مقبولة", "Accepted")}</Badge>}</div>
              <p className="mt-1 text-sm text-ink-700">{a.body.slice(0, 200)}{a.body.length > 200 ? "…" : ""}</p>
              <div className="mt-1 text-xs text-ink-400">{t("تصويتات", "Votes")}: {a.helpfulVotes} · {a.createdAt.toLocaleDateString(isAr ? "ar-AE" : "en-US")}</div>
            </li>
          ))}</ul>
        </CardBody></Card>
      )}
    </div>
  );
}
