import Link from "next/link";
import {notFound} from "next/navigation";
import {cookies} from "next/headers";
import {prisma} from "@/lib/db";
import {SITE_URL} from "@/lib/site-url";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {Alert} from "@/components/ui/alert";
import {Button} from "@/components/ui/button";
import {LawyerAvatar as Avatar} from "@/components/lawyer-avatar";
import {MessageSquare, Eye, ArrowRight, Sparkles, CheckCircle2, AlertTriangle, Gavel, MapPin, Clock, BookOpen, ExternalLink} from "lucide-react";
import {officialUrlFromValidationNotes} from "@/lib/legal/qa-editorial";
import {formatRelativeTime} from "@/lib/utils";
import {incrementQuestionViews, buildQuestionJsonLd, safeJsonForScript} from "@/lib/legal/qa";
import {QuestionAnswerForm} from "@/components/question-answer-form";
import {QuestionVoteButton} from "@/components/question-vote-button";
import {LAWYER_ANSWERS_ENABLED} from "@/lib/compliance-flags";
import {AnswerVoteButton} from "@/components/answer-vote-button";
import {ReportButton} from "@/components/report-button";
import type {Metadata} from "next";

export const dynamic = "force-dynamic";

type AnswerCitationItem = {
  id: string;
  proposition: string;
  excerpt: string | null;
  validationNotes: string | null;
  sourceVersion: string | null;
};

