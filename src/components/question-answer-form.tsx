"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody } from "@/components/ui/card";
import { showToast } from "@/components/ui/toast";
import { useSession } from "@/lib/session-provider";
import { useRouter } from "next/navigation";
import { Gavel, Send, Loader2 } from "lucide-react";

export function QuestionAnswerForm({ questionId }: { questionId: string }) {
  const { user } = useSession();
  const router = useRouter();
  const [body, setBody] = useState("");
  const [disclaimer, setDisclaimer] = useState(
    "هذا الرد لأغراض إعلامية عامة ولا يُنشئ علاقة محاماة بيننا.",
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user) {
    return (
      <Alert variant="info" className="mt-6">
        سجّل الدخول لمتابعة هذا السؤال أو الإجابة عليه.
      </Alert>
    );
  }
  if (user.role !== "LAWYER") return null;

  async function submit() {
    if (body.trim().length < 30) {
      showToast({ variant: "warning", title: "نص الإجابة قصير جداً", description: "30 حرفاً على الأقل." });
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/legal/questions/${questionId}/answers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body, disclaimer }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "unknown_error");
        return;
      }
      showToast({ variant: "success", title: "تم إرسال إجابتك" });
      setBody("");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "network_error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardBody>
        <div className="mb-3 flex items-center gap-2">
          <Badge variant="info" icon={<Gavel className="h-3 w-3" />}>
            محامٍ
          </Badge>
          <h3 className="font-semibold text-ink-900">أجب على هذا السؤال</h3>
        </div>
        <Textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={5}
          placeholder="اكتب إجابتك القانونية هنا — استند إلى القوانين والمواد ذات الصلة..."
        />
        <div className="mt-2">
          <label className="mb-1 block text-xs font-semibold text-ink-700">إخلاء المسؤولية</label>
          <Textarea value={disclaimer} onChange={(e) => setDisclaimer(e.target.value)} rows={2} />
        </div>
        {error && (
          <Alert variant="danger" className="mt-3" title="خطأ">
            {error}
          </Alert>
        )}
        <div className="mt-3 flex justify-end">
          <Button onClick={submit} disabled={submitting} icon={submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}>
            {submitting ? "جاري الإرسال..." : "إرسال الإجابة"}
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}
