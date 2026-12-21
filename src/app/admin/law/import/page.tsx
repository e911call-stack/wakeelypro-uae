import Link from "next/link";
import { cookies } from "next/headers";
import { requirePermission } from "@/lib/session-server";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ArrowRight, ArrowLeft, Upload } from "lucide-react";
import { CorpusImportForm } from "./import-form";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

export default async function AdminLawImportPage() {
  await requirePermission("legal_content:write");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const BackIcon = isAr ? ArrowRight : ArrowLeft;

  return (
    <div className="container-page max-w-4xl py-8" dir={isAr ? "rtl" : "ltr"}>
      <Link href="/admin/law" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900">
        <BackIcon className="h-3.5 w-3.5" />
        {t("العودة لقاعدة المعرفة", "Back to Legal Knowledge")}
      </Link>

      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700">
          <Upload className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold text-ink-900">{t("استيراد جماعي للمكتبة القانونية", "Bulk-import the law library")}</h1>
          <p className="text-sm text-ink-500">
            {t(
              "حمّل ملف CSV أو JSON يزوّدك به مدير المحتوى. تُعاين النتيجة أولاً قبل الحفظ، ولا تتكرر المواد عند إعادة الاستيراد.",
              "Upload a CSV or JSON file provided by your content manager. Preview first — nothing is saved until you confirm, and re-imports update instead of duplicating.",
            )}
          </p>
        </div>
      </div>

      <Card>
        <CardHeader title={t("ملف الاستيراد", "Import file")} />
        <CardBody>
          <CorpusImportForm isAr={isAr} />
        </CardBody>
      </Card>

      <p className="mt-4 text-xs text-ink-500" dir="ltr">
        CLI alternative: <code>npm run corpus:import -- &lt;file.csv|file.json&gt; --dry-run</code>
      </p>
    </div>
  );
}
