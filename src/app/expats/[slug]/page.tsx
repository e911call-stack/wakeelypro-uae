import Link from "next/link";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import {
  ArrowLeft,
  Clock,
  Globe2,
  MapPinned,
  Landmark,
  FileText,
  ExternalLink,
  Sparkles,
  ShieldCheck,
  CircleDollarSign,
  CheckCircle2,
} from "lucide-react";
import type { Metadata } from "next";
import {
  EXPAT_SERVICES,
  getExpatServiceBySlug,
  REMOTE_ELIGIBILITY_LABELS,
  type RequirementBadge,
  type RequirementProvider,
  type RequirementTiming,
  type RequirementFlag,
} from "@/lib/expat-services-data";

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
  return EXPAT_SERVICES.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const svc = getExpatServiceBySlug(slug);
  if (!svc) return { title: "Service not found" };
  return {
    title: `${svc.nameAr} | ${svc.nameEn}`,
    description: svc.descriptionEn,
  };
}

const PROVIDER_LABELS: Record<RequirementProvider, { ar: string; en: string }> = {
  lawyer: { ar: "يُقدَّم من: المحامي", en: "Provided by: lawyer" },
  client: { ar: "يُقدَّم من: الموكل", en: "Provided by: client" },
  authority: { ar: "يُقدَّم من: الجهة", en: "Provided by: authority" },
};

const TIMING_LABELS: Record<RequirementTiming, { ar: string; en: string }> = {
  on_submission: { ar: "عند التقديم", en: "On submission" },
  on_receipt: { ar: "عند الاستلام", en: "On receipt" },
  on_signing: { ar: "عند التوقيع", en: "On signing" },
};

const FLAG_LABELS: Record<RequirementFlag, { ar: string; en: string }> = {
  original: { ar: "أصلي", en: "Original" },
  notarized: { ar: "موثّق", en: "Notarized" },
  certified: { ar: "تصديق", en: "Certified" },
  no_digital_copies: { ar: "لا يقبل النسخ الرقمية", en: "No digital copies accepted" },
};

const BADGE_LABELS: Record<RequirementBadge, { ar: string; en: string }> = {
  required: { ar: "مطلوب", en: "Required" },
  optional: { ar: "اختياري", en: "Optional" },
};

