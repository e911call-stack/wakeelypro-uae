"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ContractFieldsForm } from "@/components/legal-agreements/contract-fields-form";
import type {
  AgreementFieldDef,
  AgreementFieldValues,
} from "@/lib/legal-agreements/types";
import { Loader2 } from "lucide-react";

export interface TemplateOption {
  slug: string;
  titleAr: string;
  categoryAr: string | null;
  fields: AgreementFieldDef[];
}

/** New-contract wizard step 1: pick template + fill variables → creates DRAFT. */
export function ContractCreateForm({ templates }: { templates: TemplateOption[] }) {
  const router = useRouter();
  const [slug, setSlug] = useState(templates[0]?.slug ?? "");
  const [values, setValues] = useState<AgreementFieldValues>({});
  const [expiryDays, setExpiryDays] = useState(14);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const template = useMemo(
    () => templates.find((t) => t.slug === slug) ?? null,
    [templates, slug],
  );

  const submit = async () => {
    if (!template) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/contracts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templateSlug: slug, fields: values, expiryDays }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message ?? data.error ?? "تعذّر إنشاء المسودة");
      router.push(`/admin/contracts/${data.dispatch.id}/edit`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذّر إنشاء المسودة");
    } finally {
      setBusy(false);
    }
  };

  if (!template) {
    return <p className="text-sm text-ink-500">لا توجد قوالب اتفاقيات متاحة حالياً.</p>;
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="template">قالب الاتفاقية</Label>
          <select
            id="template"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            className="h-10 w-full rounded-md border border-ink-200 bg-white px-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          >
            {templates.map((t) => (
              <option key={t.slug} value={t.slug}>
                {t.titleAr}
                {t.categoryAr ? ` — ${t.categoryAr}` : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="expiry">صلاحية رابط التوقيع (أيام)</Label>
          <Input
            id="expiry"
            type="number"
            min={1}
            max={90}
            value={expiryDays}
            onChange={(e) => setExpiryDays(Math.max(1, Math.min(90, parseInt(e.target.value || "14", 10) || 14)))}
          />
        </div>
      </div>

      <ContractFieldsForm fields={template.fields} values={values} onChange={setValues} />

      <div className="rounded-xl bg-brand-50 p-4 text-sm leading-7 text-brand-900">
        سيتم إنشاء <b>مسودة</b> قابلة للتعديل الكامل (البيانات + نص المواد). بعد مراجعتها
        اضغط «إرسال للتوقيع» من صفحة المسودة — عندها يُجمَّد النص ببصمة SHA-256 ولا يعود
        قابلاً للتعديل، وأي تعديل لاحق يكون عبر <b>ملحق تعديلي</b> جديد.
      </div>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}

      <Button onClick={submit} disabled={busy || !slug} size="lg">
        {busy ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : null}
        إنشاء المسودة ومتابعة التحرير
      </Button>
    </div>
  );
}
