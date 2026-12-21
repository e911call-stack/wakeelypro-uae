import Link from "next/link";
import { cookies } from "next/headers";
import { requirePermission, getUserPermissions } from "@/lib/session-server";
import { listTemplates, isMissingTableError } from "@/lib/legal-agreements/service";
import { MigrationNeededCard } from "@/components/admin/contracts/migration-needed";
import { AGREEMENT_TEMPLATES } from "@/lib/legal-agreements/templates";
import { formatDubaiAr } from "@/lib/legal-agreements/dates";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowRight, FileEdit, LayoutTemplate } from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

export default async function ContractTemplatesPage() {
  const { session } = await requirePermission("contracts:read");
  const { permissions } = await getUserPermissions(session.id);
  const canManage = permissions.has("contracts:manage");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  let rows: Awaited<ReturnType<typeof listTemplates>>;
  try {
    rows = await listTemplates();
  } catch (e) {
    if (isMissingTableError(e)) return <MigrationNeededCard />;
    throw e;
  }

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <Link href="/admin/contracts" className="inline-flex items-center gap-1 text-sm text-brand-700 hover:underline">
        <ArrowRight className="h-4 w-4" /> {t("سجل العقود والاتفاقيات", "Contracts ledger")}
      </Link>
      <div className="mb-6 mt-3 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700">
          <LayoutTemplate className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold text-ink-900">{t("قوالب الاتفاقيات", "Agreement templates")}</h1>
          <p className="text-sm text-ink-500">
            {t(
              "قوالب لا ينتجها أو يحرّرها إلا المدير العام. تعديل القالب ينطبق على العقود الجديدة فقط.",
              "Templates produced/edited by the Super Admin only. Template edits apply to new contracts only.",
            )}
          </p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {rows.map((row) => {
          const def = AGREEMENT_TEMPLATES.find((d) => d.slug === row.slug);
          return (
            <Card key={row.id}>
              <CardBody>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-bold text-ink-900">{row.titleAr}</h2>
                    <p dir="ltr" className="mt-0.5 text-left text-xs text-ink-400">{row.slug}</p>
                  </div>
                  <span className="rounded-full bg-ink-100 px-2.5 py-0.5 text-xs font-semibold text-ink-700">
                    {t("نسخة", "Version")} {row.version}
                  </span>
                </div>
                <div className="mt-3 space-y-1 text-sm text-ink-500">
                  <p>{t("التصنيف:", "Category:")} {row.categoryAr ?? "—"}</p>
                  <p>
                    {t("حقول قابلة للتعبئة:", "Fillable fields:")} {def?.fields.length ?? 0} •{" "}
                    {t("آخر تعديل:", "Last edited:")} {formatDubaiAr(row.updatedAt)}
                  </p>
                  <p>
                    {row.isActive ? t("مفعّل للإنتاج", "Active for production") : t("غير مفعّل", "Inactive")}
                  </p>
                </div>
                {canManage && (
                  <Button variant="outline" size="sm" className="mt-4" asChild>
                    <Link href={`/admin/contracts/templates/${row.slug}/edit`}>
                      <FileEdit className="me-1.5 h-4 w-4" /> {t("تحرير نص القالب", "Edit template text")}
                    </Link>
                  </Button>
                )}
              </CardBody>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