export default async function ExpatServiceDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const svc = getExpatServiceBySlug(slug);
  if (!svc) notFound();

  const locale = await getLocale();
  const t = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const eligibility = REMOTE_ELIGIBILITY_LABELS[svc.remoteEligibility];

  return (
    <div className="container-page py-8 lg:py-12">
      <div className="mx-auto max-w-4xl">
        <Link
          href="/expats"
          className="mb-4 inline-flex items-center gap-1 text-sm text-ink-600 hover:text-ink-900"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("العودة إلى خدمات المغتربين", "Back to expat services")}
        </Link>

        {/* Hero */}
        <Card className="border-r-4 border-r-brand-500">
          <CardBody>
            <div className="mb-2 flex flex-wrap gap-2">
              <Badge tone="neutral">{svc.code}</Badge>
              <Badge tone="info" icon={<Globe2 className="h-3 w-3" />}>
                {locale === "ar" ? svc.nameAr : svc.nameEn}
              </Badge>
              <Badge tone={svc.remoteEligibility === "fully_remote" ? "success" : "warning"}>
                {locale === "ar" ? eligibility.ar : eligibility.en}
              </Badge>
            </div>

            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex-1">
                <h1 className="text-2xl font-extrabold text-ink-900 sm:text-3xl">
                  {locale === "ar" ? svc.nameAr : svc.nameEn}
                </h1>
                <p className="mt-1 text-base font-medium text-ink-600">
                  {locale === "ar" ? svc.taglineAr : svc.taglineEn}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-ink-700">
                  {locale === "ar" ? svc.descriptionAr : svc.descriptionEn}
                </p>
              </div>
              <div className="text-end">
                <div className="mt-1 text-xs text-ink-500">
                  <Clock className="inline h-3 w-3" /> {t(`${svc.estimatedDays} يوم`, `${svc.estimatedDays} days`)}
                </div>
                <div className="mt-1 text-[11px] text-ink-400">
                  {t("الأتعاب تُحدَّد بعد طلب الاستشارة", "Fees are confirmed after you request a consultation")}
                </div>
                <Link href={`/request-service?ref=${encodeURIComponent(svc.code)}&title=${encodeURIComponent(locale === "ar" ? svc.nameAr : svc.nameEn)}`}>
                  <Button className="mt-3" size="lg" icon={<Sparkles className="h-4 w-4" />}>
                    {t("ابدأ طلبك", "Start your request")}
                  </Button>
                </Link>
              </div>
            </div>
          </CardBody>
        </Card>

        {/* Remote eligibility */}
        <Card className="mt-6">
          <CardHeader
            title={t("أهلية الإنجاز عن بُعد", "Remote-completion eligibility")}
            icon={<Globe2 className="h-4 w-4 text-brand-600" />}
          />
          <CardBody>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div>
                <div className="mb-2 text-sm font-semibold text-emerald-700">
                  {t("خطوات عن بُعد", "Remote steps")}
                </div>
                {svc.remoteSteps.length > 0 ? (
                  <ul className="space-y-2">
                    {svc.remoteSteps.map((step, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-ink-700">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-600" />
                        {locale === "ar" ? step.ar : step.en}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-ink-400">{t("لا توجد", "None")}</p>
                )}
              </div>
              <div>
                <div className="mb-2 text-sm font-semibold text-amber-700">
                  {t("خطوات بحاجة لحضور شخصي", "Steps requiring personal attendance")}
                </div>
                {svc.inPersonSteps.length > 0 ? (
                  <ul className="space-y-2">
                    {svc.inPersonSteps.map((step, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-ink-700">
                        <MapPinned className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-600" />
                        {locale === "ar" ? step.ar : step.en}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-ink-400">{t("لا توجد", "None")}</p>
                )}
              </div>
            </div>
            <div className="mt-4 flex items-center gap-2 border-t border-ink-100 pt-3 text-xs text-ink-500">
              <Landmark className="h-3.5 w-3.5" />
              {locale === "ar" ? svc.governingBodyAr : svc.governingBodyEn}
            </div>
          </CardBody>
        </Card>

        {/* Fee breakdown */}
        <Card className="mt-6">
          <CardHeader
            title={t("الأتعاب والاستشارة", "Fees and consultation")}
            description={t(
              "تُتفق أتعاب المحامي كتابةً مع المحامي قبل بدء الخدمة؛ لا يوجد حد أدنى منشور ملزم للأتعاب في الإمارات.",
              "Lawyer fees are agreed in writing with the lawyer before the service starts; there is no published binding minimum fee in the UAE.",
            )}
            icon={<CircleDollarSign className="h-4 w-4 text-brand-600" />}
          />
          <CardBody>
            <p className="text-sm text-ink-700">
              {t(
                "لا نعرض سعراً ثابتاً لهذه الخدمة. اطلب استشارة أولية وسنتواصل معك لتحديد الخطوات والأتعاب.",
                "We do not publish a fixed price for this service. Request an initial consultation and we will contact you to confirm the steps and fees.",
              )}
            </p>
            <Link href={`/request-service?ref=${encodeURIComponent(svc.code)}&title=${encodeURIComponent(locale === "ar" ? svc.nameAr : svc.nameEn)}`} className="mt-4 inline-block">
              <Button size="lg" icon={<Sparkles className="h-4 w-4" />}>
                {t("اطلب استشارة أولية", "Request an initial consultation")}
              </Button>
            </Link>
            <Alert variant="warning" className="mt-4">
              <div className="text-xs">{locale === "ar" ? svc.govFeesNote.ar : svc.govFeesNote.en}</div>
            </Alert>
          </CardBody>
        </Card>

        {/* Required documents */}
        <Card className="mt-6">
          <CardHeader
            title={t("المستندات المطلوبة", "Required documents")}
            description={t("ستُنسخ تلقائياً إلى ملف القضية عند الإنشاء.", "Automatically copied to the case file on creation.")}
            icon={<FileText className="h-4 w-4 text-brand-600" />}
          />
          <CardBody>
            <ul className="space-y-3">
              {svc.requirements.map((req, i) => {
                const badgeTone = req.badge === "required" ? "info" : "neutral";
                return (
                  <li key={i} className="rounded-lg border border-ink-100 p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={badgeTone}>
                        {locale === "ar" ? BADGE_LABELS[req.badge].ar : BADGE_LABELS[req.badge].en}
                      </Badge>
                      <Badge tone="neutral">
                        {locale === "ar" ? PROVIDER_LABELS[req.providedBy].ar : PROVIDER_LABELS[req.providedBy].en}
                      </Badge>
                      <Badge tone="neutral">
                        {locale === "ar" ? TIMING_LABELS[req.timing].ar : TIMING_LABELS[req.timing].en}
                      </Badge>
                      {req.flags?.map((flag) => (
                        <Badge key={flag} tone={flag === "no_digital_copies" ? "danger" : "warning"}>
                          {locale === "ar" ? FLAG_LABELS[flag].ar : FLAG_LABELS[flag].en}
                        </Badge>
                      ))}
                    </div>
                    <div className="mt-2 text-sm font-semibold text-ink-900">
                      {locale === "ar" ? req.nameAr : req.nameEn}
                    </div>
                  </li>
                );
              })}
            </ul>
          </CardBody>
        </Card>

        {/* Official sources */}
        <Card className="mt-6">
          <CardHeader
            title={t("المصادر الرسمية", "Official sources")}
            icon={<Landmark className="h-4 w-4 text-brand-600" />}
          />
          <CardBody>
            <ul className="divide-y divide-ink-100">
              {svc.sources.map((src, i) => (
                <li key={i} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <div className="font-semibold text-ink-900">
                      {locale === "ar" ? src.nameAr : src.nameEn}
                    </div>
                    <div className="text-xs text-ink-500">{locale === "ar" ? src.orgAr : src.orgEn}</div>
                    <p className="mt-0.5 text-xs text-ink-500">
                      {locale === "ar" ? src.descriptionAr : src.descriptionEn}
                    </p>
                  </div>
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex flex-shrink-0 items-center gap-1 text-sm font-medium text-brand-600 hover:underline"
                  >
                    {t("زيارة", "Visit")}
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>

        {/* Disclaimers */}
        <Alert variant="info" className="mt-6">
          <div className="flex items-start gap-2 text-xs">
            <ShieldCheck className="mt-0.5 h-4 w-4 flex-shrink-0" />
            {t(
              "هذه الخدمة القانونية يتم تنفيذها من خلال محامٍ مرخّص ومستقل يتم اختياره أو تكليفه عبر المنصة.",
              "This legal service is performed by an independent, licensed lawyer selected or assigned through the platform.",
            )}
          </div>
        </Alert>
        <Alert variant="warning" className="mt-3">
          <div className="text-xs leading-relaxed">
            <strong>{t("تنبيه الذكاء الاصطناعي: ", "AI notice: ")}</strong>
            {t(
              "الذكاء الاصطناعي في هذه المنصة أداة تقنية مساعدة ولا يقدم خدمات أو استشارات قانونية، ولا يمثل محامياً أو بديلاً عنه. لا تعتمد على مخرجات الذكاء الاصطناعي باعتبارها رأياً قانونياً. للحصول على المشورة القانونية، تواصل مع محامٍ مرخّص من خلال المنصة.",
              "The AI on this platform is a supporting technical tool and does not provide legal services or advice, nor does it represent or substitute for a lawyer. Do not rely on AI output as legal opinion. For legal advice, contact a licensed lawyer through the platform.",
            )}
          </div>
        </Alert>
      </div>
    </div>
  );
}
