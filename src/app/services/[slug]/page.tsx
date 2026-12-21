import Link from "next/link";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { ArrowLeft, CheckCircle2, Clock, FileText, Gavel, MapPin, Scale, Sparkles, BookOpen } from "lucide-react";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

async function getLocale(): Promise<string> {
  try {
    const c = await cookies();
    return c.get("NEXT_LOCALE")?.value ?? "ar";
  } catch {
    return "ar";
  }
}

async function getService(slug: string) {
  return prisma.service.findUnique({
    where: { slug },
    include: {
      practiceArea: true,
      jurisdiction: true,
      requirements: { orderBy: { sortOrder: "asc" } },
      citations: {
        include: {
          corpus: { select: { id: true, lawName: true, lawNameEn: true, articleNumber: true, title: true, status: true, sourceUrl: true } },
        },
      },
      procedures: {
        where: { status: "active" },
        orderBy: { version: "desc" },
        take: 1,
        include: {
          steps: {
            orderBy: { sortOrder: "asc" },
            include: {
              citations: {
                include: {
                  corpus: { select: { id: true, lawName: true, lawNameEn: true, articleNumber: true, title: true, status: true, sourceUrl: true } },
                },
              },
            },
          },
        },
      },
    },
  });
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const svc = await getService(slug);
  if (!svc) return { title: "Service not found" };
  return {
    title: svc.nameEn,
    description: svc.descriptionEn ?? svc.descriptionAr ?? svc.nameEn,
  };
}

const DELIVERY_LABELS_AR: Record<string, string> = {
  fully_remote: "عن بُعد بالكامل",
  hybrid: "مزيج",
  in_person_required: "يتطلب حضوراً",
  case_by_case: "حسب الحالة",
  unknown: "غير محدد",
};

