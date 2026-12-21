"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { showToast } from "@/components/ui/toast";
import { CheckCircle2, Flag, Trash2, Loader2 } from "lucide-react";

export function QuestionModerationActions({
  questionId,
  currentStatus,
}: {
  questionId: string;
  currentStatus: string;
}) {
  const router = useRouter();
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  async function act(action: "approve" | "flag" | "remove") {
    setBusy(action);
    try {
      const res = await fetch(`/api/admin/questions/${questionId}/moderate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, notes: notes || undefined }),
      });
      if (res.ok) {
        showToast({ variant: "success", title: "تم التحديث" });
        setNotes("");
        router.refresh();
      } else {
        const data = await res.json();
        showToast({ variant: "danger", title: "فشل", description: data.error });
      }
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-2">
      <Textarea
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        rows={2}
        placeholder="ملاحظات الإشراف (اختياري)"
        className="text-xs"
      />
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant={currentStatus === "ok" ? "outline" : "default"}
          onClick={() => act("approve")}
          disabled={busy !== null}
          icon={busy === "approve" ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle2 className="h-3 w-3" />}
        >
          اعتماد
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => act("flag")}
          disabled={busy !== null}
          icon={busy === "flag" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Flag className="h-3 w-3" />}
        >
          تعليم
        </Button>
        <Button
          size="sm"
          variant="destructive"
          onClick={() => act("remove")}
          disabled={busy !== null}
          icon={busy === "remove" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
        >
          حذف
        </Button>
      </div>
    </div>
  );
}
