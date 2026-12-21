"use client";

import {useState, useEffect, useCallback} from "react";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {Input, Field} from "@/components/ui/input";
import {Alert} from "@/components/ui/alert";
import {showToast} from "@/components/ui/toast";
import {ArrowLeft, Plus, Trash2, Edit, Shield, CheckCircle2, XCircle} from "lucide-react";
import Link from "next/link";

interface Rule {
  id: string;
  kind: string;
  ruleKey: string;
  ruleValue: string;
  descriptionAr?: string | null;
  descriptionEn?: string | null;
  isActive: boolean;
  sortOrder: number;
}

const KIND_LABELS_AR: Record<string, string> = {
  jurisdiction: "الولاية القضائية",
  age: "العمر",
  residency: "الإقامة",
  document_possession: "امتلاك مستند",
  prior_step_done: "خطوة سابقة",
  payment_received: "دفعة مستلمة",
  custom_rule: "قاعدة مخصصة",
};

export default function EligibilityRulesClient({ serviceId }: { serviceId: string }) {
  const [rules, setRules] = useState<Rule[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    kind: "jurisdiction" as string,
    ruleKey: "",
    ruleValue: "",
    descriptionAr: "",
    descriptionEn: "",
    isActive: true,
    sortOrder: 0,
  });

  const loadRules = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/services/${serviceId}/eligibility-rules`);
      if (!res.ok) throw new Error("failed to load");
      const data = await res.json();
      setRules(data.rules);
    } catch {
      showToast({ variant: "danger", title: "فشل تحميل القواعد" });
    } finally {
      setLoading(false);
    }
  }, [serviceId]);

  useEffect(() => {
    loadRules();
  }, [loadRules]);

  async function saveRule() {
    try {
      const method = editingId ? "PATCH" : "POST";
      const url = editingId
        ? `/api/admin/services/${serviceId}/eligibility-rules/${editingId}`
        : `/api/admin/services/${serviceId}/eligibility-rules`;
      const body = editingId
        ? {
            ruleKey: form.ruleKey,
            ruleValue: form.ruleValue,
            descriptionAr: form.descriptionAr || null,
            descriptionEn: form.descriptionEn || null,
            isActive: form.isActive,
            sortOrder: form.sortOrder,
          }
        : {
            kind: form.kind,
            ruleKey: form.ruleKey,
            ruleValue: form.ruleValue,
            descriptionAr: form.descriptionAr || undefined,
            descriptionEn: form.descriptionEn || undefined,
            isActive: form.isActive,
            sortOrder: form.sortOrder,
          };
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? "save failed");
      }
      showToast({ variant: "success", title: editingId ? "تم تحديث القاعدة" : "تم إنشاء القاعدة" });
      setShowForm(false);
      setEditingId(null);
      setForm({
        kind: "jurisdiction",
        ruleKey: "",
        ruleValue: "",
        descriptionAr: "",
        descriptionEn: "",
        isActive: true,
        sortOrder: 0,
      });
      await loadRules();
    } catch (e) {
      showToast({ variant: "danger", title: e instanceof Error ? e.message : "فشل الحفظ" });
    }
  }

  async function deleteRule(ruleId: string) {
    if (!confirm("هل أنت متأكد من حذف هذه القاعدة؟")) return;
    try {
      const res = await fetch(`/api/admin/services/${serviceId}/eligibility-rules/${ruleId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("delete failed");
      showToast({ variant: "success", title: "تم حذف القاعدة" });
      await loadRules();
    } catch (_e) {
      showToast({ variant: "danger", title: "فشل الحذف" });
    }
  }

  function startEdit(rule: Rule) {
    setEditingId(rule.id);
    setForm({
      kind: rule.kind,
      ruleKey: rule.ruleKey,
      ruleValue: rule.ruleValue,
      descriptionAr: rule.descriptionAr ?? "",
      descriptionEn: rule.descriptionEn ?? "",
      isActive: rule.isActive,
      sortOrder: rule.sortOrder,
    });
    setShowForm(true);
  }

  if (loading) {
    return <div className="container-page py-8 text-center text-ink-500">جاري التحميل...</div>;
  }

  return (
    <div className="container-page py-8">
      <div className="mx-auto max-w-4xl">
        <Link href="/admin/services" className="mb-4 inline-flex items-center gap-1 text-sm text-ink-600 hover:text-ink-900">
          <ArrowLeft className="h-4 w-4" />
          العودة إلى الخدمات
        </Link>

        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-extrabold text-ink-900 flex items-center gap-2">
              <Shield className="h-6 w-6 text-brand-600" />
              قواعد الأهلية
            </h1>
            <p className="mt-1 text-sm text-ink-600">
              قواعد قائمة على القواعد — لا تخمين ذكاء اصطناعي. تحدد ما إذا كان المستخدم مؤهلاً لطلب الخدمة.
            </p>
          </div>
          <Button onClick={() => { setEditingId(null); setShowForm(true); setForm({ kind: "jurisdiction", ruleKey: "", ruleValue: "", descriptionAr: "", descriptionEn: "", isActive: true, sortOrder: 0 }); }} icon={<Plus className="h-4 w-4" />}>
            قاعدة جديدة
          </Button>
        </div>

        {showForm && (
          <Card className="mb-6 border-r-4 border-r-brand-500">
            <CardHeader title={editingId ? "تعديل القاعدة" : "قاعدة جديدة"} />
            <CardBody>
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <Field label="النوع (kind)">
                    <select
                      value={form.kind}
                      onChange={(e) => setForm({ ...form, kind: e.target.value })}
                      className="w-full rounded-lg border border-ink-200 px-3 py-2 text-sm"
                      disabled={!!editingId}
                    >
                      <option value="jurisdiction">الولاية القضائية</option>
                      <option value="age">العمر</option>
                      <option value="residency">الإقامة</option>
                      <option value="document_possession">امتلاك مستند</option>
                      <option value="prior_step_done">خطوة سابقة</option>
                      <option value="payment_received">دفعة مستلمة</option>
                      <option value="custom_rule">قاعدة مخصصة</option>
                    </select>
                  </Field>
                  <Field label="مفتاح القاعدة (ruleKey)">
                    <Input
                      value={form.ruleKey}
                      onChange={(e) => setForm({ ...form, ruleKey: e.target.value })}
                      placeholder="مثال: min_age أو jurisdiction"
                    />
                  </Field>
                  <Field label="قيمة القاعدة (ruleValue)">
                    <Input
                      value={form.ruleValue}
                      onChange={(e) => setForm({ ...form, ruleValue: e.target.value })}
                      placeholder="مثال: 18 أو JO أو id"
                    />
                  </Field>
                  <Field label="الترتيب">
                    <Input
                      type="number"
                      value={form.sortOrder}
                      onChange={(e) => setForm({ ...form, sortOrder: parseInt(e.target.value, 10) || 0 })}
                    />
                  </Field>
                </div>
                <Field label="الوصف (عربي)">
                  <Input
                    value={form.descriptionAr}
                    onChange={(e) => setForm({ ...form, descriptionAr: e.target.value })}
                    placeholder="شرح القاعدة بالعربية"
                  />
                </Field>
                <Field label="Description (English)">
                  <Input
                    value={form.descriptionEn}
                    onChange={(e) => setForm({ ...form, descriptionEn: e.target.value })}
                    placeholder="Rule description in English"
                  />
                </Field>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    className="h-4 w-4"
                  />
                  نشطة
                </label>
                <div className="flex gap-2">
                  <Button onClick={saveRule}>{editingId ? "تحديث" : "إنشاء"}</Button>
                  <Button variant="outline" onClick={() => { setShowForm(false); setEditingId(null); }}>
                    إلغاء
                  </Button>
                </div>
              </div>
            </CardBody>
          </Card>
        )}

        {rules.length === 0 ? (
          <Card>
            <CardBody>
              <div className="py-12 text-center">
                <Shield className="mx-auto h-12 w-12 text-ink-300" />
                <p className="mt-3 text-sm text-ink-600">لا توجد قواعد أهلية بعد. أنشئ أول قاعدة.</p>
              </div>
            </CardBody>
          </Card>
        ) : (
          <div className="space-y-3">
            {rules.map((rule) => (
              <Card key={rule.id}>
                <CardBody>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <Badge tone="info">{KIND_LABELS_AR[rule.kind] ?? rule.kind}</Badge>
                        {rule.isActive ? (
                          <Badge tone="success" icon={<CheckCircle2 className="h-3 w-3" />}>نشطة</Badge>
                        ) : (
                          <Badge tone="neutral" icon={<XCircle className="h-3 w-3" />}>معطلة</Badge>
                        )}
                        <span className="text-xs text-ink-500">الترتيب: {rule.sortOrder}</span>
                      </div>
                      <div className="mt-2 font-mono text-sm text-ink-900">
                        <span className="text-ink-500">{rule.ruleKey}:</span>{" "}
                        <span className="font-bold">{rule.ruleValue}</span>
                      </div>
                      {rule.descriptionAr && (
                        <p className="mt-1 text-xs text-ink-600">{rule.descriptionAr}</p>
                      )}
                    </div>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="sm" onClick={() => startEdit(rule)} icon={<Edit className="h-3.5 w-3.5" />}>
                        تعديل
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => deleteRule(rule.id)} icon={<Trash2 className="h-3.5 w-3.5" />}>
                        حذف
                      </Button>
                    </div>
                  </div>
                </CardBody>
              </Card>
            ))}
          </div>
        )}

        <Alert variant="info" className="mt-6">
          <div className="text-xs">
            هذه القواعد تُقيَّم بشكل حتمي عند طلب الخدمة. الذكاء الاصطناعي قد يشرح سبب الأهلية لكنه لا يقرر.
          </div>
        </Alert>
      </div>
    </div>
  );
}
