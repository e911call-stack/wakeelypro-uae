import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/session-server";
import { getTemplateRow, isMissingTableError } from "@/lib/legal-agreements/service";
import { MigrationNeededCard } from "@/components/admin/contracts/migration-needed";
import { TemplateEditor } from "@/components/admin/contracts/template-editor";
import { ArrowRight } from "lucide-react";
import type { AgreementSection } from "@/lib/legal-agreements/types";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

export default async function EditTemplatePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await requirePermission("contracts:manage");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const { slug } = await params;
  let row: Awaited<ReturnType<typeof getTemplateRow>>;
  try {
    row = await getTemplateRow(slug);
  } catch (e) {
    if (isMissingTableError(e)) return <MigrationNeededCard />;
    throw e;
  }
  if (!row) notFound();

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <Link href="/admin/contracts/templates" className="inline-flex items-center gap-1 text-sm text-brand-700 hover:underline">
        <ArrowRight className="h-4 w-4" /> {t("قوالب الاتفاقيات", "Agreement templates")}
      </Link>
      <h1 className="mt-3 text-xl font-extrabold text-ink-900 sm:text-2xl">
        {t("تحرير القالب:", "Editing template:")} {row.titleAr}
      </h1>
      <p className="mb-6 mt-1 text-sm text-ink-500">
        <span dir="ltr">{row.slug}</span> • {t("النسخة الحالية", "Current version")} {row.version}
      </p>
      <TemplateEditor
        slug={row.slug}
        initialTitleAr={row.titleAr}
        initialBody={(row.body as unknown as AgreementSection[]) ?? []}
        version={row.version}
      />
    </div>
  );
}
