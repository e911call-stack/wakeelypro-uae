import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { PARTNER_INTRO } from "@/lib/partner-attorneys";
import { Scale, ShieldCheck, FileCheck2, Handshake } from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    return c.get("NEXT_LOCALE")?.value === "en" ? "en" : "ar";
  } catch {
    return "ar";
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const ar = locale === "ar";
  return {
    title: ar ? "شركاء المنصة في الإمارات — انضم كمحامٍ" : "Platform partners in the UAE — join as an attorney",
    description: ar ? PARTNER_INTRO.body.ar : PARTNER_INTRO.body.en,
  };
}

/**
 * UAE partner onboarding page.
 *
 * No firm is on boarded yet at launch, so this page publishes no named
 * profiles. Attorneys licensed in the UAE apply here; profiles go live
 * only after licence verification with the competent authority in the
 * attorney's emirate and written consent (see src/lib/partner-attorneys.ts).
 */
export default async function PartnersIndexPage() {
  const locale = await getLocale();
  const ar = locale === "ar";
  const t = (a: string, e: string) => (ar ? a : e);
  const L = (x: { ar: string; en: string }) => (ar ? x.ar : x.en);

  const steps = [
    {
      icon: FileCheck2,
      title: t("التقدم بطلب الانضمام", "Apply to join"),
      text: t(
        "قدّم بيانات الترخيص ومجالات الممارسة والإمارة التي تمارس فيها المهنة.",
        "Submit your licence details, practice areas, and the emirate where you practise.",
      ),
    },
    {
      icon: ShieldCheck,
      title: t("التحقق من الترخيص", "Licence verification"),
      text: t(
        "نتحقق من سريان الترخيص أمام الجهة المختصة في إمارتك قبل نشر أي ملف مهني.",
        "We verify that your licence is current with the competent authority in your emirate before publishing any profile.",
      ),
    },
    {
      icon: Handshake,
      title: t("تعاقد مباشر مع العميل", "Direct engagement with the client"),
      text: t(
        "يُبرم عقد الخدمة القانونية بينك وبين العميل مباشرةً؛ المنصة لا تنشئ بذاتها علاقة محاماة.",
        "The legal-services agreement is made directly between you and the client; the platform does not itself create an attorney–client relationship.",
      ),
    },
  ];

  return (
    <div className="container-page mx-auto max-w-4xl py-12 sm:py-16">
      <p className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-4 py-1.5 text-sm font-bold text-brand-700">
        <Scale className="h-4 w-4" aria-hidden="true" />
        {L(PARTNER_INTRO.eyebrow)}
      </p>
      <h1 className="mt-5 font-display text-3xl font-black leading-tight text-ink-900 sm:text-4xl">
        {t("انضم كمحامٍ شريك في الإمارات", "Join as a partner attorney in the UAE")}
      </h1>
      <p className="mt-3 text-lg font-bold text-brand-700">{L(PARTNER_INTRO.heading)}</p>
      <p className="mt-4 max-w-2xl leading-relaxed text-ink-600">{L(PARTNER_INTRO.body)}</p>

      <div className="mt-10 grid gap-5 sm:grid-cols-3">
        {steps.map((s) => (
          <article
            key={s.title}
            className="rounded-2xl border border-ink-200/80 bg-white p-5 shadow-[0_10px_30px_-18px_rgba(6,26,46,0.2)]"
          >
            <s.icon className="h-7 w-7 text-brand-700" aria-hidden="true" />
            <h2 className="mt-3 font-bold text-ink-900">{s.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-600">{s.text}</p>
          </article>
        ))}
      </div>

      <div className="mt-10 flex flex-wrap gap-3">
        <Link
          href="/request-service"
          className="inline-flex items-center gap-2 rounded-full bg-accent-600 px-6 py-3 text-sm font-extrabold text-white transition hover:bg-accent-700"
        >
          <Scale className="h-4 w-4" aria-hidden="true" />
          {t("اطلب استشارة قانونية", "Request a legal consultation")}
        </Link>
        <Link
          href="/lawyers"
          className="inline-flex items-center gap-2 rounded-full border border-ink-200 px-6 py-3 text-sm font-bold text-ink-800 transition hover:border-brand-300 hover:text-brand-700"
        >
          {t("تصفح دليل المحامين", "Browse the lawyer directory")}
        </Link>
      </div>

      <p className="mt-10 border-t border-ink-200 pt-5 text-xs leading-relaxed text-ink-500">
        {t(
          "ملاحظة قانونية: الخدمات القانونية يقدمها المحامون مباشرة وفق عقد مستقل بينهم وبين العميل، ولا تنشئ المنصة بذاتها علاقة محاماة. المحتوى التوعوي على المنصة ليس استشارة قانونية.",
          "Legal note: legal services are provided by attorneys directly under a separate engagement with the client; the platform does not itself create an attorney–client relationship. Educational content on the platform is not legal advice.",
        )}
      </p>
    </div>
  );
}
