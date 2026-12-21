"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ContractBodyEditor } from "@/components/legal-agreements/contract-body-editor";
import type { AgreementSection } from "@/lib/legal-agreements/types";
import { Loader2, Save } from "lucide-react";

/**
 * Template body editor (Super Admin only — API enforces contracts:manage).
 * Optimistic-locked: sends the loaded version; 409 → reload prompt.
 * Existing dispatches keep their snapshots and are never affected.
 */
export function TemplateEditor({
  slug,
  initialTitleAr,
  initialBody,
  version,
}: {
  slug: string;
  initialTitleAr: string;
  initialBody: AgreementSection[];
  version: number;
}) {
  const router = useRouter();
  const [titleAr, setTitleAr] = useState(initialTitleAr);
  const [body, setBody] = useState(initialBody);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/contracts/templates/${slug}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ titleAr, body, expectedVersion: version }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409) {
        throw new Error("تم تعديل هذا القالب من جلسة أخرى أثناء تحريرك. أعد تحميل الصفحة لرؤية أحدث نسخة ثم أكمل التعديل.");
      }
      if (!res.ok) throw new Error(data.message ?? data.error ?? "تعذّر الحفظ");
      setNotice(`تم حفظ القالب (نسخة ${data.template.version}). العقود المُرسَلة سابقاً تحتفظ بنسخها ولا تتأثر.`);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذّر الحفظ");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm leading-7 text-amber-800">
        تعديل القالب يؤثر فقط على <b>العقود الجديدة</b>. العقود المُرسَلة أو الموقّعة
        محفوظة بنصها المجمّد وبصمتها ولا يمكن تغييرها من هنا أبداً.
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="tplTitle">عنوان القالب</Label>
        <Input id="tplTitle" value={titleAr} onChange={(e) => setTitleAr(e.target.value)} />
      </div>
      <ContractBodyEditor value={body} onChange={setBody} />
      {notice && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p>}
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <Button onClick={save} disabled={busy} size="lg">
        {busy ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <Save className="me-2 h-4 w-4" />}
        حفظ تعديلات القالب
      </Button>
    </div>
  );
}
