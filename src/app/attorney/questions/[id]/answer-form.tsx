"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast";
import { Loader2, Send } from "lucide-react";

export function AnswerForm({ questionId, lawyerId, isAr }: { questionId: string; lawyerId: string; isAr: boolean }) {
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleSubmit = async () => {
    if (body.trim().length < 20) { showToast({ variant: "warning", title: isAr ? "الإجابة قصيرة جداً" : "Answer too short" }); return; }
    setLoading(true);
    try {
      const res = await fetch(`/api/attorney/questions/${questionId}/answer`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: body.trim(), lawyerId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { showToast({ variant: "danger", title: data.error ?? (isAr ? "فشل" : "Failed") }); return; }
      showToast({ variant: "success", title: isAr ? "تم النشر" : "Published" });
      router.refresh();
    } catch { showToast({ variant: "danger", title: isAr ? "خطأ" : "Error" }); }
    finally { setLoading(false); }
  };

  return (
    <div className="space-y-3">
      <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={8}
        placeholder={isAr ? "اكتب إجابتك القانونية هنا…" : "Write your legal answer here…"}
        className="w-full rounded-md border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
      />
      <p className="text-xs text-ink-400">{isAr ? "سيتم إرفاق إقرار بأن هذه ليست استشارة قانونية رسمية تلقائياً." : "A disclaimer that this is not formal legal advice will be appended automatically."}</p>
      <div className="flex justify-end">
        <Button onClick={handleSubmit} disabled={loading || body.trim().length < 20} icon={loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}>
          {isAr ? "نشر الإجابة" : "Publish Answer"}
        </Button>
      </div>
    </div>
  );
}
