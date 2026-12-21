"use client";

import { useState, useEffect } from "react";
import { useLocale } from "@/lib/locale-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast";
import { Calendar, Clock, ArrowLeft, XCircle } from "lucide-react";

interface Appointment {
  id: string;
  startAt: string;
  endAt: string;
  status: string;
  paymentRef: string | null;
  lawyerProfileId: string;
  payment: { status: string; paymentRef: string; amount: number } | null;
}

const STATUS_STYLES: Record<string, { tone: "warning" | "info" | "success" | "danger" | "neutral"; ar: string; en: string }> = {
  PENDING_PAYMENT: { tone: "warning", ar: "بانتظار الدفع", en: "Pending payment" },
  PAID: { tone: "info", ar: "تم تأكيد الدفع", en: "Payment confirmed" },
  CONFIRMED: { tone: "success", ar: "مؤكد", en: "Confirmed" },
  IN_PROGRESS: { tone: "info", ar: "قيد التنفيذ", en: "In progress" },
  COMPLETED: { tone: "success", ar: "مكتمل", en: "Completed" },
  CANCELLED: { tone: "neutral", ar: "ملغي", en: "Cancelled" },
  NO_SHOW: { tone: "danger", ar: "لم يحضر", en: "No show" },
};

const CANCELLABLE = new Set(["PENDING_PAYMENT", "PAID", "CONFIRMED"]);

export function AppointmentsListClient() {
  const { locale } = useLocale();
  const t = (ar: string, en: string) => locale === "ar" ? ar : en;
  const [upcoming, setUpcoming] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState<string | null>(null);

  const fetchAppointments = () => {
    fetch("/api/appointments/my")
      .then((r) => r.json())
      .then((data) => {
        setUpcoming(data.upcoming ?? []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchAppointments(); }, []);

  const handleCancel = async (id: string) => {
    if (!window.confirm(t("هل أنت متأكد من إلغاء هذا الحجز؟", "Are you sure you want to cancel this booking?"))) return;
    setCancelling(id);
    try {
      const res = await fetch(`/api/appointments/${id}`, { method: "PATCH" });
      if (res.ok) {
        fetchAppointments();
        showToast({ variant: "success", title: t("تم إلغاء الحجز بنجاح", "Booking cancelled successfully") });
      } else {
        const data = await res.json();
        showToast({ variant: "danger", title: data.error === "already_cancelled"
          ? t("تم إلغاء الحجز مسبقاً", "Already cancelled")
          : data.error === "already_completed"
          ? t("لا يمكن إلغاء حجز مكتمل", "Cannot cancel completed booking")
          : t("تعذر إلغاء الحجز", "Failed to cancel booking") });
      }
    } catch {
      showToast({ variant: "danger", title: t("تعذر إلغاء الحجز", "Failed to cancel booking") });
    } finally {
      setCancelling(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-brand-300 border-t-brand-600" />
      </div>
    );
  }

  if (upcoming.length === 0) {
    return (
      <div className="py-8 text-center">
        <p className="text-sm text-ink-500">{t("لا توجد مواعيد قادمة.", "No upcoming appointments.")}</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {upcoming.slice(0, 5).map((a) => {
        const st = STATUS_STYLES[a.status] ?? { tone: "neutral" as const, ar: a.status, en: a.status };
        const startDate = new Date(a.startAt);
        const canCancel = CANCELLABLE.has(a.status);
        return (
          <div
            key={a.id}
            className="flex items-center gap-3 rounded-xl border border-ink-200 p-3"
          >
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700">
              <Calendar className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-ink-900">
                  {startDate.toLocaleDateString(locale === "ar" ? "ar-AE" : "en-US", { dateStyle: "medium" })}
                </span>
                <Badge tone={st.tone}>{locale === "ar" ? st.ar : st.en}</Badge>
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-ink-500">
                <Clock className="h-3 w-3" />
                <span>
                  {startDate.toLocaleTimeString(locale === "ar" ? "ar-AE" : "en-US", { hour: "2-digit", minute: "2-digit" })}
                </span>
              </div>
            </div>
            {canCancel && (
              <Button
                size="sm"
                variant="destructive"
                icon={<XCircle className="h-3.5 w-3.5" />}
                onClick={() => handleCancel(a.id)}
                disabled={cancelling === a.id}
              >
                {cancelling === a.id ? t("جاري الإلغاء...", "Cancelling...") : t("إلغاء", "Cancel")}
              </Button>
            )}
            <ArrowLeft className="h-3.5 w-3.5 text-ink-400 flip-rtl" />
          </div>
        );
      })}
    </div>
  );
}
