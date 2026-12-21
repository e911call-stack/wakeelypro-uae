"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  AlarmClock,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  FileSignature,
  Gavel,
  Scale,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/utils";
import "./hero-slider.css";

/* ------------------------------------------------------------------ */
/* Hero slider — full-width Arabic RTL carousel concept.                */
/*                                                                     */
/* 4 slides: legal notifications → lawyer directory → legal tools →     */
/* Autoplay every 6500ms,                                      */
/* prev/next arrows, dot navigation, circular navigation, pause on      */
/* hover / keyboard focus, and full prefers-reduced-motion support.     */
/* ------------------------------------------------------------------ */

const AUTOPLAY_MS = 6500;

type Locale = "ar" | "en";
type L = { ar: string; en: string };

interface HeroCardData {
  href: string;
  icon: "gavel" | "clock" | "briefcase" | "wallet" | "scale" | "contract";
  tone: "rose" | "amber" | "sky" | "violet" | "emerald" | "teal";
  chip: L;
  title: L;
  desc: L;
  cta: L;
  featured?: boolean;
}

interface HeroSlideData {
  id: string;
  image: string;
  imageAlt: L;
  eyebrow: L;
  title: L;
  titleAccent?: L;
  subtitle?: L;
  cta?: L;
  ctaHref?: string;
  ctaSecondary?: { href: string; label: L };
  zoneHeading?: L;
  cards?: HeroCardData[];
  }

