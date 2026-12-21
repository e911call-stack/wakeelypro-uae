"use client";

import { useState } from "react";
import { Flag } from "lucide-react";
import { showToast } from "@/components/ui/toast";

const REASONS = [
  { value: "spam", label: "سبام" },
  { value: "advertising", label: "إعلان" },
  { value: "abuse", label: "إساءة" },
  { value: "personal_data", label: "معلومات شخصية" },
  { value: "fake_legal", label: "معلومات قانونية مضللة" },
  { value: "impersonation", label: "انتحال صفة" },
  { value: "inappropriate", label: "محتوى غير لائق" },
  { value: "ai_misinformation", label: "معلومات AI خاطئة" },
  { value: "dangerous_instructions", label: "تعليمات خطرة" },
  { value: "other", label: "أخرى" },
];

export function ReportButton({
  entityType,
  entityId,
}: {
  entityType: "LegalQuestion" | "LegalAnswer";
  entityId: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("other");
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit() {
    setSubmitting(true);
    try {
      const endpoint =
        entityType === "LegalAnswer"
          ? `/api/legal/answers/${entityId}/report`
          : `/api/legal/questions/${entityId}/report`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, details: details || undefined }),
      });
      if (res.ok) {
        showToast({ variant: "success", title: "تم إرسال البلاغ", description: "شكراً لمساعدتنا في الحفاظ على المحتوى." });
        setOpen(false);
        setDetails("");
      } else {
        const data = await res.json();
        showToast({ variant: "danger", title: "فشل الإرسال", description: data.error ?? "حاول مجدداً" });
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1 rounded-md border border-ink-200 px-2 py-0.5 text-xs font-medium text-ink-600 hover:bg-ink-50"
      >
        <Flag className="h-3 w-3" />
        إبلاغ
      </button>
    );
  }

  return (
    <div className="mt-2 rounded-lg border border-ink-200 bg-ink-50 p-3">
      <div className="text-xs font-semibold text-ink-700">سبب البلاغ</div>
      <select
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        className="mt-1 w-full rounded-md border border-ink-200 bg-white px-2 py-1 text-xs"
      >
        {REASONS.map((r) => (
          <option key={r.value} value={r.value}>
            {r.label}
          </option>
        ))}
      </select>
      <textarea
        value={details}
        onChange={(e) => setDetails(e.target.value)}
        rows={2}
        placeholder="تفاصيل إضافية (اختياري)"
        className="mt-2 w-full rounded-md border border-ink-200 bg-white px-2 py-1 text-xs"
      />
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={submit}
          disabled={submitting}
          className="rounded-md bg-rose-600 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-700"
        >
          {submitting ? "جاري الإرسال..." : "إرسال البلاغ"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded-md border border-ink-200 bg-white px-3 py-1 text-xs text-ink-700"
        >
          إلغاء
        </button>
      </div>
    </div>
  );
}
