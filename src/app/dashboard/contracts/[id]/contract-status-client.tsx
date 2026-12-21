"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Printer, ChevronDown, Send, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

type ContractStatus = "draft" | "under_review" | "approved" | "signed" | "expired" | "voided";

const STATUS_LABELS: Record<ContractStatus, { ar: string; en: string }> = {
  draft: { ar: "مسودة", en: "Draft" },
  under_review: { ar: "قيد المراجعة", en: "Under Review" },
  approved: { ar: "مُوافق عليه", en: "Approved" },
  signed: { ar: "موقّع", en: "Signed" },
  expired: { ar: "منتهي", en: "Expired" },
  voided: { ar: "ملغى", en: "Voided" },
};

const ALLOWED_TRANSITIONS: Record<string, ContractStatus[]> = {
  draft: ["under_review", "voided"],
  under_review: ["approved", "voided"],
  approved: ["signed", "voided"],
  signed: ["voided"],
  expired: ["voided"],
  voided: [],
};

export function ContractStatusClient({
  contractId,
  currentStatus,
  locale,
}: {
  contractId: string;
  currentStatus: ContractStatus;
  locale: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const isAr = locale === "ar";

  const transitions = ALLOWED_TRANSITIONS[currentStatus] ?? [];
  if (transitions.length === 0) return null;

  const handleChangeStatus = async (status: ContractStatus) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/user/contracts/${contractId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const data = await res.json();
        alert(data.error === "invalid_transition"
          ? isAr
            ? "لا يمكن الانتقال إلى هذه الحالة"
            : "Cannot transition to this status"
          : isAr
            ? "حدث خطأ"
            : "An error occurred");
        return;
      }
      router.refresh();
    } catch {
      alert(isAr ? "حدث خطأ في الاتصال" : "Connection error");
    } finally {
      setLoading(false);
      setOpen(false);
    }
  };

  return (
    <div className="relative">
      <Button
        variant="outline"
        iconEnd={<ChevronDown className="h-4 w-4" />}
        onClick={() => setOpen((o) => !o)}
        disabled={loading}
      >
        {isAr ? "تغيير الحالة" : "Change Status"}
      </Button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute end-0 z-20 mt-2 w-48 overflow-hidden rounded-xl border border-ink-200 bg-white py-1 shadow-lg">
            {transitions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => handleChangeStatus(s)}
                disabled={loading}
                className="flex w-full items-center gap-2 px-4 py-2 text-sm text-ink-700 hover:bg-ink-50 disabled:opacity-50"
              >
                {isAr ? STATUS_LABELS[s].ar : STATUS_LABELS[s].en}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export function PrintButton({
  html,
  locale,
}: {
  html: string;
  locale: string;
}) {
  const handlePrint = () => {
    const win = window.open("", "_blank");
    if (win) {
      win.document.write(html);
      win.document.close();
      win.focus();
      setTimeout(() => win.print(), 500);
    }
  };

  return (
    <Button
      variant="outline"
      icon={<Printer className="h-4 w-4" />}
      onClick={handlePrint}
    >
      {locale === "ar" ? "طباعة" : "Print"}
    </Button>
  );
}

/**
 * Review submission panel for assigned lawyers.
 * Shown when the current user is the reviewer and the contract is under_review.
 */
export function LawyerReviewPanel({
  contractId,
  locale,
}: {
  contractId: string;
  locale: string;
}) {
  const router = useRouter();
  const isAr = locale === "ar";
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (notes.trim().length < 10) {
      setError(
        isAr
          ? "يرجى كتابة 10 أحرف على الأقل"
          : "Please write at least 10 characters"
      );
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/user/contracts/${contractId}/review`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes: notes.trim() }),
      });
      if (!res.ok) {
        const data = await res.json();
        const msg =
          data.error === "forbidden"
            ? isAr
              ? "غير مصرح به"
              : "Forbidden"
            : data.error === "invalid_status"
              ? isAr
                ? "حالة العقد لا تسمح بالمراجعة"
                : "Contract status does not allow review"
              : isAr
                ? "حدث خطأ"
                : "An error occurred";
        setError(msg);
        return;
      }
      router.refresh();
    } catch {
      setError(isAr ? "حدث خطأ في الاتصال" : "Connection error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mb-6 rounded-xl border border-brand-200 bg-brand-50 p-5">
      <h3 className="text-base font-bold text-brand-800">
        {isAr ? "إرسال ملاحظات المراجعة" : "Submit Review Notes"}
      </h3>
      <p className="mt-1 text-sm text-brand-700">
        {isAr
          ? "أنت المحامي المكلف بمراجعة هذا العقد. أضف ملاحظاتك أدناه ثم اضغط إرسال."
          : "You are the assigned reviewer for this contract. Add your notes below and click submit."}
      </p>

      <div className="mt-3">
        <label className="mb-1.5 block text-sm font-semibold text-ink-800">
          {isAr ? "ملاحظات المراجعة" : "Review Notes"} <span className="text-rose-500">*</span>
        </label>
        <textarea
          value={notes}
          onChange={(e) => {
            setNotes(e.target.value);
            setError(null);
          }}
          rows={4}
          className="w-full rounded-lg border border-ink-200 bg-white px-3 py-2.5 text-sm text-ink-900 placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-brand-200 focus:border-brand-400 resize-y"
          placeholder={
            isAr
              ? "اكتب ملاحظاتك حول العقد هنا..."
              : "Write your review notes about the contract here..."
          }
        />
        {error && (
          <p className="mt-1 text-xs text-rose-600">{error}</p>
        )}
      </div>

      <div className="mt-4">
        <Button
          onClick={handleSubmit}
          disabled={loading || notes.trim().length < 10}
          icon={loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        >
          {loading
            ? isAr
              ? "جارٍ الإرسال..."
              : "Submitting..."
            : isAr
              ? "إرسال المراجعة"
              : "Submit Review"}
        </Button>
      </div>
    </div>
  );
}