const BASE_SLIDES: HeroSlideData[] = [
  {
    id: "notifications",
    image: "/hero/legal-ai-collaboration.jpg",
    imageAlt: {
      ar: "محاميان يتعاونان على لوحة بيانات قانونية ذكية في مكتب حديث",
      en: "Two lawyers collaborating on a smart legal dashboard in a modern office",
    },
    eyebrow: {
      ar: "منصة معرفة ومساعدة قانونية في الإمارات",
      en: "UAE's legal knowledge & assistance platform",
    },
    title: { ar: "افهم حقوقك.", en: "Understand your rights." },
    titleAccent: {
      ar: "وتعامل مع القانون بثقة.",
      en: "Deal with the law with confidence.",
    },
    subtitle: {
      ar: "منصة قانونية ذكية للمحامين والمواطنين في الإمارات — تجمع المعرفة القانونية والأدوات الذكية والوصول إلى محامين مرخصين.",
      en: "A smart legal platform for lawyers and citizens in UAE — legal knowledge, smart tools, and access to licensed lawyers in one place.",
    },
    cta: { ar: "ابدأ الآن", en: "Get started" },
    ctaHref: "/questions/ask",
    ctaSecondary: {
      href: "/library",
      label: { ar: "أو استكشف المكتبة القانونية", en: "Or explore the Legal Library" },
    },
    zoneHeading: { ar: "ما الذي حدث معك؟", en: "What happened to you?" },
    cards: [
      {
        href: "/guides/received-court-or-enforcement-notice",
        icon: "gavel",
        tone: "rose",
        chip: { ar: "مهلة الرد تبدأ من التبليغ", en: "Reply deadline runs from service" },
        title: { ar: "وصلني تبليغ أو إنذار", en: "I received a court notice or warning" },
        desc: {
          ar: "لا تتجاهله ولا توقّع قبل الفهم — خطواتك الأولى والمواعيد والأدلة في دليل واحد",
          en: "Don't ignore it or sign before you understand — first steps, deadlines and evidence in one guide",
        },
        cta: { ar: "اقرأ ماذا تفعل أولاً", en: "Read what to do first" },
        featured: true,
      },
      {
        href: "/guides/received-court-or-enforcement-notice",
        icon: "clock",
        tone: "amber",
        chip: { ar: "عاجل — مواعيد قاطعة", en: "Urgent — strict deadlines" },
        title: {
          ar: "صدر ضدي حكم دون أن أعلم بالدعوى",
          en: "A judgment was issued against me without my knowledge",
        },
        desc: {
          ar: "كيف تعترض على الحكم الغيابي وتتحقق من مهلة الطعن في سند التبليغ",
          en: "How to object to a judgment in absentia and verify the appeal deadline in the notice",
        },
        cta: { ar: "اعرف طريق الاعتراض", en: "See the objection route" },
      },
    ],
  },
  {
    id: "lawyer-directory",
    image: "/hero/lawyers-reviewing.jpg",
    imageAlt: {
      ar: "محامون يراجعون مستنداً قانونياً",
      en: "Lawyers reviewing a legal document",
    },
    eyebrow: { ar: "دليل المحامين", en: "Lawyer directory" },
    title: { ar: "محامٍ مناسب", en: "The right lawyer" },
    titleAccent: { ar: "للقضية التي تهمك.", en: "for the case that matters to you." },
    subtitle: {
      ar: "ابحث حسب الاختصاص والمدينة، وتواصل مباشرةً مع المحامي الذي يناسب قضيتك — الدليل مجاني ويعرض المحامين دون ترتيب أو تقييم.",
      en: "Search by specialty and city, and contact directly the lawyer who fits your case — the directory is free and lists lawyers without ranking or rating.",
    },
    cta: { ar: "ابحث عن محامٍ", en: "Find a lawyer" },
    ctaHref: "/find-lawyer",
    ctaSecondary: {
      href: "/questions",
      label: { ar: "أو تصفح الأسئلة والأجوبة", en: "Or browse Questions & Answers" },
    },
    zoneHeading: { ar: "ما الذي حدث معك؟", en: "What happened to you?" },
    cards: [
      {
        href: "/guides/unpaid-wages-labor-complaint",
        icon: "briefcase",
        tone: "sky",
        chip: { ar: "عمل وعمال", en: "Labor" },
        title: {
          ar: "صاحب العمل لم يدفع راتبي أو فصلني",
          en: "My employer didn't pay me or terminated me",
        },
        desc: {
          ar: "حقوقك ومستحقاتك، وردّك على أي إنذار أو قرار فصل — خطوة بخطوة",
          en: "Your rights and dues, and how to reply to any warning or dismissal — step by step",
        },
        cta: { ar: "اقرأ خطوات المطالبة بحقّك", en: "Read how to claim your rights" },
        featured: true,
      },
      {
        href: "/guides/returned-cheque-claim",
        icon: "wallet",
        tone: "violet",
        chip: { ar: "ديون ومطالبات", en: "Debts & claims" },
        title: {
          ar: "عندي شيك مرتجع أو مطالبة مالية لم أسددها",
          en: "A cheque bounced or I face a money claim",
        },
        desc: {
          ar: "رتّب خطة دفع مكتوبة قبل أن يتحول التأخير إلى تنفيذ وحجز",
          en: "Arrange a written payment plan before delay turns into enforcement and attachment",
        },
        cta: { ar: "رتّب خطتك", en: "Arrange your plan" },
      },
    ],
  },
  {
    id: "legal-tools",
    image: "/hero/legal-tools.jpg",
    imageAlt: {
      ar: "عقد قانوني وميزان العدالة",
      en: "Legal contract and scales of justice",
    },
    eyebrow: { ar: "أدوات قانونية ذكية", en: "Smart legal tools" },
    title: { ar: "حوّل سؤالك", en: "Turn your question" },
    titleAccent: { ar: "إلى خطوة عملية واضحة.", en: "into a clear practical step." },
    subtitle: {
      ar: "مولّد عقود، وتحليل وثائق، ومكتبة قانونية مبنية على القانون الإماراتي ومصادره الرسمية.",
      en: "Contract generator, document analysis, and a legal library grounded in UAE law and its official sources.",
    },
    cta: { ar: "جرّب مولّد العقود", en: "Try the contract generator" },
    ctaHref: "/contracts",
    ctaSecondary: {
      href: "/intake",
      label: { ar: "أو حلّل وثيقة لديك", en: "Or analyze a document" },
    },
    zoneHeading: { ar: "ما الذي حدث معك؟", en: "What happened to you?" },
    cards: [
      {
        href: "/find-lawyer",
        icon: "scale",
        tone: "emerald",
        chip: { ar: "محامون إماراتيون مرخصون", en: "Licensed UAE lawyers" },
        title: { ar: "أريد محامياً بجانبي", en: "I want a lawyer by my side" },
        desc: {
          ar: "ابحث حسب الاختصاص والمدينة وتواصل مباشرة عند الحاجة لمساعدة مهنية",
          en: "Search by specialty and city and connect directly when you need professional help",
        },
        cta: { ar: "ابحث عن محامٍ", en: "Find a lawyer" },
        featured: true,
      },
      {
        href: "/intake",
        icon: "contract",
        tone: "teal",
        chip: { ar: "عقود واتفاقات", en: "Contracts & agreements" },
        title: {
          ar: "أحتاج مراجعة عقد قبل التوقيع",
          en: "I need a contract reviewed before signing",
        },
        desc: {
          ar: "افهم الشروط والمخاطر قبل التوقيع — حلّل وثيقة لديك أو أنشئ عقداً بمعايير واضحة",
          en: "Understand terms and risks before signing — analyze a document or generate a contract with clear terms",
        },
        cta: { ar: "راجع قبل التوقيع", en: "Review before signing" },
      },
    ],
  },
];


const CARD_ICONS = {
  gavel: Gavel,
  clock: AlarmClock,
  briefcase: Briefcase,
  wallet: Wallet,
  scale: Scale,
  contract: FileSignature,
} as const;

