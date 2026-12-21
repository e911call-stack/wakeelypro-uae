import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { FaqExplorer } from "@/components/faq-explorer";
import {
  BookOpen,
  MessageSquare,
  Scale,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Shield,
  Lock,
  GavelIcon,
  Sparkles,
  Plane,
  FileSignature,
  ScanLine,
  ShieldCheck,
  FileCheck,
} from "lucide-react";
import { dictionaries, type Locale, type Dictionary } from "@/lib/i18n";
import { ScrollReveal } from "@/components/scroll-reveal";
import { HeroSlider } from "@/components/hero-slider";
import { prisma } from "@/lib/db";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

type Home = Dictionary["home"];

export default async function HomePage() {
  const cookieStore = await cookies();
  const cookieLocale = cookieStore.get("NEXT_LOCALE")?.value;
  const locale: Locale = cookieLocale === "en" ? "en" : "ar";
  // `dictionaries` is declared `as const`, so the ar and en branches are
  // unrelated literal types. Cast to the shared `Dictionary` (ar) shape —
  // the same approach used by src/lib/locale-provider.tsx for `useLocale().t`.
  const t = dictionaries[locale] as Dictionary;
  const h = t.home;
  const dir = locale === "ar" ? "rtl" : "ltr";
  // Forward-pointing arrow for the current reading direction:
  // RTL reads right-to-left so "continue" points left; LTR points right.
  const ForwardIcon = dir === "rtl" ? ArrowLeft : ArrowRight;

  // Popular legal topics (real practice areas, DB-backed; strip hides
  // gracefully if unavailable).
  const topics = await prisma.practiceArea
    .findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { nameAr: "asc" }],
      take: 8,
      select: { id: true, nameAr: true, nameEn: true },
    })
    .catch(() => []);

  return (
    <>
      <HeroSlider locale={locale} />
      <TopicsStrip topics={topics} locale={locale} />
      <HowItWorksSection h={h} />
      <FeatureCardsSection h={h} ForwardIcon={ForwardIcon} />
      <TrustSection h={h} locale={locale} />
      <FaqSection h={h} locale={locale} />
      <FinalCtaSection h={h} locale={locale} ForwardIcon={ForwardIcon} />
    </>
  );
}


/* ------------------------------------------------------------------ */
/* Popular legal topics — real practice areas into filtered Q&A        */
/* ------------------------------------------------------------------ */

