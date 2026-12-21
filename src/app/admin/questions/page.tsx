import {prisma} from "@/lib/db";
import {requireRole} from "@/lib/session-server";
import {Card, CardBody} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {formatRelativeTime} from "@/lib/utils";
import Link from "next/link";
import {QuestionModerationActions} from "@/components/admin/question-moderation-actions";
import {questionModerationWhere} from "@/lib/admin/question-moderation-filter";
import {Flag} from "lucide-react";

export const dynamic = "force-dynamic";

async function getQuestions(status?: string) {
  try {
    const where = questionModerationWhere(status);
    return await prisma.legalQuestion.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        slug: true,
        title: true,
        originalQuestion: true,
        status: true,
        visibility: true,
        moderationStatus: true,
        answerCount: true,
        viewCount: true,
        helpfulCount: true,
        createdAt: true,
        practiceArea: { select: { slug: true, nameAr: true, nameEn: true } },
        jurisdiction: { select: { code: true, nameAr: true, nameEn: true } },
        user: { select: { id: true, name: true } },
      },
    });
  } catch {
    return [];
  }
}

const statusVariant = {
  ok: "success",
  pending_review: "warning",
  flagged: "danger",
  removed: "neutral",
} as const;

export default async function AdminQuestionsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireRole("ADMIN", "LAWYER");
  const { status } = await searchParams;
  const questions = await getQuestions(status);

  return (
    <div className="container-page py-8 lg:py-12">
      <div className="mx-auto max-w-5xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-ink-900">مراجعة الأسئلة القانونية</h1>
            <p className="text-sm text-ink-600">اعتمد، علّم، أو احذف الأسئلة العامة.</p>
          </div>
          <Link
            href="/admin"
            className="rounded-lg border border-ink-200 px-3 py-1.5 text-xs font-semibold text-ink-700 hover:bg-ink-50"
          >
            العودة إلى لوحة التحكم
          </Link>
        </div>

        <div className="mb-4 flex flex-wrap gap-2">
          {[
            { v: "", label: "الكل" },
            { v: "pending_review", label: "تحت المراجعة" },
            { v: "flagged", label: "تم التوصية بالحذف" },
            { v: "ok", label: "معتمد" },
            { v: "removed", label: "محذوف" },
          ].map((s) => (
            <Link
              key={s.v}
              href={`/admin/questions${s.v ? `?status=${s.v}` : ""}`}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${
                (status ?? "") === s.v
                  ? "border-brand-500 bg-brand-50 text-brand-700"
                  : "border-ink-200 bg-white text-ink-700 hover:bg-ink-50"
              }`}
            >
              {s.label}
            </Link>
          ))}
        </div>

        {questions.length === 0 ? (
          <Card>
            <CardBody>
              <div className="py-12 text-center">
                <Flag className="mx-auto h-12 w-12 text-ink-300" />
                <h2 className="mt-4 text-lg font-semibold text-ink-900">لا توجد أسئلة</h2>
                <p className="mt-1 text-sm text-ink-500">لا توجد أسئلة بهذه الحالة.</p>
              </div>
            </CardBody>
          </Card>
        ) : (
          <div className="space-y-3">
            {questions.map((q) => (
              <Card key={q.id}>
                <CardBody>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <Badge variant={statusVariant[q.moderationStatus as keyof typeof statusVariant] ?? "neutral"}>
                          {q.moderationStatus}
                        </Badge>
                        {q.practiceArea && <Badge variant="info">{q.practiceArea.nameAr}</Badge>}
                        {q.jurisdiction && <Badge variant="neutral">{q.jurisdiction.nameAr}</Badge>}
                        <span className="text-xs text-ink-500">
                          {q.user.name} · {formatRelativeTime(q.createdAt)} · {q.viewCount} مشاهدة · {q.answerCount} إجابة
                        </span>
                      </div>
                      <h3 className="font-semibold text-ink-900">
                        <Link href={`/questions/${q.slug}`} className="hover:text-brand-700">
                          {q.title}
                        </Link>
                      </h3>
                      <p className="mt-1 line-clamp-2 text-sm text-ink-600">{q.originalQuestion}</p>
                    </div>
                  </div>
                  <div className="mt-3 border-t border-ink-100 pt-3">
                    <QuestionModerationActions questionId={q.id} currentStatus={q.moderationStatus} />
                  </div>
                </CardBody>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
