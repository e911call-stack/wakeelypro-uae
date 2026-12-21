"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast";
import { Loader2, Send } from "lucide-react";

export function MessageReplyForm({ conversationId, isAr }: { conversationId: string; isAr: boolean }) {
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleSend = async () => {
    if (!body.trim()) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/attorney/messages`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conversationId, body: body.trim() }) });
      if (!res.ok) { showToast({ variant: "danger", title: isAr ? "فشل" : "Failed" }); return; }
      setBody(""); router.refresh();
    } catch { showToast({ variant: "danger", title: isAr ? "خطأ" : "Error" }); }
    finally { setLoading(false); }
  };

  return (
    <div className="flex items-end gap-2">
      <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={2} placeholder={isAr ? "اكتب ردك…" : "Type your reply…"}
        className="flex-1 rounded-md border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
      />
      <Button onClick={handleSend} disabled={loading || !body.trim()} icon={loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}>{isAr ? "إرسال" : "Send"}</Button>
    </div>
  );
}