export function HeroSlider({ locale }: { locale: Locale }) {
  const isAr = locale === "ar";
  const dir = isAr ? "rtl" : "ltr";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const L = (x: L) => (isAr ? x.ar : x.en);

  const slides = BASE_SLIDES;

  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const shellRef = useRef<HTMLElement | null>(null);

  /* Reduced motion: autoplay is disabled entirely. */
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);

  /* Autoplay every 6500ms — circular navigation. */
  useEffect(() => {
    if (paused || reducedMotion) return;
    const id = window.setInterval(
      () => setIndex((i) => (i + 1) % slides.length),
      AUTOPLAY_MS,
    );
    return () => window.clearInterval(id);
  }, [paused, reducedMotion, slides.length]);

  const goTo = (i: number) =>
    setIndex(((i % slides.length) + slides.length) % slides.length);
  const next = () => goTo(index + 1);
  const prev = () => goTo(index - 1);

  /* Keyboard navigation — arrows follow the reading direction. */
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const forwardKey = isAr ? "ArrowLeft" : "ArrowRight";
    if (e.key === forwardKey) {
      next();
    } else {
      prev();
    }
  };

  const ForwardIcon = isAr ? ArrowLeft : ArrowRight;
  const ChevronForward = isAr ? ChevronLeft : ChevronRight;
  const ChevronBack = isAr ? ChevronRight : ChevronLeft;

  return (
    <section
      ref={shellRef}
      className="hero-slider-shell"
      dir={dir}
      role="region"
      aria-roledescription="carousel"
      aria-label={t("شريط العرض الرئيسي", "Featured slides")}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={onKeyDown}
    >
      {slides.map((s, i) => {
        const isActive = i === index;
        const TitleTag = i === 0 ? "h1" : "h2";
        return (
          <div
            key={s.id}
            className={cn("hero-slide", isActive && "is-active")}
            aria-hidden={!isActive}
            aria-label={`${i + 1} ${t("من", "of")} ${slides.length}`}
            inert={!isActive}
          >
            {/* Full-bleed background image */}
            <div className="hero-visual">
              <Image
                src={s.image}
                alt={L(s.imageAlt)}
                fill
                sizes="100vw"
                priority={i === 0}
              />
            </div>

            {/* RTL content panel (58% width) with cloudy gradient */}
            <div className="hero-slide-content">
              <span className="hero-eyebrow">
                <i aria-hidden="true" />
                {L(s.eyebrow)}
              </span>

              <TitleTag className="hero-title">
                {L(s.title)}{" "}
                {s.titleAccent ? <em>{L(s.titleAccent)}</em> : null}
              </TitleTag>

              {s.subtitle ? <p className="hero-subtitle">{L(s.subtitle)}</p> : null}

              {s.cta && s.ctaHref ? (
                <div className="hero-cta-row">
                  <Link href={s.ctaHref} className="hero-btn">
                    {L(s.cta)}
                    <ForwardIcon aria-hidden="true" />
                  </Link>
                  {s.ctaSecondary ? (
                    <Link href={s.ctaSecondary.href} className="hero-link">
                      {L(s.ctaSecondary.label)}
                    </Link>
                  ) : null}
                </div>
              ) : null}

              {/* Dedicated lower area: question heading + cards */}
              {s.zoneHeading && s.cards && s.cards.length > 0 ? (
                <div className="hero-case-zone">
                  <h3 className="hero-case-heading">{L(s.zoneHeading)}</h3>
                  <div className="hero-case-grid">
                    {s.cards?.map((c) => {
                      const Icon = CARD_ICONS[c.icon];
                      return (
                        <Link
                          key={c.href}
                          href={c.href}
                          className={cn("hero-case-card", c.featured && "active")}
                        >
                          <span className={cn("hero-case-icon", `tone-${c.tone}`)}>
                            <Icon aria-hidden="true" />
                          </span>
                          <span className="hero-case-copy">
                            <span className="hero-case-title-row">
                              <strong>{L(c.title)}</strong>
                              <em className={cn("hero-case-chip", `chip-${c.tone}`)}>
                                {L(c.chip)}
                              </em>
                            </span>
                            <small>{L(c.desc)}</small>
                            <b className="hero-case-action">
                              {L(c.cta)}
                              <ForwardIcon aria-hidden="true" />
                            </b>
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        );
      })}

      {/* Previous / next arrows */}
      <div className="hero-slider-arrows">
        <button
          type="button"
          className="hero-arrow"
          onClick={prev}
          aria-label={t("الشريحة السابقة", "Previous slide")}
          aria-controls="hero-slide-region"
        >
          <ChevronBack aria-hidden="true" />
        </button>
        <button
          type="button"
          className="hero-arrow"
          onClick={next}
          aria-label={t("الشريحة التالية", "Next slide")}
          aria-controls="hero-slide-region"
        >
          <ChevronForward aria-hidden="true" />
        </button>
      </div>

      {/* Indicator dots */}
      <div className="hero-slider-dots" role="tablist" aria-label={t("اختيار الشريحة", "Choose slide")}>
        {slides.map((s, i) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            className={cn("hero-dot", i === index && "is-active")}
            aria-selected={i === index}
            aria-label={`${t("الشريحة", "Slide")} ${i + 1} ${t("من", "of")} ${slides.length}`}
            onClick={() => goTo(i)}
          />
        ))}
      </div>
    </section>
  );
}
