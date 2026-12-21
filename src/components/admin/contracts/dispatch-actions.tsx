"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Send, RotateCcw, Ban, FilePlus2, Loader2 } from "lucide-react";

/**
 * Super-Admin actions on a dispatch: send (DRAFT only), resend (rotates
 * links), revoke (kills links; never on SIGNED), create annex (the only
 * amendment path after signing). Server enforces every state rule —
 * these buttons just call the guarded APIs and surface their message.
 */
async function postJson(url: string): Promise<{ message?: string; error?: string }> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message ?? data.error ?? "حدث خطأ غير متوقع");
  return data;
}

export function DispatchActions({
  dispatchId,
  status,
}: {
  dispatchId: string;
  status: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (key: string, url: string, confirmText: string) => {
    if (!window.confirm(confirmText)) return;
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      const data = await postJson(url);
      if (key === "annex" && (data as { dispatch?: { id: string } }).dispatch?.id) {
        router.push(`/admin/contracts/${(data as { dispatch: { id: string } }).dispatch.id}/edit`);
        return;
      }
      setNotice(data.message ?? "تم بنجاح");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "حدث خطأ غير متوقع");
    } finally {
      setBusy(null);
    }
  };

  const spinning = (key: string) =>
    busy === key ? <Loader2 className="me-1 h-4 w-4 animate-spin" /> : null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {status === "DRAFT" && (
          <Button
            disabled={busy !== null}
            onClick={() =>
              run("send", `/api/admin/contracts/${dispatchId}/send`, "سيتم تجميد نص الاتفاقية (بصمة SHA-256) وإرسالها إلى الطرفين مع نسخة PDF. لا يمكن تعديلها بعد الإرسال إلا عبر ملحق تعديلي. متابعة؟")
            }
          >
            {spinning("send")} <Send className="me-1 h-4 w-4" /> إرسال للتوقيع
          </Button>
        )}
        {["SENT", "VIEWED", "PARTIALLY_SIGNED", "EXPIRED"].includes(status) && (
          <Button variant="outline" disabled={busy !== null} onClick={() =>
            run("resend", `/api/admin/contracts/${dispatchId}/resend`, "سيتم إصدار روابط توقيع جديدة وإلغاء الروابط القديمة. متابعة؟")
          }>
            {spinning("resend")} <RotateCcw className="me-1 h-4 w-4" /> إعادة إرسال بروابط جديدة
          </Button>
        )}
        {["SENT", "VIEWED", "PARTIALLY_SIGNED", "EXPIRED"].includes(status) && (
          <Button variant="outline" disabled={busy !== null} onClick={() =>
            run("annex", `/api/admin/contracts/${dispatchId}/annex`, "سيتم إنشاء مسودة ملحق تعديلي مرتبط بهذه الاتفاقية بنفس بيانات الطرفين. متابعة؟")
          }>
            {spinning("annex")} <FilePlus2 className="me-1 h-4 w-4" /> إنشاء ملحق تعديلي
          </Button>
        )}
        {status === "SIGNED" && (
          <Button variant="outline" disabled={busy !== null} onClick={() =>
            run("annex", `/api/admin/contracts/${dispatchId}/annex`, "هذه الاتفاقية موقّعة ومختومة ولا يمكن تعديلها. سيتم إنشاء ملحق تعديلي جديد بنفس بيانات الطرفين. متابعة؟")
          }>
            {spinning("annex")} <FilePlus2 className="me-1 h-4 w-4" /> إنشاء ملحق تعديلي (الطريقة القانونية الوحيدة للتعديل)
          </Button>
        )}
        {["DRAFT", "SENT", "VIEWED", "PARTIALLY_SIGNED", "EXPIRED"].includes(status) && (
          <Button variant="destructive" disabled={busy !== null} onClick={() =>
            run("revoke", `/api/admin/contracts/${dispatchId}/revoke`, "سيتم إلغاء هذه الاتفاقية وإبطال جميع روابط التوقيع فوراً. متابعة؟")
          }>
            {spinning("revoke")} <Ban className="me-1 h-4 w-4" /> إلغاء الاتفاقية
          </Button>
        )}
      </div>
      {notice && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p>}
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
