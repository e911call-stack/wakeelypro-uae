import Link from "next/link";
import {cookies} from "next/headers";
import { requireVerifiedLawyerPage } from "@/lib/session-server";
import {prisma} from "@/lib/db";
import {AdminFilterBar, FilterSelect, SearchInput} from "@/components/admin/filter-bar";
import {AdminPagination} from "@/components/admin/pagination";
import {Card, CardBody} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {MessageSquare, ArrowRight, ArrowLeft, Clock, Eye} from "lucide-react";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 20;

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AttorneyQuestionsPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const { lawyerId } = await requireVerifiedLawyerPage();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const sp = await searchParams;
  const page = Math.max(parseInt((sp.page as string) ?? "1", 10) || 1, 1);
  const search = (sp.search as string) ?? "";
  const status = (sp.status as string) ?? "open_for_answers";

  // Get attorney's specialties for matching
  const _profile = await prisma.lawyerProfile.findUnique({ where: { id: lawyerId }, select: { specialties: true } });

  const where: Record<string, unknown> = { visibility: "public_q" };
  if (status === "open_for_answers") where.status = "open_for_answers";
  else if (status === "answered") where.status = "answered";
  else if (status === "all") {}
  if (search) where.OR = [{ title: { contains: search, mode: "insensitive" } }, { originalQuestion: { contains: search, mode: "insensitive" } }];

  const [rows, total] = await Promise.all([
    prisma.legalQuestion.findMany({ where, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE, orderBy: { createdAt: "desc" },
      select: { id: true, slug: true, title: true, originalQuestion: true, status: true, city: true, urgency: true, viewCount: true, answerCount: true, createdAt: true, practiceArea: { select: { nameAr: true, nameEn: true } } },
    }),
    prisma.legalQuestion.count({ where }),
  ]);

  // Check which questions the attorney has already answered
  const questionIds = rows.map((r) => r.id);
  const myAnswers = questionIds.length > 0 ? await prisma.legalAnswer.findMany({ where: { lawyerId, questionId: { in: questionIds } }, select: { questionId: true } }) : [];
  const answeredSet = new Set(myAnswers.map((a) => a.questionId));

  const _ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><MessageSquare className="h-6 w-6" /></div>
        <div><h1 className="text-2xl font-extrabold text-ink-900">{t("الأسئلة القانونية", "Public Questions")}</h1><p className="text-sm text-ink-500">{t(`${total} سؤال`, `${total} questions`)}</p></div>
      </div>
      <AdminFilterBar>
        <SearchInput param="search" placeholder={t("بحث في الأسئلة…", "Search questions…")} className="flex-1 min-w-[240px]" />
        <FilterSelect param="status" label={t("الحالة", "Status")} options={[
          { label: t("بدون إجابة", "Unanswered"), value: "open_for_answers" },
          { label: t("تمت الإجابة", "Answered"), value: "answered" },
          { label: t("الكل", "All"), value: "all" },
        ]} />
      </AdminFilterBar>
      {rows.length === 0 ? (
        <Card><CardBody className="py-16 text-center"><MessageSquare className="mx-auto h-12 w-12 text-ink-300" /><p className="mt-4 text-sm font-medium text-ink-600">{search ? (isAr ? "لا نتائج" : "No results") : (isAr ? "لا أسئلة بعد." : "No questions yet.")}</p></CardBody></Card>
      ) : (
        <div className="space-y-3">
          {rows.map((q: any) => (
            <Card key={q.id} className="hover:border-brand-300">
              <CardBody className="flex items-start justify-between gap-4 py-4">
                <div className="min-w-0 flex-1">
                  <Link href={`/attorney/questions/${q.id}`} className="group">
                    <h3 className="truncate text-sm font-semibold text-ink-900 group-hover:text-brand-700">{q.title}</h3>
                    <p className="mt-1 truncate text-xs text-ink-500">{q.originalQuestion.slice(0, 120)}</p>
                  </Link>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {q.practiceArea && <Badge tone="info">{isAr ? q.practiceArea.nameAr : q.practiceArea.nameEn}</Badge>}
                    {q.city && <Badge tone="neutral">{q.city}</Badge>}
                    {q.urgency && <Badge tone={q.urgency === "high" ? "danger" : "warning"}>{q.urgency}</Badge>}
                    <span className="inline-flex items-center gap-1 text-xs text-ink-400"><Eye className="h-3 w-3" />{q.viewCount}</span>
                    <span className="inline-flex items-center gap-1 text-xs text-ink-400"><MessageSquare className="h-3 w-3" />{q.answerCount}</span>
                    <span className="inline-flex items-center gap-1 text-xs text-ink-400"><Clock className="h-3 w-3" />{q.createdAt.toLocaleDateString(isAr ? "ar-AE" : "en-US")}</span>
                  </div>
                </div>
                <div className="shrink-0">
                  {answeredSet.has(q.id) ? (
                    <Badge tone="success">{t("أجبت", "Answered")}</Badge>
                  ) : (
                    <Link href={`/attorney/questions/${q.id}`}><Button size="sm" variant="default">{t("أجب", "Answer")}</Button></Link>
                  )}
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}
      <AdminPagination page={page} totalPages={Math.ceil(total / PAGE_SIZE)} />
    </div>
  );
}
