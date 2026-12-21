import Link from "next/link";
import {
  AlarmClock,
  ArrowLeft,
  Briefcase,
  FileSignature,
  Gavel,
  MessageSquare,
  Scale,
  Wallet,
} from "lucide-react";
import { GUIDES } from "@/lib/guides-data";

/**
 * Hero intent picker (replaces the former fake AI document-scan mockup).
 * Cards use the visitor's own words, link to real guides/services, and
 * promise a concrete next step — the visual is the navigation.
 */
export function HeroSituations({ locale }: { locale: "ar" | "en" }) {
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const cards = [
    {
      href: "/guides/received-court-or-enforcement-notice",
      Icon: Gavel,
      tone: "bg-rose-50 text-rose-600 ring-rose-200",
      chip: t("مهلة الرد تبدأ من التبليغ", "Reply deadline runs from service"),
      chipTone: "bg-rose-50 text-rose-700 ring-rose-200",
      title: t("وصلني تبليغ أو إنذار", "I received a court notice or warning"),
      desc: t(
        "لا تتجاهله ولا توقّع قبل الفهم — خطواتك الأولى والمواعيد والأدلة في دليل واحد",
        "Don't ignore it or sign before you understand — first steps, deadlines and evidence in one guide",
      ),
      cta: t("اقرأ ماذا تفعل أولاً", "Read what to do first"),
      featured: true,
    },
    {
      href: "/guides/final-judgment-1200-without-service",
      Icon: AlarmClock,
      tone: "bg-amber-50 text-amber-600 ring-amber-200",
      chip: t("عاجل — مواعيد قاطعة", "Urgent — strict deadlines"),
      chipTone: "bg-amber-50 text-amber-700 ring-amber-200",
      title: t("صدر ضدي حكم دون أن أعلم بالدعوى", "A judgment was issued against me without my knowledge"),
      desc: t(
        "كيف تعترض، وتطلب إعادة المحاكمة خلال 30 يوماً، وتوقف التنفيذ صراحةً",
        "How to object, request a retrial within 30 days, and expressly stay enforcement",
      ),
      cta: t("اعرف طريق الاعتراض", "See the objection route"),
      featured: false,
    },
    {
      href: "/guides/forced-resignation-or-termination",
      Icon: Briefcase,
      tone: "bg-sky-50 text-sky-600 ring-sky-200",
      chip: t("عمل وعمال", "Labor"),
      chipTone: "bg-sky-50 text-sky-700 ring-sky-200",
      title: t("صاحب العمل لم يدفع راتبي أو فصلني", "My employer didn't pay me or terminated me"),
      desc: t(
        "حقوقك ومستحقاتك، وردّك على أي إنذار أو قرار فصل — خطوة بخطوة",
        "Your rights and dues, and how to reply to any warning or dismissal — step by step",
      ),
      cta: t("اقرأ خطوات المطالبة بحقّك", "Read how to claim your rights"),
      featured: false,
    },
    {
      href: "/guides/cannot-pay-debt-payment-plan",
      Icon: Wallet,
      tone: "bg-violet-50 text-violet-600 ring-violet-200",
      chip: t("ديون ومطالبات", "Debts & claims"),
      chipTone: "bg-violet-50 text-violet-700 ring-violet-200",
      title: t("عندي دين ولا أستطيع سداده في موعده", "I have a debt I can't pay on time"),
      desc: t(
        "رتّب خطة دفع مكتوبة قبل أن يتحول التأخير إلى تنفيذ وحجز",
        "Arrange a written payment plan before delay turns into enforcement and attachment",
      ),
      cta: t("رتّب خطتك", "Arrange your plan"),
      featured: false,
    },
    {
      href: "/find-lawyer",
      Icon: Scale,
      tone: "bg-emerald-50 text-emerald-600 ring-emerald-200",
      chip: t("محامون إماراتيون مرخصون", "Licensed UAE lawyers"),
      chipTone: "bg-emerald-50 text-emerald-700 ring-emerald-200",
      title: t("أريد محامياً بجانبي", "I want a lawyer by my side"),
      desc: t(
        "ابحث حسب الاختصاص والمدينة وتواصل مباشرة عند الحاجة لمساعدة مهنية",
        "Search by specialty and city and connect directly when you need professional help",
      ),
      cta: t("ابحث عن محامٍ", "Find a lawyer"),
      featured: false,
    },
  ];

  return (
    <div className="relative w-full max-w-md sm:max-w-lg lg:max-w-none">
      {/* Header */}
      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight text-ink-900 sm:text-2xl">
            {t("ما الذي حدث معك؟", "What happened to you?")}
          </h2>
          <p className="mt-1 text-sm text-ink-600">
            {t("اختر أقرب حالة لك — ونوصّلك لأول خطوة صحيحة", "Pick the closest situation — we'll take you to the right first step")}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-brand-600 px-3 py-1 text-xs font-bold text-white shadow-sm">
          {t(`${GUIDES.length} دليلاً خطوة بخطوة`, `${GUIDES.length} step-by-step guides`)}
        </span>
      </div>

      {/* Situation cards */}
      <div className="space-y-3">
        {cards.map((c, i) => (
          <Link
            key={c.href}
            href={c.href}
            className={`group flex items-center gap-3 rounded-2xl bg-white p-4 shadow-md transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 ${
              c.featured ? "border-2 border-rose-300" : "border border-ink-200"
            } opacity-0 animate-fade-in`}
            style={{ animationDelay: `${150 + i * 120}ms` }}
          >
            <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ring-1 ${c.tone}`}>
              <c.Icon className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-[15px] font-bold text-ink-900 group-hover:text-brand-700">
                  {c.title}
                </span>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${c.chipTone}`}>
                  {c.chip}
                </span>
              </span>
              <span className="mt-0.5 block text-[13px] leading-6 text-ink-600">
                {c.desc}
              </span>
              <span className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-brand-700">
                {c.cta}
                <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-1 rtl:group-hover:-translate-x-1 rtl:rotate-180" />
              </span>
            </span>
          </Link>
        ))}
      </div>

      {/* Ask a lawyer — dark action card */}
      <Link
        href="/questions/ask"
        className="group mt-3 flex items-center gap-3 rounded-2xl bg-ink-900 p-4 text-white shadow-lg transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 opacity-0 animate-fade-in"
        style={{ animationDelay: "750ms" }}
      >
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/10 ring-1 ring-white/20">
          <MessageSquare className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold">
            {t("سؤالك غيرها؟ اسأل محامياً مرخّصاً", "A different question? Ask a licensed lawyer")}
          </span>
          <span className="mt-0.5 block text-[13px] leading-6 text-white/70">
            {t("اكتب مشكلتك بكلماتك واحصل على معلومات قانونية عامة مولّدة بالذكاء الاصطناعي مع مصدرها", "Describe your problem in your own words and get AI-generated general legal information with its source")}
          </span>
        </span>
        <ArrowLeft className="h-5 w-5 shrink-0 transition-transform group-hover:-translate-x-1 rtl:group-hover:-translate-x-1 rtl:rotate-180" />
      </Link>

      {/* Tertiary services */}
      <div
        className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[13px] opacity-0 animate-fade-in"
        style={{ animationDelay: "900ms" }}
      >
        <Link href="/contracts" className="inline-flex items-center gap-1.5 font-semibold text-ink-700 underline-offset-4 hover:text-brand-700 hover:underline">
          <FileSignature className="h-4 w-4 text-brand-600" />
          {t("مولّد العقود", "Contract generator")}
        </Link>
        <Link href="/library" className="font-semibold text-ink-700 underline-offset-4 hover:text-brand-700 hover:underline">
          {t("المكتبة القانونية", "Legal library")}
        </Link>
        <Link href="/intake" className="font-semibold text-ink-700 underline-offset-4 hover:text-brand-700 hover:underline">
          {t("حلّل وثيقة لديك", "Analyze a document")}
        </Link>
        <Link href="/expats" className="font-semibold text-ink-700 underline-offset-4 hover:text-brand-700 hover:underline">
          {t("للمغتربين", "For expats")}
        </Link>
      </div>
    </div>
  );
}
