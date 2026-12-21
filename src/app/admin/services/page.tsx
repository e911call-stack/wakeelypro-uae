import Link from "next/link";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/session-server";
import { ArrowLeft, Gavel, Plus, Edit, Eye, Clock } from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<string> {
  try {
    const c = await cookies();
    return c.get("NEXT_LOCALE")?.value ?? "ar";
  } catch {
    return "ar";
  }
}

const STATUS_LABELS_AR: Record<string, string> = {
  draft: "مسودة",
  active: "نشط",
  deprecated: "مُلغى",
  retired: "متقاعد",
};

const CATEGORY_LABELS_AR: Record<string, string> = {
  poa: "وكالات",
  contract_review: "مراجعة عقود",
  lease_drafting: "صياغة إيجار",
  legal_consultation: "استشارة",
  other: "أخرى",
};

export default async function AdminServicesPage() {
  await requireRole("ADMIN");
  const locale = await getLocale();
  const t = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const services = await prisma.service.findMany({
    orderBy: [{ sortOrder: "asc" }, { nameAr: "asc" }],
    include: {
      practiceArea: { select: { slug: true, nameAr: true, nameEn: true } },
      _count: {
        select: {
          requirements: true,
          procedures: true,
          citations: true,
        },
      },
    },
  });

  const activeCount = services.filter((s) => s.isActive).length;
  const draftCount = services.filter((s) => !s.isActive).length;

  return (
    <div className="container-page py-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <Link href="/admin" className="mb-2 inline-flex items-center gap-1 text-sm text-ink-600 hover:text-ink-900">
              <ArrowLeft className="h-4 w-4" />
              {t("العودة إلى لوحة الإدارة", "Back to admin")}
            </Link>
            <h1 className="text-2xl font-extrabold text-ink-900">
              {t("إدارة الخدمات", "Service Catalog")}
            </h1>
            <p className="mt-1 text-sm text-ink-600">
              {t(
                `${services.length} خدمة (${activeCount} نشطة، ${draftCount} مسودة)`,
                `${services.length} services (${activeCount} active, ${draftCount} draft)`,
              )}
            </p>
          </div>
          <Button icon={<Plus className="h-4 w-4" />}>
            {t("خدمة جديدة", "New service")}
          </Button>
        </div>

        {services.length === 0 ? (
          <Card>
            <CardBody>
              <div className="py-12 text-center">
                <Gavel className="mx-auto h-12 w-12 text-ink-300" />
                <p className="mt-3 text-sm text-ink-600">
                  {t(
                    "لا توجد خدمات بعد. شغّل `npm run db:seed-services` لإضافة الخدمات الأولية.",
                    "No services yet. Run `npm run db:seed-services` to add the initial services.",
                  )}
                </p>
              </div>
            </CardBody>
          </Card>
        ) : (
          <Card>
            <CardBody className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-ink-200 bg-ink-50 text-xs uppercase text-ink-600">
                    <tr>
                      <th className="px-4 py-3 text-start font-semibold">{t("الخدمة", "Service")}</th>
                      <th className="px-4 py-3 text-start font-semibold">{t("الفئة", "Category")}</th>
                      <th className="px-4 py-3 text-start font-semibold">{t("السعر", "Price")}</th>
                      <th className="px-4 py-3 text-start font-semibold">{t("المدة", "ETA")}</th>
                      <th className="px-4 py-3 text-start font-semibold">{t("الحالة", "Status")}</th>
                      <th className="px-4 py-3 text-start font-semibold">{t("المتطلبات", "Reqs")}</th>
                      <th className="px-4 py-3 text-start font-semibold">{t("الإجراءات", "Steps")}</th>
                      <th className="px-4 py-3 text-end font-semibold">{t("إجراءات", "Actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-100">
                    {services.map((svc) => (
                      <tr key={svc.id} className="hover:bg-ink-50">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-ink-900">
                            {locale === "ar" ? svc.nameAr : svc.nameEn}
                          </div>
                          <div className="text-xs text-ink-500">{svc.slug}</div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone="neutral">
                            {CATEGORY_LABELS_AR[svc.category] ?? svc.category}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 font-semibold text-brand-700">
                          {svc.priceAed} AED
                        </td>
                        <td className="px-4 py-3 text-ink-600">
                          {svc.estimatedHours ? (
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {t(
                                `${Math.round(svc.estimatedHours / 24)}ي`,
                                `${Math.round(svc.estimatedHours / 24)}d`,
                              )}
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {svc.isActive ? (
                            <Badge tone="success">{STATUS_LABELS_AR.active}</Badge>
                          ) : (
                            <Badge tone="warning">{STATUS_LABELS_AR.draft}</Badge>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center text-ink-600">
                          {svc._count.requirements}
                        </td>
                        <td className="px-4 py-3 text-center text-ink-600">
                          {svc._count.procedures}
                        </td>
                        <td className="px-4 py-3 text-end">
                          <div className="inline-flex gap-1">
                            <Link href={`/services/${svc.slug}`} target="_blank">
                              <Button variant="ghost" size="sm" icon={<Eye className="h-3.5 w-3.5" />}>
                                {t("عرض", "View")}
                              </Button>
                            </Link>
                            <Button variant="ghost" size="sm" icon={<Edit className="h-3.5 w-3.5" />}>
                              {t("تعديل", "Edit")}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardBody>
          </Card>
        )}
      </div>
    </div>
  );
}