function TopicsStrip({
  topics,
  locale,
}: {
  topics: Array<{ id: string; nameAr: string; nameEn: string }>;
  locale: Locale;
}) {
  if (!topics.length) return null;
  return (
    <section className="border-b border-ink-100 bg-white py-6">
      <div className="container-page">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold text-ink-900">
            {locale === "ar" ? "مواضيع يبحث عنها الناس:" : "Popular topics:"}
          </span>
          {topics.map((t) => (
            <Link
              key={t.id}
              href={`/questions?practiceAreaId=${t.id}`}
              className="rounded-full border border-ink-200 bg-ink-50/60 px-3.5 py-1.5 text-sm font-medium text-ink-700 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
            >
              {locale === "ar" ? t.nameAr : t.nameEn}
            </Link>
          ))}
          <Link
            href="/questions"
            className="text-sm font-semibold text-brand-600 underline-offset-4 hover:underline"
          >
            {locale === "ar" ? "كل الأسئلة" : "All questions"}
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* How it works — three steps                                          */
/* ------------------------------------------------------------------ */

function HowItWorksSection({ h }: { h: Home }) {
  const icons = [BookOpen, MessageSquare, FileCheck];
  // Each step links to the corresponding real product route.
  const stepHrefs = ["/lawyers", "/questions/ask", "/lawyers"];

  return (
    <section className="py-12 sm:py-16">
      <div className="container-page">
        <ScrollReveal>
          <div className="mx-auto max-w-4xl">
            <h2 className="text-start text-2xl font-extrabold tracking-tight text-ink-900 sm:text-3xl">
              {h.hiwTitle}
            </h2>
            <p className="mt-2 text-start text-base text-ink-600">{h.hiwSubtitle}</p>

            <div className="mt-6 grid overflow-hidden rounded-2xl border border-ink-200 bg-white md:grid-cols-3">
              {h.hiwSteps.map((s, i) => {
                const Icon = icons[i] ?? BookOpen;
                const href = stepHrefs[i] ?? "/lawyers";
                return (
                  <Link
                    key={i}
                    href={href}
                    className={`group flex items-center gap-4 p-5 transition-colors hover:bg-brand-50/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 ${
                      i > 0 ? "border-t border-ink-200 md:border-s md:border-t-0" : ""
                    }`}
                  >
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand-100 text-brand-700 transition-transform group-hover:scale-105">
                      <Icon className="h-6 w-6" />
                    </span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-2">
                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-600 text-xs font-bold text-white">
                          {i + 1}
                        </span>
                        <span className="text-base font-bold text-ink-900 group-hover:text-brand-700">
                          {s.title}
                        </span>
                      </span>
                      <span className="mt-1 block text-sm leading-6 text-ink-600">{s.desc}</span>
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Feature cards — product-surface grid                                */
/* ------------------------------------------------------------------ */

function FeatureCardsSection({
  h,
  ForwardIcon,
}: {
  h: Home;
  ForwardIcon: typeof ArrowLeft;
}) {
  // Icons follow the order of `h.features` (one entry per service card).
  const icons = [BookOpen, MessageSquare, GavelIcon, ScanLine, Plane, FileSignature];

  return (
    <section className="container-page py-12 sm:py-16">
      <ScrollReveal>
        <div className="mx-auto max-w-4xl">
          <h2 className="text-start text-2xl font-extrabold tracking-tight text-ink-900 sm:text-3xl">
            {h.featuresTitle}
          </h2>
          <p className="mt-2 text-start text-base text-ink-600">{h.featuresSubtitle}</p>
        </div>
      </ScrollReveal>

      <div className="mx-auto mt-6 grid max-w-4xl gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {h.features.map((f, i) => {
          const Icon = icons[i] ?? BookOpen;
          return (
            <ScrollReveal key={f.href} delay={(i % 3) * 100}>
              <Link
                href={f.href}
                className="group block h-full rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
              >
                <div className="flex h-full flex-col rounded-2xl border border-ink-200 bg-white p-5 transition-all duration-300 hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md">
                  <div className="flex items-center gap-3">
                    <Icon className="h-7 w-7 shrink-0 text-brand-600 transition-transform group-hover:scale-110" />
                    <h3 className="flex items-center gap-1 text-base font-bold text-ink-900 group-hover:text-brand-700">
                      {f.title}
                      <ForwardIcon className="h-4 w-4 text-ink-400 transition-transform group-hover:-translate-x-1 rtl:group-hover:translate-x-1" />
                    </h3>
                  </div>
                  <p className="mt-3 text-sm leading-7 text-ink-600">{f.desc}</p>
                </div>
              </Link>
            </ScrollReveal>
          );
        })}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Trust & transparency                                                */
/* ------------------------------------------------------------------ */

function TrustSection({ h, locale }: { h: Home; locale: Locale }) {
  const icons = [Scale, ShieldCheck, Lock, BookOpen, CheckCircle2, GavelIcon];
  return (
    <section className="relative overflow-hidden bg-ink-50/60 py-14 sm:py-20">
      <div className="absolute -top-20 -end-20 h-64 w-64 rounded-full bg-brand-400/8 blur-3xl" />
      <div className="absolute -bottom-20 -start-20 h-64 w-64 rounded-full bg-accent-400/8 blur-3xl" />

      <div className="container-page relative">
        <ScrollReveal>
          <div className="mx-auto max-w-2xl text-center">
            <Badge tone="info" icon={<ShieldCheck className="h-3.5 w-3.5" />}>
              {locale === "ar" ? "شفافية وثقة" : "Transparency & trust"}
            </Badge>
            <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-ink-900 sm:text-3xl">
              {h.trustTitle}
            </h2>
            <p className="mt-3 text-base text-ink-600">
              {locale === "ar"
                ? "إجابات مولّدة بالذكاء الاصطناعي لأغراض التوعية ومصادر قانونية مُسنَدة — ونوضح دائماً حدود كل خدمة."
                : "AI-generated answers for legal education backed by cited legal sources — and we always clarify each service's limits."}
            </p>
          </div>
        </ScrollReveal>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {h.trustWhyItems.map((item, i) => {
            const Icon = icons[i] ?? Scale;
            return (
              <ScrollReveal key={item.title} delay={(i % 3) * 120}>
                <Card className="h-full">
                  <CardBody className="flex items-start gap-4 p-6">
                    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-ink-900">{item.title}</h3>
                      <p className="mt-1.5 text-sm leading-7 text-ink-600">{item.desc}</p>
                    </div>
                  </CardBody>
                </Card>
              </ScrollReveal>
            );
          })}
        </div>

        {/* Transparency callout — links to the real legal pages */}
        <ScrollReveal delay={120}>
          <div className="mx-auto mt-10 max-w-3xl">
            <Card className="border-brand-200 bg-brand-50/50">
              <CardBody className="flex flex-col items-start gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-brand-700 ring-1 ring-brand-200">
                    <Shield className="h-5 w-5" />
                  </div>
                  <p className="text-sm leading-7 text-ink-700">
                    {locale === "ar"
                      ? "المنصة تقدّم معلومات قانونية توضيحية فقط وليست استشارة قانونية رسمية. اطّلع على الالتزامات الكاملة قبل الاستخدام."
                      : "The platform provides informational legal content only, not formal legal advice. Review the full commitments before use."}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 sm:shrink-0">
                  <Link href="/legal/disclaimer">
                    <Button size="sm" variant="outline">
                      {h.faqMoreLegal}
                    </Button>
                  </Link>
                  <Link href="/legal/privacy">
                    <Button size="sm" variant="ghost">
                      {h.faqMorePrivacy}
                    </Button>
                  </Link>
                </div>
              </CardBody>
            </Card>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* FAQ — factual platform questions                                    */
/* ------------------------------------------------------------------ */

function FaqSection({ h, locale }: { h: Home; locale: Locale }) {
  return (
    <section className="container-page py-14 sm:py-20">
      <ScrollReveal>
        <FaqExplorer h={h} locale={locale} />
      </ScrollReveal>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Final CTA                                                           */
/* ------------------------------------------------------------------ */

function FinalCtaSection({
  h,
  locale,
  ForwardIcon,
}: {
  h: Home;
  locale: Locale;
  ForwardIcon: typeof ArrowLeft;
}) {
  return (
    <section className="container-page py-14 sm:py-20">
      <ScrollReveal>
        <div className="relative overflow-hidden rounded-3xl bg-navy-gradient p-8 text-white sm:p-12">
          <div className="absolute -bottom-24 -end-24 h-72 w-72 rounded-full bg-accent-400/15 blur-3xl animate-float" />
          <div className="absolute -top-16 -start-16 h-56 w-56 rounded-full bg-accent-300/20 blur-3xl animate-float-delayed" />
          <div className="absolute left-1/2 top-1/2 h-40 w-40 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/5 blur-2xl animate-pulse-slow" />

          <div className="relative text-center">
            <Badge tone="success" className="bg-white/10 text-white ring-white/20">
              <Sparkles className="h-3.5 w-3.5" />
              {h.aiPhilosophyTitle}
            </Badge>
            <h2 className="mt-3 text-2xl font-extrabold leading-tight sm:text-3xl">
              {h.finalCtaTitle}
            </h2>
            <p className="mt-3 text-base leading-8 text-white/85">{h.finalCtaSubtitle}</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/questions/ask">
                <Button
                  size="lg"
                  className="bg-white text-brand-700 shadow-lg hover:bg-white/90"
                  iconEnd={<ForwardIcon className="h-4 w-4" />}
                >
                  {locale === "ar" ? "اسأل سؤالك القانوني الآن" : "Ask your legal question now"}
                </Button>
              </Link>
              <Link href="/library">
                <Button
                  size="lg"
                  variant="ghost"
                  className="border border-white/20 text-white hover:bg-white/10"
                >
                  {h.finalCtaLibrary}
                </Button>
              </Link>
              <Link href="/lawyers">
                <Button
                  size="lg"
                  variant="ghost"
                  className="border border-white/20 text-white hover:bg-white/10"
                >
                  {h.finalCtaLawyer}
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </ScrollReveal>
    </section>
  );
}
