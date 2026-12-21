import Link from "next/link";
import {cookies} from "next/headers";
import {prisma} from "@/lib/db";
import {Card, CardBody} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {requireRole} from "@/lib/session-server";
import {ArrowLeft, Scale, Edit} from "lucide-react";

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
  superseded: "مُستبدل",
  archived: "مؤرشف",
};

export default async function AdminProceduresPage() {
  await requireRole("ADMIN");
  const locale = await getLocale();
  const t = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const procedures = await prisma.legalProcedure.findMany({
    orderBy: [{ service: { slug: "asc" } }, { version: "desc" }],
    include: {
      service: { select: { id: true, slug: true, nameAr: true, nameEn: true } },
      _count: { select: { steps: true } },
    },
  });

  return (
    <div className="container-page py-8">
      <div className="mx-auto max-w-6xl">
        <Link href="/admin" className="mb-4 inline-flex items-center gap-1 text-sm text-ink-600 hover:text-ink-900">
          <ArrowLeft className="h-4 w-4" />
          {t("العودة إلى لوحة الإدارة", "Back to admin")}
        </Link>

        <div className="mb-6">
          <h1 className="text-2xl font-extrabold text-ink-900 flex items-center gap-2">
            <Scale className="h-6 w-6 text-brand-600" />
            {t("إدارة الإجراءات", "Procedure Editor")}
          </h1>
          <p className="mt-1 text-sm text-ink-600">
            {t(
              `${procedures.length} إجراء عبر جميع الخدمات`,
              `${procedures.length} procedures across all services`,
            )}
          </p>
        </div>

        {procedures.length === 0 ? (
          <Card>
            <CardBody>
              <div className="py-12 text-center">
                <Scale className="mx-auto h-12 w-12 text-ink-300" />
                <p className="mt-3 text-sm text-ink-600">
                  {t("لا توجد إجراءات بعد.", "No procedures yet.")}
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
                      <th className="px-4 py-3 text-start font-semibold">{t("الإصدار", "Version")}</th>
                      <th className="px-4 py-3 text-start font-semibold">{t("الاسم", "Name")}</th>
                      <th className="px-4 py-3 text-start font-semibold">{t("الحالة", "Status")}</th>
                      <th className="px-4 py-3 text-center font-semibold">{t("الخطوات", "Steps")}</th>
                      <th className="px-4 py-3 text-end font-semibold">{t("إجراءات", "Actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-100">
                    {procedures.map((proc) => (
                      <tr key={proc.id} className="hover:bg-ink-50">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-ink-900">
                            {locale === "ar" ? proc.service.nameAr : proc.service.nameEn}
                          </div>
                          <div className="text-xs text-ink-500">{proc.service.slug}</div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone="neutral">v{proc.version}</Badge>
                        </td>
                        <td className="px-4 py-3 text-ink-700">
                          {locale === "ar" ? proc.nameAr : proc.nameEn}
                        </td>
                        <td className="px-4 py-3">
                          {proc.status === "active" ? (
                            <Badge tone="success">{STATUS_LABELS_AR[proc.status] ?? proc.status}</Badge>
                          ) : proc.status === "draft" ? (
                            <Badge tone="warning">{STATUS_LABELS_AR[proc.status] ?? proc.status}</Badge>
                          ) : (
                            <Badge tone="neutral">{STATUS_LABELS_AR[proc.status] ?? proc.status}</Badge>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center text-ink-600">
                          {proc._count.steps}
                        </td>
                        <td className="px-4 py-3 text-end">
                          <Link href={`/admin/procedures/${proc.id}`}>
                            <button className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-50">
                              <Edit className="h-3.5 w-3.5" />
                              {t("تعديل", "Edit")}
                            </button>
                          </Link>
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
