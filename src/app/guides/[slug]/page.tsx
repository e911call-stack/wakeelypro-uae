import Link from "next/link";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  Scale,
  CheckCircle2,
  AlertTriangle,
  ListChecks,
  MessageSquare,
} from "lucide-react";
import { GUIDES, getGuideBySlug } from "@/lib/guides-data";
import type { Metadata } from "next";
import { GuideContent, SeverityBadge } from "@/components/guide-content";
import { GuideInfographic } from "@/components/guide-infographic";
import { LawBehind } from "@/components/library/law-behind";
import { getInfographicBySlug } from "@/lib/infographics";
import { getArticleBySlug } from "@/lib/learn-data";
import { LIBRARY_PAGES, findPage } from "@/lib/library";
import { topicByKey } from "@/lib/topics";

export async function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const guide = getGuideBySlug(slug);
  if (!guide) return {};
  return {
    title: `${guide.title.ar} | WakeelyPro`,
    description: guide.excerpt.ar,
    alternates: { canonical: `/guides/${slug}` },
  };
}

async function getLocale(): Promise<string> {
  try {
    const c = await cookies();
    return c.get("NEXT_LOCALE")?.value ?? "ar";
  } catch {
    return "ar";
  }
}

export default async function GuideDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const locale = await getLocale();
  const t = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const { slug } = await params;
  const guide = getGuideBySlug(slug);

  if (!guide) notFound();

  const page = findPage("guide", guide.slug);
  const topic = topicByKey(page?.topic ?? "other");
  const topicName = locale === "ar" ? topic.ar : topic.en;
  const visual = page?.visual ? getInfographicBySlug(page.visual) : undefined;
  const visualSrc = visual?.image ?? guide.infographic;
  const article = page?.article ? getArticleBySlug(page.article) : undefined;
  const relatedGuides = LIBRARY_PAGES.filter(
    (p) => p.kind === "guide" && p.topic === topic.key && p.slug !== guide.slug,
  ).flatMap((p) => GUIDES.filter((g) => g.slug === p.slug));

  return (
    <div className="container-page max-w-4xl py-10">
      {/* Breadcrumb */}
      <nav className="mb-6 flex items-center gap-2 text-xs text-ink-500">
        <Link href="/library" className="hover:text-brand-700">
          {t("الأدلة القانونية", "Legal Guides")}
        </Link>
        <ArrowLeft className="h-3 w-3 rtl:rotate-180" />
        <span className="text-ink-800">
          {topicName}
        </span>
      </nav>

      {/* Header */}
      <div className="mb-8">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <Badge tone="info">{topicName}</Badge>
          <SeverityBadge severity={guide.severity} />
          {guide.lawyerRequired && (
            <Badge tone="warning" icon={<AlertTriangle className="h-3 w-3" />}>
              {t("مراجعة محامٍ مطلوبة", "Lawyer review required")}
            </Badge>
          )}
        </div>
        <h1 className="text-2xl font-extrabold text-ink-900 sm:text-3xl">
          {locale === "ar" ? guide.title.ar : guide.title.en}
        </h1>
        <p className="mt-3 text-base leading-8 text-ink-600">
          {locale === "ar" ? guide.excerpt.ar : guide.excerpt.en}
        </p>
        {/* Tags */}
        <div className="mt-4 flex flex-wrap gap-1.5">
          {guide.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-md bg-ink-100 px-2 py-0.5 text-xs text-ink-600"
            >
              {tag}
            </span>
          ))}
        </div>
      </div>

      {/* Infographic — full width above the grid if available */}
      {visualSrc && (
        <div id="guide-infographic-anchor">
          <GuideInfographic
            src={visualSrc}
            alt={locale === "ar" ? guide.title.ar : guide.title.en}
            slug={guide.slug}
            locale={locale as "ar" | "en"}
          />
        </div>
      )}

      {/* Main content with sidebar */}
      <div className="grid gap-8 lg:grid-cols-[1fr_280px]">
        {/* Main column */}
        <div>
          <GuideContent blocks={guide.content} />

          {/* Outputs section */}
          <div className="mt-10 rounded-2xl border border-ink-200 bg-white p-6">
            <div className="mb-3 flex items-center gap-2 text-base font-bold text-ink-900">
              <ListChecks className="h-5 w-5 text-brand-600" />
              {t("ماذا تستطيع المنصة إعداده؟", "What can the platform prepare?")}
            </div>
            <ul className="grid gap-2 sm:grid-cols-2">
              {guide.outputs.map((output, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-ink-700">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                  {output}
                </li>
              ))}
            </ul>
          </div>

          {article && <LawBehind article={article} locale={locale as "ar" | "en"} />}

          <Link
            href={`/questions?topic=${topic.key}`}
            className="mt-6 flex items-center gap-2 rounded-2xl border border-ink-200 bg-white p-4 text-sm font-semibold text-brand-700 hover:border-brand-300"
          >
            <MessageSquare className="h-4 w-4" />
            {t("أسئلة وأجوبة حول", "Questions and answers about")} {topicName}
          </Link>

          {/* Referral reasons */}
          {guide.referralReasons.length > 0 && (
            <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50/50 p-6">
              <div className="mb-3 flex items-center gap-2 text-base font-bold text-amber-900">
                <ShieldCheck className="h-5 w-5" />
                {t("متى يجب التواصل مع محامٍ", "When to contact a lawyer")}
              </div>
              <ul className="space-y-1.5">
                {guide.referralReasons.map((reason, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-amber-900">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                    {reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Back to guides */}
          <div className="mt-8">
            <Link
              href="/library"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:text-brand-800"
            >
              <ArrowRight className="h-4 w-4" />
              {t("العودة إلى جميع الأدلة", "Back to all guides")}
            </Link>
          </div>
        </div>

        {/* Sidebar */}
        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          {/* Related guides */}
          {relatedGuides.length > 0 && (
            <Card>
              <CardBody className="p-4">
                <h3 className="mb-3 text-sm font-bold text-ink-900">
                  {t("أدلة ذات صلة", "Related guides")}
                </h3>
                <ul className="space-y-2">
                  {relatedGuides.slice(0, 4).map((rg) => (
                    <li key={rg.slug}>
                      <Link
                        href={`/guides/${rg.slug}`}
                        className="group flex items-start gap-2 rounded-lg p-1.5 transition-colors hover:bg-ink-50"
                      >
                        <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-ink-100 text-[10px] font-bold text-ink-500">
                          {relatedGuides.indexOf(rg) + 1}
                        </span>
                        <span className="text-xs leading-5 text-ink-700 group-hover:text-brand-700">
                          {locale === "ar" ? rg.title.ar : rg.title.en}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          )}

          {/* Need a lawyer CTA */}
          <Card className="border-brand-200 bg-gradient-to-br from-brand-50 to-white">
            <CardBody className="p-4 text-center">
              <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-brand-100 text-brand-700">
                <Scale className="h-6 w-6" />
              </div>
              <h3 className="text-sm font-bold text-ink-900">
                {t("تحتاج إلى محامٍ؟", "Need a lawyer?")}
              </h3>
              <p className="mt-1 text-xs leading-5 text-ink-600">
                {t(
                  "ابحث عن محامٍ متخصص في قضيتك.",
                  "Find a lawyer specialized in your case."
                )}
              </p>
              <Link
                href="/find-lawyer"
                className="mt-3 inline-flex w-full items-center justify-center rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-brand-700"
              >
                {t("ابحث عن محامٍ", "Find a lawyer")}
              </Link>
            </CardBody>
          </Card>

          {/* Analyze CTA */}
          <Card>
            <CardBody className="p-4 text-center">
              <h3 className="text-sm font-bold text-ink-900">
                {t("هل تريد تحليل حالتك؟", "Want to analyze your situation?")}
              </h3>
              <p className="mt-1 text-xs leading-5 text-ink-600">
                {t(
                  "استخدم التحليل الذكي لفهم موقفك القانوني.",
                  "Use AI analysis to understand your legal situation."
                )}
              </p>
              <Link
                href="/intake"
                className="mt-3 inline-flex w-full items-center justify-center rounded-xl border border-ink-200 bg-white px-4 py-2 text-xs font-semibold text-ink-700 shadow-sm transition-colors hover:bg-ink-50"
              >
                {t("حلّل حالتك", "Analyze")}
              </Link>
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
