import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/session-server";
import { getDispatch, isMissingTableError } from "@/lib/legal-agreements/service";
import { MigrationNeededCard } from "@/components/admin/contracts/migration-needed";
import { getTemplateDef } from "@/lib/legal-agreements/templates";
import { ContractDraftEditor } from "@/components/admin/contracts/contract-draft-editor";
import { DispatchActions } from "@/components/admin/contracts/dispatch-actions";
import { Card, CardBody } from "@/components/ui/card";
import { Lock, ArrowRight } from "lucide-react";
import type { AgreementFieldValues, AgreementSection } from "@/lib/legal-agreements/types";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

export default async function EditContractPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("contracts:manage");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const { id } = await params;
  let dispatch: Awaited<ReturnType<typeof getDispatch>>;
  try {
    dispatch = await getDispatch(id);
  } catch (e) {
    if (isMissingTableError(e)) return <MigrationNeededCard />;
    throw e;
  }
  if (!dispatch) notFound();
  const def = getTemplateDef(dispatch.templateSlug);

  return (
    <div className="container-page space-y-6 py-8" dir={isAr ? "rtl" : "ltr"}>
      <div>
        <Link href={`/admin/contracts/${id}`} className="inline-flex items-center gap-1 text-sm text-brand-700 hover:underline">
          <ArrowRight className="h-4 w-4" /> {t("عودة لسجل الاتفاقية", "Back to agreement record")}
        </Link>
        <h1 className="mt-3 text-xl font-extrabold text-ink-900 sm:text-2xl">
          {t("تحرير مسودة:", "Editing draft:")} {dispatch.titleAr}
        </h1>
        <p dir="ltr" className="mt-1 text-left text-sm font-semibold text-brand-700">{dispatch.refNo}</p>
      </div>

      {dispatch.status !== "DRAFT" ? (
        <Card>
          <CardBody className="flex items-start gap-3">
            <Lock className="mt-1 h-6 w-6 shrink-0 text-amber-600" />
            <div>
              <p className="font-bold text-ink-900">
                {t("هذه الاتفاقية مقفلة ولا يمكن تحريرها", "This agreement is locked and cannot be edited")}
              </p>
              <p className="mt-1 text-sm leading-7 text-ink-500">
                {t(
                  "حالة الاتفاقية حالياً ليست مسودة. النص مُجمّد ببصمة SHA-256 منذ لحظة الإرسال (والموقّعة منها مختومة نهائياً). الطريقة القانونية الوحيدة لأي تعديل هي إنشاء ملحق تعديلي جديد من صفحة السجل.",
                  "The agreement is no longer a draft. Its text has been frozen with a SHA-256 fingerprint since sending (signed ones are finally sealed). The only lawful way to amend anything is a new annex from the record page.",
                )}
              </p>
              <Link href={`/admin/contracts/${id}`} className="mt-2 inline-block text-sm font-semibold text-brand-700 hover:underline">
                {t("الذهاب إلى سجل الاتفاقية", "Go to the agreement record")}
              </Link>
            </div>
          </CardBody>
        </Card>
      ) : (
        <>
          <ContractDraftEditor
            dispatchId={dispatch.id}
            titleAr={dispatch.titleAr}
            fieldDefs={def?.fields ?? []}
            initialFields={(dispatch.fields as unknown as AgreementFieldValues) ?? {}}
            initialBody={(dispatch.body as unknown as AgreementSection[]) ?? []}
          />
          <Card>
            <CardBody>
              <h2 className="mb-3 font-bold text-ink-900">{t("إرسال للتوقيع", "Send for signature")}</h2>
              <p className="mb-3 text-sm leading-7 text-ink-500">
                {t(
                  "احفظ المسودة أولاً، ثم أرسلها. بالإرسال يُجمَّد النص ببصمة SHA-256 ويُرسَل لكل طرف رابط توقيع آمن خاص به مع نسخة PDF. لا يمكن تعديل النص بعدها إلا بملحق تعديلي.",
                  "Save the draft first, then send. Sending freezes the text with a SHA-256 fingerprint and emails each party their own secure signing link with a PDF copy. Afterwards the text can only change via an annex.",
                )}
              </p>
              <DispatchActions dispatchId={dispatch.id} status={dispatch.status} />
            </CardBody>
          </Card>
        </>
      )}
    </div>
  );
}
