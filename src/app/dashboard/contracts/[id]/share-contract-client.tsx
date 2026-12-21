"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Send, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface LawyerOption {
  id: string;
  userId: string;
  name: string;
  barNumber: string;
  specialties: string[];
}

interface Props {
  contractId: string;
  contractNumber: string;
  templateName: string;
  riskLevel: string;
  locale: string;
}

export function ShareContractClient({
  contractId,
  contractNumber,
  templateName,
  riskLevel,
  locale,
}: Props) {
  const isAr = locale === "ar";
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [lawyers, setLawyers] = useState<LawyerOption[]>([]);
  const [selectedLawyerId, setSelectedLawyerId] = useState<string>("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [fetchingLawyers, setFetchingLawyers] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setFetchingLawyers(true);
    setError(null);
    fetch("/api/lawyers?limit=50")
      .then((res) => {
        if (cancelled) return;
        if (!res.ok) throw new Error("Failed to load lawyers");
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        setLawyers(data.lawyers ?? []);
      })
      .catch(() => {
        if (!cancelled)
          setError(
            isAr
              ? "فشل تحميل قائمة المحامين"
              : "Failed to load lawyers list"
          );
      })
      .finally(() => {
        if (!cancelled) setFetchingLawyers(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, isAr]);

  const handleSubmit = async () => {
    if (!selectedLawyerId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/user/contracts/${contractId}/share`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lawyerId: selectedLawyerId,
          message: message.trim() || undefined,
        }),
      });

      if (res.status === 401) {
        router.push("/auth/login");
        return;
      }

      const data = await res.json();
      if (!res.ok) {
        const msg =
          data.error === "lawyer_not_found"
            ? isAr
              ? "المحامي غير موجود"
              : "Lawyer not found"
            : data.error === "invalid_status"
              ? isAr
                ? "لا يمكن مشاركة العقد في حالته الحالية"
                : "Cannot share contract in current status"
              : data.error === "rate_limited"
                ? isAr
                  ? "تم تجاوز عدد المحاولات المسموحة، حاول لاحقاً"
                  : "Rate limit exceeded, try again later"
                : isAr
                  ? "حدث خطأ"
                  : "An error occurred";
        setError(msg);
        return;
      }

      // Success
      setOpen(false);
      setSelectedLawyerId("");
      setMessage("");
      router.refresh();
    } catch {
      setError(
        isAr ? "حدث خطأ في الاتصال" : "Connection error"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Button
        icon={<Send className="h-4 w-4" />}
        onClick={() => setOpen(true)}
      >
        {isAr ? "إرسال لمحامٍ" : "Send to Lawyer"}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {isAr ? "إرسال العقد لمحامٍ" : "Send Contract to Lawyer"}
            </DialogTitle>
            <DialogDescription>
              {isAr
                ? `سيتم إرسال العقد "${templateName}" (${contractNumber}) لمحامٍ مرخص لمراجعته. اختر المحامي وأضف رسالة اختيارية.`
                : `Contract "${templateName}" (${contractNumber}) will be sent to a licensed lawyer for review. Choose a lawyer and add an optional message.`}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Risk level indicator */}
            <div
              className={`rounded-lg border px-3 py-2 text-sm ${
                riskLevel === "high"
                  ? "border-rose-200 bg-rose-50 text-rose-800"
                  : riskLevel === "medium"
                    ? "border-amber-200 bg-amber-50 text-amber-800"
                    : "border-emerald-200 bg-emerald-50 text-emerald-800"
              }`}
            >
              {isAr
                ? `مستوى المخاطر: ${riskLevel === "high" ? "مرتفع" : riskLevel === "medium" ? "متوسط" : "منخفض"}`
                : `Risk level: ${riskLevel === "high" ? "High" : riskLevel === "medium" ? "Medium" : "Low"}`}
            </div>

            {/* Lawyer select */}
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-ink-800">
                {isAr ? "اختر المحامي" : "Choose a Lawyer"} <span className="text-rose-500">*</span>
              </label>
              {fetchingLawyers ? (
                <div className="flex items-center gap-2 text-sm text-ink-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {isAr ? "جارٍ التحميل..." : "Loading..."}
                </div>
              ) : lawyers.length === 0 ? (
                <p className="text-sm text-ink-500">
                  {isAr
                    ? "لا يوجد محامون متاحون حالياً"
                    : "No lawyers available at the moment"}
                </p>
              ) : (
                <Select
                  value={selectedLawyerId}
                  onValueChange={setSelectedLawyerId}
                >
                  <SelectTrigger className="w-full rounded-lg border border-ink-200 bg-white px-3 py-2.5 text-sm">
                    <SelectValue
                      placeholder={
                        isAr ? "-- اختر محامياً --" : "-- Select a lawyer --"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent className="max-h-60 overflow-y-auto">
                    {lawyers.map((l) => (
                      <SelectItem key={l.id} value={l.id}>
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{l.name}</span>
                          <span className="text-xs text-ink-400">
                            {l.barNumber}
                          </span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            {/* Message textarea */}
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-ink-800">
                {isAr ? "رسالة للمحامي (اختياري)" : "Message to lawyer (optional)"}
              </label>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={3}
                className="w-full rounded-lg border border-ink-200 bg-white px-3 py-2.5 text-sm text-ink-900 placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-brand-200 focus:border-brand-400 resize-y"
                placeholder={
                  isAr
                    ? "أضف أي ملاحظات أو أسئلة للمحامي..."
                    : "Add any notes or questions for the lawyer..."
                }
              />
            </div>

            {/* Error */}
            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                {error}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={loading}
            >
              {isAr ? "إلغاء" : "Cancel"}
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={loading || !selectedLawyerId}
              icon={loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            >
              {loading
                ? isAr
                  ? "جارٍ الإرسال..."
                  : "Sending..."
                : isAr
                  ? "إرسال"
                  : "Send"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
