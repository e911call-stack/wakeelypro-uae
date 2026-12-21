import {cookies} from "next/headers";
import { requireVerifiedLawyerPage } from "@/lib/session-server";
import {prisma} from "@/lib/db";
import {Card, CardBody} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {MessageSquare, ThumbsUp, CheckCircle2, Eye} from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AttorneyAnswersPage() {
  const { lawyerId } = await requireVerifiedLawyerPage();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const answers = await prisma.legalAnswer.findMany({
    where: { lawyerId },
    orderBy: { createdAt: "desc" },
    select: { id: true, body: true, helpfulVotes: true, isAccepted: true, createdAt: true,
      question: { select: { id: true, title: true, viewCount: true, slug: true } },
    },
    take: 50,
  });

  const totalVotes = answers.reduce((sum, a) => sum + a.helpfulVotes, 0);
  const acceptedCount = answers.filter((a) => a.isAccepted).length;
  const totalViews = answers.reduce((sum, a) => sum + (a.question?.viewCount ?? 0), 0);

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><MessageSquare className="h-6 w-6" /></div>
        <div><h1 className="text-2xl font-extrabold text-ink-900">{t("إجاباتي", "My Answers")}</h1><p className="text-sm text-ink-500">{t(`${answers.length} إجابة`, `${answers.length} answers`)}</p></div>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        <Card><CardBody className="py-4"><div className="text-2xl font-extrabold text-ink-900">{answers.length}</div><div className="text-xs text-ink-500">{t("إجابات", "Answers")}</div></CardBody></Card>
        <Card><CardBody className="py-4"><div className="text-2xl font-extrabold text-emerald-600">{totalVotes}</div><div className="text-xs text-ink-500">{t("تصويتات مفيدة", "Helpful votes")}</div></CardBody></Card>
        <Card><CardBody className="py-4"><div className="text-2xl font-extrabold text-brand-600">{acceptedCount}</div><div className="text-xs text-ink-500">{t("مقبولة", "Accepted")}</div></CardBody></Card>
        <Card><CardBody className="py-4"><div className="text-2xl font-extrabold text-blue-600">{totalViews}</div><div className="text-xs text-ink-500">{t("مشاهدات الأسئلة", "Question views")}</div></CardBody></Card>
      </div>

      {answers.length === 0 ? (
        <Card><CardBody className="py-16 text-center"><MessageSquare className="mx-auto h-12 w-12 text-ink-300" /><p className="mt-4 text-sm font-medium text-ink-600">{t("لم تنشر أي إجابة بعد.", "You haven't published any answers yet.")}</p></CardBody></Card>
      ) : (
        <div className="space-y-3">{answers.map((a: any) => (
          <Card key={a.id}><CardBody className="py-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <a href={`/questions/${a.question?.slug ?? a.question?.id}`} className="group text-sm font-semibold text-ink-900 hover:text-brand-700">{a.question?.title ?? "—"}</a>
                <p className="mt-1 truncate text-xs text-ink-500">{a.body.slice(0, 150)}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {a.isAccepted && <Badge tone="success" icon={<CheckCircle2 className="h-3 w-3" />}>{t("مقبولة", "Accepted")}</Badge>}
                <span className="inline-flex items-center gap-1 text-xs text-ink-400"><ThumbsUp className="h-3 w-3" />{a.helpfulVotes}</span>
                <span className="inline-flex items-center gap-1 text-xs text-ink-400"><Eye className="h-3 w-3" />{a.question?.viewCount ?? 0}</span>
              </div>
            </div>
          </CardBody></Card>
        ))}</div>
      )}
    </div>
  );
}