export default async function ServiceDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const service = await getService(slug);
  if (!service || !service.isActive) notFound();

  const locale = await getLocale();
  const t = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const procedure = service.procedures[0];

  return (
    <div className="container-page py-8 lg:py-12">
      <div className="mx-auto max-w-4xl">
        <Link href="/services" className="mb-4 inline-flex items-center gap-1 text-sm text-ink-600 hover:text-ink-900">
          <ArrowLeft className="h-4 w-4" />
          {t("العودة إلى الخدمات", "Back to services")}
        </Link>

        {/* Hero */}
        <Card className="border-r-4 border-r-brand-500">
          <CardBody>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex-1">
                <div className="mb-2 flex flex-wrap gap-2">
                  <Badge tone="neutral">{service.category}</Badge>
                  {service.deliveryMode === "fully_remote" && (
                    <Badge tone="success">{DELIVERY_LABELS_AR[service.deliveryMode]}</Badge>
                  )}
                  {service.practiceArea && (
                    <Badge tone="info">
                      <Gavel className="h-3 w-3" />
                      {locale === "ar" ? service.practiceArea.nameAr : service.practiceArea.nameEn}
                    </Badge>
                  )}
                  {service.jurisdiction && (
                    <Badge variant="neutral">
                      <MapPin className="h-3 w-3" />
                      {locale === "ar" ? service.jurisdiction.nameAr : service.jurisdiction.nameEn}
                    </Badge>
                  )}
                </div>
                <h1 className="text-2xl font-extrabold text-ink-900 sm:text-3xl">
                  {locale === "ar" ? service.nameAr : service.nameEn}
                </h1>
                <p className="mt-3 text-base text-ink-700 leading-relaxed">
                  {locale === "ar" ? service.descriptionAr : service.descriptionEn}
                </p>
              </div>
              <div className="text-end">
                {service.estimatedHours && (
                  <div className="mt-1 text-xs text-ink-500">
                    <Clock className="inline h-3 w-3" />{" "}
                    {t(
                      `~${Math.round(service.estimatedHours / 24)} يوم عمل`,
                      `~${Math.round(service.estimatedHours / 24)} business days`,
                    )}
                  </div>
                )}
                <Link
                  href={`/request-service?ref=${encodeURIComponent(service.slug)}&title=${encodeURIComponent(locale === "ar" ? service.nameAr : service.nameEn)}`}
                  className="mt-3 inline-block"
                >
                  <Button size="lg" icon={<Sparkles className="h-4 w-4" />}>
                    {t("اطلب الخدمة", "Request this service")}
                  </Button>
                </Link>
              </div>
            </div>
          </CardBody>
        </Card>

        {/* Required documents */}
        {service.requirements.length > 0 && (
          <Card className="mt-6">
            <CardHeader
              title={t("المستندات المطلوبة", "Required documents")}
              description={t("ستحتاج إلى رفع هذه المستندات لبدء الخدمة", "You'll need to upload these to start the service")}
              icon={<FileText className="h-4 w-4 text-brand-600" />}
            />
            <CardBody>
              <ul className="space-y-2">
                {service.requirements.map((req) => (
                  <li key={req.id} className="flex items-start gap-2 text-sm">
                    <CheckCircle2 className={`mt-0.5 h-4 w-4 ${req.isRequired ? "text-success-600" : "text-ink-400"}`} />
                    <div>
                      <div className="font-semibold text-ink-900">
                        {locale === "ar" ? req.documentNameAr : req.documentNameEn}
                        {req.isRequired && <span className="ms-1 text-danger-600">*</span>}
                      </div>
                      {(locale === "ar" ? req.descriptionAr : req.descriptionEn) && (
                        <div className="text-xs text-ink-500">
                          {locale === "ar" ? req.descriptionAr : req.descriptionEn}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
        )}

        {/* Procedure timeline */}
        {procedure && procedure.steps.length > 0 && (
          <Card className="mt-6">
            <CardHeader
              title={t("خطوات الإجراء", "Procedure steps")}
              description={t("ما سيحدث بعد طلب الخدمة", "What happens after you start")}
              icon={<Scale className="h-4 w-4 text-brand-600" />}
            />
            <CardBody>
              <ol className="space-y-4">
                {procedure.steps.map((step, idx) => (
                  <li key={step.id} className="flex gap-3">
                    <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-700">
                      {idx + 1}
                    </div>
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-semibold text-ink-900">
                          {locale === "ar" ? step.nameAr : step.nameEn}
                        </h4>
                        {step.estimatedHours && (
                          <span className="text-xs text-ink-500">
                            <Clock className="inline h-3 w-3" />{" "}
                            {t(
                              `~${Math.round(step.estimatedHours / 24)} يوم`,
                              `~${Math.round(step.estimatedHours / 24)} days`,
                            )}
                          </span>
                        )}
                      </div>
                      {(locale === "ar" ? step.descriptionAr : step.descriptionEn) && (
                        <p className="mt-1 text-sm text-ink-600">
                          {locale === "ar" ? step.descriptionAr : step.descriptionEn}
                        </p>
                      )}
                      <div className="mt-1 flex flex-wrap gap-2">
                        {step.requiresDocumentUpload && (
                          <Badge variant="neutral">
                            <FileText className="h-3 w-3" />
                            {t("رفع مستند", "Document upload")}
                          </Badge>
                        )}
                        {step.requiresSignature && (
                          <Badge variant="neutral">
                            {t("توقيع", "Signature")}
                          </Badge>
                        )}
                        {step.requiresNotary && (
                          <Badge variant="neutral">
                            {t("توثيق", "Notary")}
                          </Badge>
                        )}
                      </div>
                      {/* Step-level citations */}
                      {step.citations.length > 0 && (
                        <div className="mt-2 space-y-1">
                          {step.citations.map((cit) => (
                            <div key={cit.id} className="flex items-start gap-2 text-xs text-ink-500">
                              <BookOpen className="mt-0.5 h-3 w-3" />
                              <span>
                                {cit.articleLabel}
                                {cit.corpus && (
                                  <span className="text-ink-400">
                                    {" "}- {cit.corpus.lawName}
                                    {cit.corpus.articleNumber ? ` ${cit.corpus.articleNumber}` : ""}
                                  </span>
                                )}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </CardBody>
          </Card>
        )}

        {/* Service-level legal citations */}
        {service.citations.length > 0 && (
          <Card className="mt-6">
            <CardHeader
              title={t("المصادر القانونية", "Legal sources")}
              description={t("القوانين التي تستند إليها هذه الخدمة", "Laws this service is grounded in")}
              icon={<BookOpen className="h-4 w-4 text-brand-600" />}
            />
            <CardBody>
              <ul className="space-y-2">
                {service.citations.map((cit) => (
                  <li key={cit.id} className="flex items-start gap-2 text-sm">
                    <Scale className="mt-0.5 h-4 w-4 text-brand-600" />
                    <div>
                      <div className="font-semibold text-ink-900">
                        {cit.articleLabel ?? (cit.corpus ? `${cit.corpus.lawName} ${cit.corpus.articleNumber ?? ""}` : "—")}
                      </div>
                      {(locale === "ar" ? cit.contextAr : cit.contextEn) && (
                        <p className="text-xs text-ink-600">
                          {locale === "ar" ? cit.contextAr : cit.contextEn}
                        </p>
                      )}
                      {cit.corpus?.sourceUrl && (
                        <a
                          href={cit.corpus.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-brand-600 hover:underline"
                        >
                          {t("عرض النص الأصلي", "View source text")} ↗
                        </a>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
        )}

        {/* Disclaimer */}
        <Alert variant="info" className="mt-6">
          <div className="text-xs">
            {t(
              "بدء الخدمة لا يُنشئ علاقة محاماة بعد. سيتم ربطك بمحامٍ موثّق عند تأكيد الطلب.",
              "Starting a service does not yet establish an attorney-client relationship. You'll be matched with a verified lawyer on order confirmation.",
            )}
          </div>
        </Alert>
      </div>
    </div>
  );
}
