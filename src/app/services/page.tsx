import Link from "next/link";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Clock, Gavel, MapPin, Sparkles } from "lucide-react";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "الخدمات القانونية | Legal Services",
  description: "تصفح الخدمات القانونية المتاحة — صياغة الوكالات، مراجعة العقود، صياغة عقود الإيجار.",
};

async function getLocale(): Promise<string> {
  try {
    const c = await cookies();
    return c.get("NEXT_LOCALE")?.value ?? "ar";
  } catch {
    return "ar";
  }
}

const CATEGORY_LABELS_AR: Record<string, string> = {
  poa: "وكالات",
  contract_review: "مراجعة عقود",
  lease_drafting: "صياغة إيجار",
  legal_consultation: "استشارة",
  other: "أخرى",
};

const CATEGORY_LABELS_EN: Record<string, string> = {
  poa: "POA",
  contract_review: "Contract Review",
  lease_drafting: "Lease Drafting",
  legal_consultation: "Consultation",
  other: "Other",
};

const DELIVERY_LABELS_AR: Record<string, string> = {
  fully_remote: "عن بُعد بالكامل",
  hybrid: "مزيج",
  in_person_required: "يتطلب حضوراً",
  case_by_case: "حسب الحالة",
  unknown: "غير محدد",
};

export default async function ServicesPage() {
  const locale = await getLocale();
  const t = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const services = await prisma.service.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { nameAr: "asc" }],
    include: {
      practiceArea: { select: { slug: true, nameAr: true, nameEn: true } },
      jurisdiction: { select: { code: true, nameAr: true, nameEn: true } },
    },
  });

  return (
    <div className="container-page py-12">
      <div className="mx-auto max-w-5xl">
        <div className="mb-8 text-center">
          <Badge tone="info" icon={<Sparkles className="h-3.5 w-3.5" />}>
            {t("الخدمات القانونية", "Legal services")}
          </Badge>
          <h1 className="mt-3 text-3xl font-extrabold text-ink-900 sm:text-4xl">
            {t("خدماتنا القانونية", "Our Legal Services")}
          </h1>
          <p className="mt-3 text-base text-ink-600">
            {t(
              "خدمات قانونية عن بُعد بالكامل — من الصياغة حتى التسليم. اختر الخدمة التي تناسب احتياجك.",
              "Fully remote legal services — from drafting through delivery. Pick the service that fits your needs.",
            )}
          </p>
        </div>

        {services.length === 0 ? (
          <Card>
            <CardBody>
              <div className="py-12 text-center">
                <Gavel className="mx-auto h-12 w-12 text-ink-300" />
                <p className="mt-3 text-sm text-ink-600">
                  {t(
                    "لا توجد خدمات متاحة حالياً. عد لاحقاً.",
                    "No services available yet. Please check back later.",
                  )}
                </p>
              </div>
            </CardBody>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {services.map((svc) => {
              const categoryLabel = locale === "ar"
                ? CATEGORY_LABELS_AR[svc.category] ?? svc.category
                : CATEGORY_LABELS_EN[svc.category] ?? svc.category;
              const deliveryLabel = DELIVERY_LABELS_AR[svc.deliveryMode] ?? svc.deliveryMode;
              return (
                <Card key={svc.id} className="flex flex-col">
                  <CardBody className="flex flex-1 flex-col">
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <div>
                        <Badge tone="neutral">{categoryLabel}</Badge>
                        {svc.deliveryMode === "fully_remote" && (
                          <Badge tone="success" className="ms-2">
                            {deliveryLabel}
                          </Badge>
                        )}
                      </div>
                      <div className="text-end">
                        {svc.estimatedHours && (
                          <div className="mt-0.5 text-xs text-ink-500">
                            <Clock className="inline h-3 w-3" />{" "}
                            {t(
                              `~${Math.round(svc.estimatedHours / 24)} يوم`,
                              `~${Math.round(svc.estimatedHours / 24)} days`,
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <h3 className="text-lg font-bold text-ink-900">
                      {locale === "ar" ? svc.nameAr : svc.nameEn}
                    </h3>
                    <p className="mt-1 text-sm text-ink-600 line-clamp-3">
                      {locale === "ar" ? svc.descriptionAr : svc.descriptionEn}
                    </p>

                    {(svc.practiceArea || svc.jurisdiction) && (
                      <div className="mt-3 flex flex-wrap gap-2 text-xs text-ink-500">
                        {svc.practiceArea && (
                          <span className="inline-flex items-center gap-1">
                            <Gavel className="h-3 w-3" />
                            {locale === "ar" ? svc.practiceArea.nameAr : svc.practiceArea.nameEn}
                          </span>
                        )}
                        {svc.jurisdiction && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3" />
                            {locale === "ar" ? svc.jurisdiction.nameAr : svc.jurisdiction.nameEn}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="mt-4 flex-1" />
                    <Link href={`/services/${svc.slug}`}>
                      <Button variant="outline" className="w-full" icon={<ArrowLeft className="h-4 w-4" />}>
                        {t("عرض التفاصيل", "View details")}
                      </Button>
                    </Link>
                  </CardBody>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
