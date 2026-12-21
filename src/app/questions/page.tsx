import Link from "next/link";
import type { Metadata } from "next";
import { Sparkles } from "lucide-react";
import { prisma } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import {
  QuestionsExplorer,
  type AreaOption,
  type QuestionListItem,
} from "@/components/qa/questions-explorer";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "أجوبة قانونية | WakeelyPro",
  description: "استكشف الأسئلة القانونية المطروحة من المستخدمين. الإجابات للتوعية القانونية العامة وليست استشارة قانونية.",
};

const LIST_CAP = 300;

function baseWhere(): Prisma.LegalQuestionWhereInput {
  return {
    visibility: "public_q",
    moderationStatus: { in: ["ok", "pending_review"] },
  };
}

async function loadData() {
  try {
    const [rows, areas] = await Promise.all([
      prisma.legalQuestion.findMany({
        where: baseWhere(),
        orderBy: { createdAt: "desc" },
        take: LIST_CAP,
        select: {
          id: true,
          slug: true,
          title: true,
          originalQuestion: true,
          status: true,
          urgency: true,
          country: true,
          city: true,
          answerCount: true,
          viewCount: true,
          helpfulCount: true,
          createdAt: true,
          practiceArea: {
            select: { id: true, slug: true, nameAr: true, nameEn: true },
          },
          jurisdiction: { select: { code: true, nameAr: true, nameEn: true } },
          user: { select: { name: true } },
          aiSummary: true,
        },
      }),
      prisma.practiceArea.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { nameAr: "asc" }],
        select: { id: true, slug: true, nameAr: true, nameEn: true },
      }),
    ]);
    const grouped = await prisma.legalQuestion.groupBy({
      by: ["practiceAreaId"],
      where: {
        visibility: "public_q",
        moderationStatus: { in: ["ok", "pending_review"] },
        practiceAreaId: { not: null },
      },
      _count: { _all: true },
    });
    const counts = new Map(grouped.map((g) => [g.practiceAreaId, g._count._all]));
    return {
      questions: rows.map(
        (r): QuestionListItem => ({
          ...r,
          originalQuestion: r.originalQuestion,
          urgency: r.urgency,
          country: r.country,
          city: r.city,
          practiceArea: r.practiceArea,
          jurisdiction: r.jurisdiction,
          user: r.user,
          aiSummary: r.aiSummary,
          createdAt: r.createdAt.toISOString(),
        }),
      ),
      areas: areas.map((a): AreaOption => ({ ...a, count: counts.get(a.id) ?? 0 })),
    };
  } catch {
    return { questions: [], areas: [] };
  }
}

interface PageProps {
  searchParams: Promise<{ practiceAreaId?: string; q?: string; page?: string }>;
}

export default async function QuestionsListPage({ searchParams }: PageProps) {
  const raw = await searchParams;
  const practiceAreaId = raw.practiceAreaId ?? undefined;
  const q = raw.q?.trim() || undefined;
  const page = Math.max(1, Math.min(Number(raw.page ?? "1") || 1, 9999));

  const { questions, areas } = await loadData();

  return (
    <div className="container-page py-8 lg:py-12">
      <div className="mx-auto max-w-5xl">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-ink-900 sm:text-3xl">أجوبة قانونية</h1>
            <p className="mt-1 text-sm text-ink-600">
              استكشف الأسئلة القانونية المطروحة. المحتوى للتوعية القانونية العامة وليس استشارة قانونية.
            </p>
          </div>
          <Link
            href="/questions/ask"
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            <Sparkles className="h-4 w-4" />
            اطرح سؤالك
          </Link>
        </div>

        <QuestionsExplorer
          initialQuestions={questions}
          initialTotal={questions.length}
          initialQ={q ?? ""}
          initialAreaId={practiceAreaId ?? null}
          initialPage={page}
          areas={areas}
        />
      </div>
    </div>
  );
}