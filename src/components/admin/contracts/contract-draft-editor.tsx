"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ContractFieldsForm } from "@/components/legal-agreements/contract-fields-form";
import { ContractBodyEditor } from "@/components/legal-agreements/contract-body-editor";
import { ContractDocument } from "@/components/legal-agreements/contract-document";
import type {
  AgreementFieldDef,
  AgreementFieldValues,
  AgreementSection,
} from "@/lib/legal-agreements/types";
import { Eye, Loader2, Save } from "lucide-react";

/**
 * Draft editor (DRAFT only — server rejects saves after send with 409).
 * Tabs: البيانات | نص الاتفاقية | معاينة. Save = PATCH draft.
 */
export function ContractDraftEditor({
  dispatchId,
  titleAr: initialTitle,
  fieldDefs,
  initialFields,
  initialBody,
}: {
  dispatchId: string;
  titleAr: string;
  fieldDefs: AgreementFieldDef[];
  initialFields: AgreementFieldValues;
  initialBody: AgreementSection[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"fields" | "body" | "preview">("fields");
  const [titleAr, setTitleAr] = useState(initialTitle);
  const [fields, setFields] = useState(initialFields);
  const [body, setBody] = useState(initialBody);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/contracts/${dispatchId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ titleAr, fields, body }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message ?? data.error ?? "تعذّر الحفظ");
      setNotice("تم حفظ المسودة بنجاح.");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذّر الحفظ");
    } finally {
      setBusy(false);
    }
  };

  const tabBtn = (key: typeof tab, label: string) => (
    <button
      type="button"
      onClick={() => setTab(key)}
      className={
        tab === key
          ? "rounded-lg bg-brand-600 px-4 py-2 text-sm font-bold text-white"
          : "rounded-lg bg-ink-100 px-4 py-2 text-sm font-medium text-ink-700 hover:bg-ink-200"
      }
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor="title">عنوان الاتفاقية</Label>
        <Input id="title" value={titleAr} onChange={(e) => setTitleAr(e.target.value)} />
      </div>

      <div className="flex flex-wrap gap-2">
        {tabBtn("fields", "بيانات الطرفين والموقّعين")}
        {tabBtn("body", "نص الاتفاقية (المواد)")}
        {tabBtn("preview", "معاينة")}
      </div>

      {tab === "fields" && (
        <ContractFieldsForm fields={fieldDefs} values={fields} onChange={setFields} />
      )}
      {tab === "body" && (
        <div className="space-y-3">
          <p className="rounded-lg bg-ink-50 px-3 py-2 text-sm leading-7 text-ink-600">
            يمكنك إضافة أو تعديل أو حذف المواد والفقرات بحرية أثناء المسودة. المتغيرات
            بصيغة <code dir="ltr">{"{{partyA.companyName}}"}</code> تُستبدل بقيم الحقول
            عند الإرسال والعرض.
          </p>
          <ContractBodyEditor value={body} onChange={setBody} />
        </div>
      )}
      {tab === "preview" && (
        <ContractDocument titleAr={titleAr} fields={fields} sections={body} />
      )}

      {notice && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p>}
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <div className="flex flex-wrap gap-2">
        <Button onClick={save} disabled={busy} size="lg">
          {busy ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <Save className="me-2 h-4 w-4" />}
          حفظ المسودة
        </Button>
        <Button variant="outline" size="lg" onClick={() => setTab("preview")}>
          <Eye className="me-2 h-4 w-4" /> معاينة قبل الإرسال
        </Button>
      </div>
    </div>
  );
}
