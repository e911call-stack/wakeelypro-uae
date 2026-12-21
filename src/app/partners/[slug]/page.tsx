import type { Metadata } from "next";
import Image from "next/image";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { PARTNER_ATTORNEYS_ENABLED } from "@/lib/compliance-flags";
import { getPartnerAttorney, PARTNER_ATTORNEYS } from "@/lib/partner-attorneys";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ConsultCta } from "@/components/partners/consult-cta";
import { Alert } from "@/components/ui/alert";
import { GraduationCap, Briefcase, BookOpen, Languages } from "lucide-react";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    return c.get("NEXT_LOCALE")?.value === "en" ? "en" : "ar";
  } catch {
    return "ar";
  }
}

export function generateStaticParams() {
  return PARTNER_ATTORNEYS.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const p = getPartnerAttorney(slug);
  if (!PARTNER_ATTORNEYS_ENABLED || !p) return { robots: { index: false } };
  return { title: `${p.name.en} | WakeelyPro`, description: p.summary.en };
}

export default async function PartnerPage({ params }: PageProps) {
  if (!PARTNER_ATTORNEYS_ENABLED) notFound();
  const { slug } = await params;
  const p = getPartnerAttorney(slug);
  if (!p) notFound();
  const locale = await getLocale();
  const t = (a: string, e: string) => (locale === "ar" ? a : e);
  const L = (x: { ar: string; en: string }) => (locale === "ar" ? x.ar : x.en);
  const requestHref = `/request-service?ref=partner-${encodeURIComponent(p.slug)}&title=${encodeURIComponent(
    t(`استشارة مع المحامي ${p.name.ar}`, `Consultation with Attorney ${p.name.en}`),
  )}`;

  return (
    <div className="container-page py-12">
      <div className="mx-auto max-w-4xl">
        <Card>
          <CardBody>
            <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
              <div className="relative h-56 w-48 shrink-0 overflow-hidden rounded-2xl bg-ink-100 sm:h-64 sm:w-52">
                <Image src={p.photo} alt={L(p.name)} fill sizes="208px" className="object-cover" priority />
              </div>
              <div className="min-w-0 flex-1">
                <Badge tone="info">{t("محامٍ شريك", "Partner attorney")}</Badge>
                <h1 className="mt-3 text-3xl font-extrabold text-ink-900">{L(p.name)}</h1>
                <p className="mt-1 text-base font-medium text-brand-700">{L(p.title)}</p>
                <p className="mt-1 text-sm text-ink-600">{L(p.firm)}</p>
                <p className="mt-4 text-sm leading-relaxed text-ink-700">{L(p.summary)}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {p.focus.map((f) => (
                    <span key={f.en} className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
                      {L(f)}
                    </span>
                  ))}
                </div>
                <div className="mt-6">
                  <ConsultCta href={requestHref} label={t("اطلب استشارة", "Request a consultation")} />
                </div>
              </div>
            </div>
          </CardBody>
        </Card>

        <div className="mt-6 grid gap-6 md:grid-cols-2">
          {p.experience.length > 0 && (
            <Card>
              <CardBody>
                <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-ink-900">
                  <Briefcase className="h-5 w-5 text-brand-600" /> {t("الخبرة المهنية", "Professional experience")}
                </h2>
                <ol className="space-y-4 border-s-2 border-brand-100 ps-5">
                  {p.experience.map((e) => (
                    <li key={L(e.role)}>
                      {e.period && <div className="text-xs font-semibold text-brand-600">{e.period}</div>}
                      <div className="font-semibold text-ink-900">{L(e.role)}</div>
                      <div className="text-sm text-ink-600">{L(e.org)}</div>
                    </li>
                  ))}
                </ol>
              </CardBody>
            </Card>
          )}

          {p.education.length > 0 && (
            <Card>
              <CardBody>
                <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-ink-900">
                  <GraduationCap className="h-5 w-5 text-brand-600" /> {t("المؤهلات الأكاديمية", "Education")}
                </h2>
                <ol className="space-y-4 border-s-2 border-brand-100 ps-5">
                  {p.education.map((e) => (
                    <li key={L(e.degree)}>
                      {e.year && <div className="text-xs font-semibold text-brand-600">{e.year}</div>}
                      <div className="font-semibold text-ink-900">{L(e.degree)}</div>
                      <div className="text-sm text-ink-600">{L(e.institution)}</div>
                    </li>
                  ))}
                </ol>
              </CardBody>
            </Card>
          )}
        </div>

        {p.training.length > 0 && (
          <Card className="mt-6">
            <CardBody>
              <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-ink-900">
                <BookOpen className="h-5 w-5 text-brand-600" /> {t("الدورات والتدريب", "Training & courses")}
              </h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {p.training.map((c) => (
                  <li key={L(c.course)} className="rounded-xl border border-ink-100 p-3">
                    <div className="text-xs font-semibold text-brand-600">{c.year}</div>
                    <div className="text-sm font-semibold text-ink-900">{L(c.course)}</div>
                    <div className="text-xs text-ink-600">{L(c.provider)}</div>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
        )}

        {p.languages.length > 0 && (
          <Card className="mt-6">
            <CardBody>
              <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-ink-900">
                <Languages className="h-5 w-5 text-brand-600" /> {t("اللغات", "Languages")}
              </h2>
              <ul className="list-inside list-disc text-sm text-ink-700">
                {p.languages.map((l) => (
                  <li key={L(l)}>{L(l)}</li>
                ))}
              </ul>
            </CardBody>
          </Card>
        )}

        <Alert variant="info" className="mt-6">
          <p className="text-xs leading-relaxed">
            {t(
              "هذا الملف يعرض معلومات مهنية عامة. الخدمات القانونية يقدمها المحامي مباشرة وفق عقد مستقل بينه وبين العميل، ولا تنشئ المنصة بذاتها علاقة محاماة. المحتوى التوعوي على المنصة ليس استشارة قانونية.",
              "This profile shows general professional information. Legal services are provided by the attorney directly under a separate engagement with the client; the platform does not itself create an attorney–client relationship. Educational content on the platform is not legal advice.",
            )}
          </p>
        </Alert>
      </div>
    </div>
  );
}
