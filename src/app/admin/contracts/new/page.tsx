import Link from "next/link";
import { cookies } from "next/headers";
import { requirePermission } from "@/lib/session-server";
import { listTemplates, isMissingTableError } from "@/lib/legal-agreements/service";
import { MigrationNeededCard } from "@/components/admin/contracts/migration-needed";
import { AGREEMENT_TEMPLATES } from "@/lib/legal-agreements/templates";
import { ContractCreateForm, type TemplateOption } from "@/components/admin/contracts/contract-create-form";
import { ArrowRight } from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

export default async function NewContractPage() {
  await requirePermission("contracts:manage");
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
  const templates: TemplateOption[] = rows
    .filter((r) => r.isActive && r.slug !== "agreement-annex")
    .map((r) => {
      const def = AGREEMENT_TEMPLATES.find((d) => d.slug === r.slug);
      return {
        slug: r.slug,
        titleAr: r.titleAr,
        categoryAr: r.categoryAr,
        fields: def?.fields ?? [],
      };
    });

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <Link href="/admin/contracts" className="mb-4 inline-flex items-center gap-1 text-sm text-brand-700 hover:underline">
        <ArrowRight className="h-4 w-4" /> {t("سجل العقود والاتفاقيات", "Contracts ledger")}
      </Link>
      <h1 className="mb-2 text-2xl font-extrabold text-ink-900">{t("اتفاقية جديدة", "New agreement")}</h1>
      <p className="mb-6 max-w-3xl text-sm leading-7 text-ink-500">
        {t(
          "اختر القالب واملأ بيانات الطرفين والموقّعين. سيتم إنشاء مسودة يمكنك تعديل نص موادها بحرية قبل الإرسال؛ بعد الإرسال يُجمَّد النص ولا يتغير إلا بملحق تعديلي موقّع.",
          "Pick a template and fill in both parties and signers. A draft is created whose articles you can freely edit before sending; after sending the text is frozen and can only change via a signed annex.",
        )}
      </p>
      <ContractCreateForm templates={templates} />
    </div>
  );
}
