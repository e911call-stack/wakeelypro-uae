"use client";

import {useState, useEffect, useCallback} from "react";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {Input, Field} from "@/components/ui/input";
import {showToast} from "@/components/ui/toast";
import {ArrowLeft, Plus, Trash2, Save, Scale, FileText} from "lucide-react";
import Link from "next/link";

interface Step {
  id?: string;
  sortOrder: number;
  nameAr: string;
  nameEn: string;
  descriptionAr?: string | null;
  descriptionEn?: string | null;
  requiresDocumentUpload: boolean;
  requiresSignature: boolean;
  requiresNotary: boolean;
  requiresExternalSystem: boolean;
  externalSystem?: string | null;
  estimatedHours?: number | null;
}

interface Procedure {
  id: string;
  version: number;
  nameAr: string;
  nameEn: string;
  descriptionAr?: string | null;
  descriptionEn?: string | null;
  status: string;
  service: { id: string; slug: string; nameAr: string; nameEn: string };
  steps: Step[];
}

const STATUS_LABELS_AR: Record<string, string> = {
  draft: "مسودة",
  active: "نشط",
  superseded: "مُستبدل",
  archived: "مؤرشف",
};

export default function ProcedureEditorClient({ procedureId }: { procedureId: string }) {
  const [procedure, setProcedure] = useState<Procedure | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [steps, setSteps] = useState<Step[]>([]);
  const [nameAr, setNameAr] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [descAr, setDescAr] = useState("");
  const [descEn, setDescEn] = useState("");
  const [status, setStatus] = useState("active");

  const loadProcedure = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/procedures/${procedureId}`);
      if (!res.ok) throw new Error("failed to load");
      const data = await res.json();
      setProcedure(data.procedure);
      setSteps(data.procedure.steps);
      setNameAr(data.procedure.nameAr);
      setNameEn(data.procedure.nameEn);
      setDescAr(data.procedure.descriptionAr ?? "");
      setDescEn(data.procedure.descriptionEn ?? "");
      setStatus(data.procedure.status);
    } catch {
      showToast({ variant: "danger", title: "فشل تحميل الإجراء" });
    } finally {
      setLoading(false);
    }
  }, [procedureId]);

  useEffect(() => {
    loadProcedure();
  }, [loadProcedure]);

  function addStep() {
    setSteps([
      ...steps,
      {
        sortOrder: steps.length + 1,
        nameAr: "",
        nameEn: "",
        descriptionAr: "",
        descriptionEn: "",
        requiresDocumentUpload: false,
        requiresSignature: false,
        requiresNotary: false,
        requiresExternalSystem: false,
        externalSystem: "",
        estimatedHours: null,
      },
    ]);
  }

  function updateStep(idx: number, updates: Partial<Step>) {
    const next = [...steps];
    next[idx] = { ...next[idx], ...updates };
    setSteps(next);
  }

  function removeStep(idx: number) {
    if (!confirm("حذف هذه الخطوة؟")) return;
    const next = steps.filter((_, i) => i !== idx);
    // re-number sortOrder
    next.forEach((s, i) => (s.sortOrder = i + 1));
    setSteps(next);
  }

  function moveStep(idx: number, dir: "up" | "down") {
    if (dir === "up" && idx === 0) return;
    if (dir === "down" && idx === steps.length - 1) return;
    const next = [...steps];
    const target = dir === "up" ? idx - 1 : idx + 1;
    [next[idx], next[target]] = [next[target], next[idx]];
    next.forEach((s, i) => (s.sortOrder = i + 1));
    setSteps(next);
  }

  async function save() {
    setSaving(true);
    try {
      // Validate: all steps must have nameAr + nameEn
      for (const s of steps) {
        if (!s.nameAr.trim() || !s.nameEn.trim()) {
          showToast({ variant: "warning", title: "كل خطوة تحتاج اسماً بالعربية والإنجليزية" });
          setSaving(false);
          return;
        }
      }
      const res = await fetch(`/api/admin/procedures/${procedureId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nameAr,
          nameEn,
          descriptionAr: descAr || null,
          descriptionEn: descEn || null,
          status,
          steps: steps.map((s) => ({
            sortOrder: s.sortOrder,
            nameAr: s.nameAr,
            nameEn: s.nameEn,
            descriptionAr: s.descriptionAr || null,
            descriptionEn: s.descriptionEn || null,
            requiresDocumentUpload: s.requiresDocumentUpload,
            requiresSignature: s.requiresSignature,
            requiresNotary: s.requiresNotary,
            requiresExternalSystem: s.requiresExternalSystem,
            externalSystem: s.externalSystem || null,
            estimatedHours: s.estimatedHours || null,
          })),
        }),
      });
      if (!res.ok) throw new Error("save failed");
      showToast({ variant: "success", title: "تم حفظ الإجراء" });
      await loadProcedure();
    } catch {
      showToast({ variant: "danger", title: "فشل الحفظ" });
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="container-page py-8 text-center text-ink-500">جاري التحميل...</div>;
  if (!procedure) return <div className="container-page py-8 text-center text-danger-600">الإجراء غير موجود</div>;

  return (
    <div className="container-page py-8">
      <div className="mx-auto max-w-4xl">
        <Link href="/admin/procedures" className="mb-4 inline-flex items-center gap-1 text-sm text-ink-600 hover:text-ink-900">
          <ArrowLeft className="h-4 w-4" />
          العودة إلى الإجراءات
        </Link>

        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-extrabold text-ink-900 flex items-center gap-2">
              <Scale className="h-6 w-6 text-brand-600" />
              محرر الإجراء
            </h1>
            <p className="mt-1 text-sm text-ink-600">
              {procedure.service.nameAr} — الإصدار {procedure.version}
            </p>
          </div>
          <Button onClick={save} loading={saving} icon={<Save className="h-4 w-4" />}>
            حفظ
          </Button>
        </div>

        <Card className="mb-6">
          <CardHeader title="معلومات الإجراء" />
          <CardBody>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="الاسم (عربي)">
                <Input value={nameAr} onChange={(e) => setNameAr(e.target.value)} />
              </Field>
              <Field label="Name (English)">
                <Input value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
              </Field>
              <Field label="الوصف (عربي)">
                <Input value={descAr} onChange={(e) => setDescAr(e.target.value)} />
              </Field>
              <Field label="Description (English)">
                <Input value={descEn} onChange={(e) => setDescEn(e.target.value)} />
              </Field>
              <Field label="الحالة">
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full rounded-lg border border-ink-200 px-3 py-2 text-sm"
                >
                  <option value="draft">مسودة</option>
                  <option value="active">نشط</option>
                  <option value="superseded">مُستبدل</option>
                  <option value="archived">مؤرشف</option>
                </select>
              </Field>
            </div>
          </CardBody>
        </Card>

        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-ink-900">
            الخطوات ({steps.length})
          </h2>
          <Button onClick={addStep} variant="outline" icon={<Plus className="h-4 w-4" />}>
            إضافة خطوة
          </Button>
        </div>

        {steps.length === 0 ? (
          <Card>
            <CardBody>
              <div className="py-8 text-center text-sm text-ink-500">
                لا توجد خطوات بعد. أضف أول خطوة.
              </div>
            </CardBody>
          </Card>
        ) : (
          <div className="space-y-4">
            {steps.map((step, idx) => (
              <Card key={idx}>
                <CardBody>
                  <div className="mb-3 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-700">
                        {step.sortOrder}
                      </div>
                      <Badge tone="neutral">{STATUS_LABELS_AR[status] ?? status}</Badge>
                    </div>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="sm" onClick={() => moveStep(idx, "up")} disabled={idx === 0}>
                        ↑
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => moveStep(idx, "down")} disabled={idx === steps.length - 1}>
                        ↓
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => removeStep(idx)} icon={<Trash2 className="h-3.5 w-3.5" />}>
                        حذف
                      </Button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <Field label="الاسم (عربي)">
                      <Input value={step.nameAr} onChange={(e) => updateStep(idx, { nameAr: e.target.value })} />
                    </Field>
                    <Field label="Name (English)">
                      <Input value={step.nameEn} onChange={(e) => updateStep(idx, { nameEn: e.target.value })} />
                    </Field>
                    <Field label="الوصف (عربي)">
                      <Input value={step.descriptionAr ?? ""} onChange={(e) => updateStep(idx, { descriptionAr: e.target.value })} />
                    </Field>
                    <Field label="Description (English)">
                      <Input value={step.descriptionEn ?? ""} onChange={(e) => updateStep(idx, { descriptionEn: e.target.value })} />
                    </Field>
                    <Field label="ساعات العمل المتوقعة">
                      <Input
                        type="number"
                        value={step.estimatedHours ?? ""}
                        onChange={(e) => updateStep(idx, { estimatedHours: e.target.value ? parseInt(e.target.value, 10) : null })}
                      />
                    </Field>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-3">
                    <label className="flex items-center gap-1 text-xs">
                      <input
                        type="checkbox"
                        checked={step.requiresDocumentUpload}
                        onChange={(e) => updateStep(idx, { requiresDocumentUpload: e.target.checked })}
                        className="h-3 w-3"
                      />
                      <FileText className="h-3 w-3" /> رفع مستند
                    </label>
                    <label className="flex items-center gap-1 text-xs">
                      <input
                        type="checkbox"
                        checked={step.requiresSignature}
                        onChange={(e) => updateStep(idx, { requiresSignature: e.target.checked })}
                        className="h-3 w-3"
                      />
                      توقيع
                    </label>
                    <label className="flex items-center gap-1 text-xs">
                      <input
                        type="checkbox"
                        checked={step.requiresNotary}
                        onChange={(e) => updateStep(idx, { requiresNotary: e.target.checked })}
                        className="h-3 w-3"
                      />
                      توثيق
                    </label>
                    <label className="flex items-center gap-1 text-xs">
                      <input
                        type="checkbox"
                        checked={step.requiresExternalSystem}
                        onChange={(e) => updateStep(idx, { requiresExternalSystem: e.target.checked })}
                        className="h-3 w-3"
                      />
                      نظام خارجي
                    </label>
                  </div>
                </CardBody>
              </Card>
            ))}
          </div>
        )}

        <div className="mt-6">
          <Button onClick={save} loading={saving} icon={<Save className="h-4 w-4" />} size="lg">
            حفظ الإجراء
          </Button>
        </div>
      </div>
    </div>
  );
}
