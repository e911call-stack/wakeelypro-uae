"use client";

import { useEffect, useState, useCallback } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, RefreshCw, ChevronLeft, ChevronRight } from "lucide-react";

/**
 * Status filter chips + paginated payments table.
 * Fetches from /api/attorney/finance/payments (scoped to the logged-in lawyer).
 */
type Status = "PAID" | "PENDING" | "REFUNDED" | "FAILED" | "ALL";

const STATUSES: { value: Status; ar: string; en: string; tone: "success" | "warning" | "danger" | "neutral" }[] = [
  { value: "ALL", ar: "الكل", en: "All", tone: "neutral" },
  { value: "PAID", ar: "مدفوع", en: "Paid", tone: "success" },
  { value: "PENDING", ar: "قيد المعالجة", en: "Pending", tone: "warning" },
  { value: "REFUNDED", ar: "مسترد", en: "Refunded", tone: "danger" },
  { value: "FAILED", ar: "فشل", en: "Failed", tone: "neutral" },
];

type Payment = {
  id: string;
  amountFils: number;
  currency: string;
  status: string;
  kind: string;
  paymentRef: string | null;
  createdAt: string;
  consultationId: string | null;
  appointmentId: string | null;
  clientName: string | null;
  documentTitle: string | null;
  appointmentStartAt: string | null;
};

const toneFor: Record<string, "success" | "warning" | "danger" | "neutral"> = {
  PAID: "success",
  PENDING: "warning",
  REFUNDED: "danger",
  FAILED: "neutral",
};

function formatAed(fils: number): string {
  const aed = fils / 100;
  return aed.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 3 });
}

export function AttorneyPaymentsTable({
  isAr,
  initialStatus = "ALL",
}: {
  isAr: boolean;
  initialStatus?: Status;
}) {
  const [status, setStatus] = useState<Status>(initialStatus);
  const [page, setPage] = useState(1);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: "20",
      });
      if (status !== "ALL") params.set("status", status);
      const res = await fetch(`/api/attorney/finance/payments?${params}`);
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j?.message || j?.error || `HTTP ${res.status}`);
      }
      const j = await res.json();
      setPayments(j.payments ?? []);
      setTotal(j.total ?? 0);
      setTotalPages(j.totalPages ?? 1);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [page, status]);

  useEffect(() => {
    void load();
  }, [load]);

  // Reset to page 1 when status changes
  useEffect(() => {
    setPage(1);
  }, [status]);

  const t = (ar: string, en: string) => (isAr ? ar : en);

  return (
    <div className="flex flex-col">
      {/* Status filter chips */}
      <div className="flex flex-wrap gap-2 border-b border-ink-200 p-3">
        {STATUSES.map((s) => {
          const active = status === s.value;
          return (
            <button
              key={s.value}
              type="button"
              onClick={() => setStatus(s.value)}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? "border-brand-500 bg-brand-50 text-brand-800"
                  : "border-ink-200 bg-white text-ink-700 hover:bg-ink-50"
              }`}
            >
              {isAr ? s.ar : s.en}
            </button>
          );
        })}
        <Button
          variant="outline"
          size="sm"
          className="ml-auto"
          onClick={load}
          disabled={loading}
          icon={<RefreshCw className="h-3.5 w-3.5" />}
        >
          {t("تحديث", "Refresh")}
        </Button>
      </div>

      {/* Error */}
      {error && (
        <div className="border-b border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {t("خطأ:", "Error:")} {error}
        </div>
      )}

      {/* Loading */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-ink-500">
          <Loader2 className="h-5 w-5 animate-spin" />
          {t("جاري التحميل...", "Loading...")}
        </div>
      ) : payments.length === 0 ? (
        <div className="py-16 text-center text-ink-500">
          {t("لا توجد مدفوعات بهذه الحالة.", "No payments with this status.")}
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-ink-200 bg-ink-50 text-xs font-semibold uppercase tracking-wide text-ink-500">
                  <th className="px-4 py-3 text-start">{t("التاريخ", "Date")}</th>
                  <th className="px-4 py-3 text-start">{t("العميل", "Client")}</th>
                  <th className="px-4 py-3 text-start">{t("المرتبط", "Linked to")}</th>
                  <th className="px-4 py-3 text-start">{t("المرجع", "Payment ref")}</th>
                  <th className="px-4 py-3 text-end">{t("المبلغ", "Amount")}</th>
                  <th className="px-4 py-3 text-center">{t("الحالة", "Status")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {payments.map((p) => (
                  <PaymentRow key={p.id} p={p} isAr={isAr} />
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="divide-y divide-ink-100 sm:hidden">
            {payments.map((p) => (
              <PaymentCard key={p.id} p={p} isAr={isAr} />
            ))}
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between border-t border-ink-200 px-4 py-3 text-xs text-ink-500">
            <span>
              {t(`إجمالي ${total} دفعة`, `${total} payments total`)}
              {" · "}
              {t(`صفحة ${page} من ${totalPages}`, `page ${page} of ${totalPages}`)}
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                icon={<ChevronRight className="h-3.5 w-3.5" />}
              >
                {t("السابق", "Prev")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                icon={<ChevronLeft className="h-3.5 w-3.5" />}
              >
                {t("التالي", "Next")}
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function PaymentRow({ p, isAr }: { p: Payment; isAr: boolean }) {
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const linkedTo = p.consultationId
    ? t("استشارة", "Consultation") + (p.documentTitle ? ` — ${p.documentTitle.slice(0, 30)}` : "")
    : p.appointmentId
    ? t("موعد", "Appointment") + (p.appointmentStartAt ? ` — ${new Date(p.appointmentStartAt).toLocaleDateString(isAr ? "ar" : "en")}` : "")
    : t("—", "—");

  return (
    <tr className="hover:bg-ink-50">
      <td className="px-4 py-3 text-xs text-ink-600">
        {new Date(p.createdAt).toLocaleString(isAr ? "ar" : "en", { year: "numeric", month: "short", day: "numeric" })}
      </td>
      <td className="px-4 py-3 font-medium text-ink-900">{p.clientName ?? t("—", "—")}</td>
      <td className="px-4 py-3 text-xs text-ink-600">{linkedTo}</td>
      <td className="px-4 py-3 text-xs text-ink-500" dir="ltr">{p.paymentRef ?? "—"}</td>
      <td className="px-4 py-3 text-end font-bold text-ink-900">
        {formatAed(p.amountFils)} <span className="text-xs font-medium text-ink-500">{p.currency}</span>
      </td>
      <td className="px-4 py-3 text-center">
        <Badge tone={toneFor[p.status] ?? "neutral"}>{p.status}</Badge>
      </td>
    </tr>
  );
}

function PaymentCard({ p, isAr }: { p: Payment; isAr: boolean }) {
  const t = (ar: string, en: string) => (isAr ? ar : en);
  return (
    <div className="p-4">
      <div className="flex items-center justify-between">
        <span className="font-bold text-ink-900">{formatAed(p.amountFils)} {p.currency}</span>
        <Badge tone={toneFor[p.status] ?? "neutral"}>{p.status}</Badge>
      </div>
      <div className="mt-1 text-xs text-ink-600">
        {p.clientName ?? t("عميل غير معروف", "Unknown client")}
      </div>
      <div className="mt-1 text-xs text-ink-500">
        {new Date(p.createdAt).toLocaleString(isAr ? "ar" : "en")}
      </div>
      {p.paymentRef && (
        <div className="mt-1 text-xs text-ink-400" dir="ltr">Payment: {p.paymentRef}</div>
      )}
    </div>
  );
}
