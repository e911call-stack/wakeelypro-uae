"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/session-provider";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Input, Textarea, Select, Field } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { showToast } from "@/components/ui/toast";
import { Sparkles, Send, ShieldAlert, Eye, Lock, Globe } from "lucide-react";
import { detectPii } from "@/lib/legal/pii-client";

type PracticeArea = { id: string; slug: string; nameAr: string; nameEn: string };
type Jurisdiction = { id: string; code: string; nameAr: string; nameEn: string; country: string; city?: string | null };

export default function AskQuestionPage() {
  const { user } = useSession();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [practiceAreaId, setPracticeAreaId] = useState("");
  const [jurisdictionId, setJurisdictionId] = useState("");
  const [urgency, setUrgency] = useState<"low" | "medium" | "high" | "">("");
  const [visibility, setVisibility] = useState<"public_q" | "private_q" | "ai_only">("public_q");
  const [anonymous, setAnonymous] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [practiceAreas, setPracticeAreas] = useState<PracticeArea[]>([]);
  const [jurisdictions, setJurisdictions] = useState<Jurisdiction[]>([]);

  // Prefill title from landing hero question box (?q= handoff).
  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search).get("q")?.trim();
      if (q) setTitle((prev) => prev || q.slice(0, 200));
    } catch {}
  }, []);
  useEffect(() => {
    Promise.all([
      fetch("/api/legal/practice-areas").then((r) => r.json()),
      fetch("/api/legal/jurisdictions").then((r) => r.json()),
    ])
      .then(([pa, j]) => {
        setPracticeAreas(pa.practiceAreas ?? []);
        setJurisdictions(j.jurisdictions ?? []);
      })
      .catch(() => undefined);
  }, []);

  if (!user) {
    return (
      <div className="container-page py-16">
        <Card>
          <CardBody>
            <h1 className="text-2xl font-bold text-ink-900">سجّل الدخول لطرح سؤال</h1>
            <p className="mt-2 text-ink-600">لضمان جودة المجتمع، يتطلب طرح الأسئلة حساباً.</p>
            <Button className="mt-4" onClick={() => router.push("/auth/login?redirect=/questions/ask")}>
              تسجيل الدخول
            </Button>
          </CardBody>
        </Card>
      </div>
    );
  }

  const piiCheck = body.length > 10 ? detectPii(body) : null;

  async function submit() {
    if (title.length < 5) {
      showToast({ variant: "warning", title: "العنوان قصير جداً" });
      return;
    }
    if (body.length < 20) {
      showToast({ variant: "warning", title: "نص السؤال قصير جداً" });
      return;
    }
    setSubmitting(true);
    try {
      const pa = practiceAreas.find((p) => p.id === practiceAreaId);
      const j = jurisdictions.find((x) => x.id === jurisdictionId);
      const res = await fetch("/api/legal/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          body,
          visibility,
          practiceAreaSlug: pa?.slug,
          jurisdictionCode: j?.code,
          urgency: urgency || undefined,
          anonymous,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast({ variant: "danger", title: "فشل", description: data.error ?? "خطأ غير معروف" });
        return;
      }
      showToast({ variant: "success", title: "تم نشر سؤالك" });
      if (visibility === "public_q" && data.question?.slug) {
        router.push(`/questions/${data.question.slug}`);
      } else {
        router.push("/dashboard");
      }
    } catch (e) {
      showToast({ variant: "danger", title: "خطأ شبكي", description: e instanceof Error ? e.message : "" });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="container-page py-8 lg:py-12">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-brand-600 to-accent-500 text-white shadow-md">
            <Sparkles className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-ink-900 sm:text-3xl">اطرح سؤالاً قانونياً</h1>
            <p className="text-sm text-ink-600">سيتم تحليل سؤالك بواسطة الذكاء الاصطناعي وتُولَّد الإجابة آلياً لأغراض التوعية القانونية العامة، ولا يراجعها محامٍ.</p>
          </div>
        </div>

        <Card>
          <CardBody>
            <div className="space-y-4">
              <Field label="عنوان السؤال" hint="ملخص واضح للمشكلة القانونية">
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثال: هل يجوز للمالك إخلائي دون إخطار؟"
                  maxLength={200}
                />
              </Field>

              <Field label="تفاصيل السؤال" hint="كلما زادت التفاصيل، كانت الإجابة أدق">
                <Textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  rows={7}
                  placeholder="اكتب وصفاً كاملاً لمشكلتك — تواريخ، أطراف، وقائع..."
                  maxLength={8000}
                />
              </Field>

              {piiCheck?.hasPii && (
                <Alert variant="warning" icon={<ShieldAlert className="h-4 w-4" />} title="تم اكتشاف معلومات شخصية">
                  اكتشفنا {piiCheck.detections.length} معلومة حساسة (مثل رقم هاتف أو بريد إلكتروني). سيتم حذفها تلقائياً قبل النشر العلني.
                  <div className="mt-2 flex flex-wrap gap-1">
                    {piiCheck.detections.slice(0, 5).map((d, i) => (
                      <Badge key={i} variant="warning">
                        {d.kind}
                      </Badge>
                    ))}
                  </div>
                </Alert>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="مجال الممارسة">
                  <Select value={practiceAreaId} onChange={(e) => setPracticeAreaId(e.target.value)}>
                    <option value="">— اختر —</option>
                    {practiceAreas.map((pa) => (
                      <option key={pa.id} value={pa.id}>
                        {pa.nameAr}
                      </option>
                    ))}
                  </Select>
                </Field>

                <Field label="الاختصاص القضائي">
                  <Select value={jurisdictionId} onChange={(e) => setJurisdictionId(e.target.value)}>
                    <option value="">— اختر —</option>
                    {jurisdictions.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.nameAr} ({j.country})
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>

              <Field label="مستوى الإلحاح">
                <div className="flex gap-2">
                  {[
                    { v: "low", label: "منخفض" },
                    { v: "medium", label: "متوسط" },
                    { v: "high", label: "عاجل" },
                  ].map((u) => (
                    <button
                      key={u.v}
                      type="button"
                      onClick={() => setUrgency(u.v as "low" | "medium" | "high")}
                      className={`flex-1 rounded-lg border p-2 text-sm font-semibold ${
                        urgency === u.v ? "border-brand-500 bg-brand-50 text-brand-700" : "border-ink-200 text-ink-700"
                      }`}
                    >
                      {u.label}
                    </button>
                  ))}
                </div>
              </Field>

              <Field label="طريقة النشر">
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setVisibility("public_q")}
                    className={`flex w-full items-start gap-3 rounded-lg border p-3 text-right ${
                      visibility === "public_q" ? "border-brand-500 bg-brand-50" : "border-ink-200"
                    }`}
                  >
                    <Globe className="mt-0.5 h-5 w-5 flex-shrink-0 text-brand-600" />
                    <div>
                      <div className="font-semibold text-ink-900">سؤال علني</div>
                      <div className="text-xs text-ink-500">يمكن للمستخدمين والمحامين رؤية سؤالك. يحصل على إجابات من المحامين.</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisibility("private_q")}
                    className={`flex w-full items-start gap-3 rounded-lg border p-3 text-right ${
                      visibility === "private_q" ? "border-brand-500 bg-brand-50" : "border-ink-200"
                    }`}
                  >
                    <Lock className="mt-0.5 h-5 w-5 flex-shrink-0 text-ink-600" />
                    <div>
                      <div className="font-semibold text-ink-900">مسألة خاصة</div>
                      <div className="text-xs text-ink-500">يتم إنشاء قضية خاصة بك. يراها فقط المحامون الذين تختارهم.</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisibility("ai_only")}
                    className={`flex w-full items-start gap-3 rounded-lg border p-3 text-right ${
                      visibility === "ai_only" ? "border-brand-500 bg-brand-50" : "border-ink-200"
                    }`}
                  >
                    <Eye className="mt-0.5 h-5 w-5 flex-shrink-0 text-ink-600" />
                    <div>
                      <div className="font-semibold text-ink-900">تحليل ذكي فقط</div>
                      <div className="text-xs text-ink-500">احصل على تحليل قانوني ذكي دون مشاركة السؤال مع أحد.</div>
                    </div>
                  </button>
                </div>
              </Field>

              <label className="flex items-center gap-2 text-sm text-ink-700">
                <input
                  type="checkbox"
                  checked={anonymous}
                  onChange={(e) => setAnonymous(e.target.checked)}
                  className="rounded border-ink-300"
                />
                النشر باسم مجهول ("زائر")
              </label>

              <Alert variant="info" icon={<ShieldAlert className="h-4 w-4" />}>
                لا تنشئ منصة WakeelyPro أي علاقة محاماة عبر الأسئلة والإجابات العلنية. المعلومات لأغراض إعلامية فقط.
              </Alert>

              <div className="flex justify-end">
                <Button onClick={submit} disabled={submitting} icon={<Send className="h-4 w-4" />}>
                  {submitting ? "جاري النشر..." : "نشر السؤال"}
                </Button>
              </div>
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