function AnswerCitations({citations}: {citations: AnswerCitationItem[]}) {
  if (citations.length === 0) return null;
  return (
    <div className="mt-4 rounded-lg border border-ink-200 bg-ink-50/60 p-3">
      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-ink-800">
        <BookOpen className="h-3.5 w-3.5 text-brand-600" />
        المصادر والمراجع القانونية ({citations.length})
      </div>
      <ol className="space-y-2 text-xs">
        {citations.map((c, i) => {
          const url = officialUrlFromValidationNotes(c.validationNotes);
          return (
            <li key={c.id} className="rounded border border-ink-100 bg-white px-2.5 py-2">
              <div className="font-medium text-ink-900">
                {i + 1}. {c.proposition}
              </div>
              {c.excerpt && <p className="mt-1 leading-relaxed text-ink-600">{c.excerpt}</p>}
              {url && (
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-flex items-center gap-1 text-brand-700 hover:underline"
                >
                  <ExternalLink className="h-3 w-3" />
                  النص الرسمي على بوابة التشريعات الاتحادية
                </a>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

interface PageProps {
  params: Promise<{ slug: string }>;
}

async function getQuestion(slug: string) {
  try {
    // Filter by visibility + moderation status — previously the page did
    // findUnique({ where: { slug } }) with NO filter, so anyone who guessed
    // a slug could read "private_q" / "ai_only" questions. The list page
    // and API already filter; this page was the gap.
    return await prisma.legalQuestion.findFirst({
      where: {
        slug,
        visibility: "public_q",
        moderationStatus: { in: ["ok", "pending_review"] },
      },
      include: {
        practiceArea: true,
        jurisdiction: true,
        user: { select: { id: true, name: true } },
        answers: {
          orderBy: { isAccepted: "desc" },
          include: {
            lawyer: {
              include: {
                user: { select: { name: true } },
                lawyerReputation: { select: { score: true, responseRate: true } },
              },
            },
            citations: { orderBy: { createdAt: "asc" } },
          },
        },
      },
    });
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const q = await getQuestion(slug);
  if (!q) return { title: "سؤال غير موجود" };
  // Always prefer the normalized (PII-redacted) question text for SEO/OG.
  // The original question may contain phone numbers, names, addresses that
  // must never be indexed by search engines.
  const safeDescription = q.seoDescription ?? (q.normalizedQuestion ?? q.originalQuestion).slice(0, 155);
  const url = `${SITE_URL}/questions/${q.slug}`;
  return {
    title: q.seoTitle ?? q.title,
    description: safeDescription,
    alternates: { canonical: q.canonicalUrl ?? url },
    openGraph: {
      title: q.seoTitle ?? q.title,
      description: safeDescription,
      type: "article",
      url,
      siteName: "WakeelyPro",
      locale: "ar_AE",
    },
    twitter: {
      card: "summary_large_image",
      title: q.seoTitle ?? q.title,
      description: safeDescription,
    },
    robots: { index: true, follow: true },
  };
}

export default async function QuestionDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const question = await getQuestion(slug);
  if (!question) notFound();

  void incrementQuestionViews(question.id);

  // Resolve locale for bilingual rendering (M2.3 added bilingual CTAs)
  let locale = "ar";
  try {
    const c = await cookies();
    locale = c.get("NEXT_LOCALE")?.value ?? "ar";
  } catch {
    // ignore — default to Arabic
  }

  // Compliance: lawyer-authored answers are hidden unless explicitly re-enabled.
  const visibleAnswers = question.answers.filter((a) => LAWYER_ANSWERS_ENABLED || !a.lawyer);

    const jsonLd = buildQuestionJsonLd({
    title: question.title,
    // Use the normalized (PII-redacted) question text for JSON-LD structured
    // data - the raw originalQuestion may contain PII that would be indexed
    // by search engines via the QAPage schema.
    body: question.normalizedQuestion ?? question.originalQuestion,
    slug: question.slug,
    answers: visibleAnswers.map((a) => ({
      body: a.body,
      authorName: a.lawyer?.user?.name ?? (a.answerType === "editorial" ? "WakeelyPro Legal Editorial" : "WakeelyPro AI"),
      upvoteCount: a.helpfulVotes,
      dateCreated: a.createdAt.toISOString(),
    })),
    siteUrl: SITE_URL,
    dateCreated: question.createdAt.toISOString(),
    dateModified: question.updatedAt.toISOString(),
    language: "ar",
  });

  return (
    <div className="container-page py-8 lg:py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonForScript(jsonLd) }} />
      <div className="mx-auto max-w-4xl">
        <Link href="/questions" className="mb-4 inline-flex items-center gap-1 text-sm text-ink-600 hover:text-ink-900">
          <ArrowRight className="h-4 w-4" />
          العودة إلى كل الأسئلة
        </Link>

        <Card>
          <CardBody>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              {question.practiceArea && <Badge variant="info">{question.practiceArea.nameAr}</Badge>}
              {question.jurisdiction && (
                <Badge variant="neutral">
                  <MapPin className="h-3 w-3" />
                  {question.jurisdiction.nameAr}
                </Badge>
              )}
              {question.urgency === "high" && (
                <Badge variant="danger">
                  <AlertTriangle className="h-3 w-3" />
                  عاجل
                </Badge>
              )}
              <span className="text-xs text-ink-500">
                <Clock className="inline h-3 w-3" /> {formatRelativeTime(question.createdAt)}
              </span>
            </div>
            <h1 className="text-2xl font-bold text-ink-900 sm:text-3xl">{question.title}</h1>
            <p className="mt-3 whitespace-pre-wrap text-ink-700 leading-relaxed">
              {question.normalizedQuestion ?? question.originalQuestion}
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-ink-500">
              <span>بواسطة {question.user.name}</span>
              <span className="flex items-center gap-1">
                <Eye className="h-3 w-3" /> {question.viewCount} مشاهدة
              </span>
              <QuestionVoteButton questionId={question.id} helpfulCount={question.helpfulCount} />
              <ReportButton entityType="LegalQuestion" entityId={question.id} />
            </div>
          </CardBody>
        </Card>

        {question.aiExplanation && (
          <Card className="mt-4 border-r-4 border-r-brand-500">
            <CardHeader
              title="التحليل القانوني الذكي"
              description="معلومات عامة مولّدة آلياً — ليست استشارة قانونية."
              icon={<Sparkles className="h-4 w-4 text-brand-600" />}
            />
            <CardBody>
              <div className="prose prose-sm max-w-none whitespace-pre-wrap text-ink-800">{question.aiExplanation}</div>
              <Alert variant="warning" className="mt-3" title="إخلاء مسؤولية">
                {"هذه الإجابة مولّدة بالذكاء الاصطناعي لأغراض التوعية القانونية العامة، وليست استشارة قانونية ولا تُغني عن محامٍ مرخّص. قد تحتوي على أخطاء."}
              </Alert>
            </CardBody>
          </Card>
        )}

        <div className="mt-6">
          <h2 className="mb-3 text-lg font-semibold text-ink-900">
            <Gavel className="inline h-5 w-5 text-brand-600" /> الإجابات ({visibleAnswers.length})
          </h2>
          {visibleAnswers.length === 0 ? (
            <Card>
              <CardBody>
                <div className="py-8 text-center">
                  <MessageSquare className="mx-auto h-10 w-10 text-ink-300" />
                  <p className="mt-2 text-sm text-ink-600">لا توجد إجابات بعد.</p>
                </div>
              </CardBody>
            </Card>
          ) : (
            <div className="space-y-3">
              {visibleAnswers.map((a) => {
                // AI answers have lawyer=null (no lawyer profile attached).
                // Render them with a simplified card; lawyer answers get the full treatment.
                if (!a.lawyer) {
                  return (
                    <Card key={a.id}>
                      <CardBody>
                        <div className="mb-3 flex items-center gap-2">
                          {a.answerType === "editorial" ? (
                            <Badge variant="info" icon={<BookOpen className="h-3 w-3" />}>
                              إجابة تحريرية موثّقة
                            </Badge>
                          ) : (
                            <Badge variant="info" icon={<Sparkles className="h-3 w-3" />}>
                              إجابة AI
                            </Badge>
                          )}
                          {a.isAccepted && (
                            <Badge variant="success" icon={<CheckCircle2 className="h-3 w-3" />}>
                              الإجابة المقبولة
                            </Badge>
                          )}
                          <span className="text-xs text-ink-500">
                            {formatRelativeTime(a.createdAt)}
                          </span>
                        </div>
                        <div className="whitespace-pre-wrap text-sm text-ink-800 leading-relaxed">{a.body}</div>
                        {a.disclaimer && (
                          <Alert variant="info" className="mt-3">
                            {a.disclaimer}
                          </Alert>
                        )}
                        <AnswerCitations citations={a.citations} />
                        <div className="mt-3 flex items-center gap-3 text-xs">
                          <AnswerVoteButton answerId={a.id} helpfulVotes={a.helpfulVotes} />
                          <ReportButton entityType="LegalAnswer" entityId={a.id} />
                        </div>
                      </CardBody>
                    </Card>
                  );
                }
                const lawyer = a.lawyer;
                return (
                  <Card key={a.id}>
                    <CardBody>
                      <div className="mb-3 flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <Avatar lawyer={lawyer} />
                          <div>
                            <div className="flex items-center gap-2">
                              <Link href={`/lawyers/${lawyer.id}`} className="font-semibold text-ink-900 hover:text-brand-700">
                                {lawyer.user.name}
                              </Link>
                              {lawyer.verified && (
                                <Badge variant="success" icon={<CheckCircle2 className="h-3 w-3" />}>
                                  محامٍ موثّق
                                </Badge>
                              )}
                              {a.isAccepted && (
                                <Badge variant="info" icon={<CheckCircle2 className="h-3 w-3" />}>
                                  الإجابة المقبولة
                                </Badge>
                              )}
                            </div>
                            <div className="mt-0.5 text-xs text-ink-500">
                              {lawyer.cities.join("، ")}
                              · {formatRelativeTime(a.createdAt)}
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className="whitespace-pre-wrap text-sm text-ink-800 leading-relaxed">{a.body}</div>
                      {a.disclaimer && (
                        <Alert variant="info" className="mt-3">
                          {a.disclaimer}
                        </Alert>
                      )}
                      <AnswerCitations citations={a.citations} />
                      <div className="mt-3 flex items-center gap-3 text-xs">
                        <AnswerVoteButton answerId={a.id} helpfulVotes={a.helpfulVotes} />
                        <ReportButton entityType="LegalAnswer" entityId={a.id} />
                      </div>
                    </CardBody>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        {LAWYER_ANSWERS_ENABLED && <QuestionAnswerForm questionId={question.id} />}

        {/* M2.3: Start a legal service CTA */}
        <Card className="mt-6 border-r-4 border-r-brand-500">
          <CardBody>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-semibold text-ink-900">
                  {locale === "ar" ? "هل تحتاج إلى إجراء قانوني محدد؟" : "Need a specific legal procedure?"}
                </h3>
                <p className="mt-1 text-sm text-ink-600">
                  {locale === "ar"
                    ? "تصفّح خدماتنا القانونية — صياغة وكالات، مراجعة عقود، صياغة إيجار."
                    : "Browse our legal services — POA drafting, contract review, lease drafting."}
                </p>
              </div>
              <Link href="/services">
                <Button icon={<Sparkles className="h-4 w-4" />}>
                  {locale === "ar" ? "تصفّح الخدمات" : "Browse services"}
                </Button>
              </Link>
            </div>
          </CardBody>
        </Card>

        <Card className="mt-6 bg-gradient-to-br from-brand-50 to-accent-50">
          <CardBody>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-semibold text-ink-900">دليل المحامين المرخصين</h3>
                <p className="mt-1 text-sm text-ink-600">الدليل مجاني ويعرض المحامين دون ترتيب أو تقييم أو توصية، والاختيار والتواصل مسؤولية المستخدم.</p>
              </div>
              <Link href="/lawyers">
                <Button icon={<Gavel className="h-4 w-4" />}>تصفّح دليل المحامين المرخصين</Button>
              </Link>
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
