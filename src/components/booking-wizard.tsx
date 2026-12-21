"use client";

import {useState, useCallback, useEffect} from "react";
import {useRouter} from "next/navigation";
import {useLocale} from "@/lib/locale-provider";
import {Button} from "@/components/ui/button";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {Calendar, Clock, Info, CheckCircle2, Copy} from "lucide-react";
import {CONSULTATION_PRICE} from "@/lib/payments/shared";

interface Slot {
  start: string;
  end: string;
}

interface BookingWizardProps {
  lawyerId: string;
  lawyerName: string;
}

type Step = "slots" | "intake" | "payment";

const MATTER_TYPES = [
  { value: "labor", ar: "قانون العمل", en: "Labor" },
  { value: "rental", ar: "قانون الإيجار", en: "Rental" },
  { value: "family", ar: "قانون الأسرة", en: "Family" },
  { value: "criminal", ar: "قضايا جنائية", en: "Criminal" },
  { value: "commercial", ar: "قانون تجاري", en: "Commercial" },
  { value: "traffic", ar: "المرور", en: "Traffic" },
  { value: "consumer", ar: "حماية المستهلك", en: "Consumer" },
  { value: "general", ar: "أخرى", en: "General" },
];

export function BookingWizard({ lawyerId, lawyerName }: BookingWizardProps) {
  const { locale, t: _dict } = useLocale();
  // Stable per-locale translator — a fresh arrow per render made every
  // useCallback that depends on `t` re-memoize (and re-fetch) each render.
  const t = useCallback((ar: string, en: string) => (locale === "ar" ? ar : en), [locale]);
  const router = useRouter();

  const [step, setStep] = useState<Step>("slots");
  const [slots, setSlots] = useState<Slot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [matterType, setMatterType] = useState("");
  const [city, setCity] = useState("");
  const [urgency, setUrgency] = useState("");
  const [budget, setBudget] = useState("");
  const [description, setDescription] = useState("");

  const [result, setResult] = useState<{
    appointmentId: string;
    paymentRef: string;
    amount: number;
    checkoutUrl: string | null;
    provider: string | null;
    bankIban: string | null;
    merchantName: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);

  const fetchSlots = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const from = new Date();
      const to = new Date();
      to.setDate(to.getDate() + 14);
      const res = await fetch(
        `/api/lawyers/${lawyerId}/availability?from=${from.toISOString()}&to=${to.toISOString()}`,
      );
      if (!res.ok) throw new Error("Failed to fetch slots");
      const data = await res.json();
      setSlots(data.slots ?? []);
    } catch {
      setError(t("فشل تحميل المواعيد", "Failed to load slots"));
    } finally {
      setLoading(false);
    }
  }, [lawyerId, t]);

  useEffect(() => { fetchSlots(); }, [fetchSlots]);

  const handleReserve = async (slot: Slot) => {
    setSelectedSlot(slot);
    setStep("intake");
  };

  const handleSubmit = async () => {
    if (!selectedSlot) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lawyerProfileId: lawyerId,
          startAt: selectedSlot.start,
          endAt: selectedSlot.end,
          matterType: matterType || undefined,
          city: city || undefined,
          urgency: urgency || undefined,
          budget: budget ? parseInt(budget) : undefined,
          description: description || undefined,
        }),
      });
      if (!res.ok) {
        const errData = await res.json();
        if (res.status === 401) {
          router.push("/auth/login");
          return;
        }
        throw new Error(errData.error ?? "Failed to create appointment");
      }
      const data = await res.json();
      setResult(data);
      setStep("payment");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t("حدث خطأ", "An error occurred"));
    } finally {
      setSubmitting(false);
    }
  };

  const copyRef = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.paymentRef);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleDateString(locale === "ar" ? "ar-AE" : "en-US", {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
  };

  const formatTime = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleTimeString(locale === "ar" ? "ar-AE" : "en-US", {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  if (step === "payment" && result) {
    return (
      <Card>
        <CardBody className="space-y-4 text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <h3 className="text-lg font-extrabold text-ink-900">
            {t("تم إنشاء الحجز!", "Booking created!")}
          </h3>
          <p className="text-sm text-ink-600">
            {result.checkoutUrl ? t("أكمل الدفع عبر بوابة دفع آمنة لتأكيد موعدك.", "Complete payment via the secure payment gateway to confirm your appointment.") : t("أكمل التحويل البنكي أدناه لتأكيد موعدك.", "Complete the bank transfer below to confirm your appointment.")}
          </p>

          <div className="rounded-xl border border-ink-200 bg-ink-50/60 p-4 text-start space-y-2">
            <div className="flex items-center gap-2 text-sm">
              <Calendar className="h-4 w-4 text-ink-500" />
              <span className="font-medium">{formatDate(selectedSlot!.start)}</span>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <Clock className="h-4 w-4 text-ink-500" />
              <span className="font-medium">{formatTime(selectedSlot!.start)} — {formatTime(selectedSlot!.end)}</span>
            </div>
          </div>

          {result.checkoutUrl ? (
            <a
              href={result.checkoutUrl}
              className="inline-flex w-full items-center justify-center rounded-xl bg-brand-600 px-5 py-3 text-sm font-extrabold text-white transition hover:bg-brand-700"
            >
              {t(`ادفع ${result.amount} درهم الآن`, `Pay ${result.amount} AED now`)}
            </a>
          ) : (
            <div className="rounded-xl border border-brand-200 bg-brand-50 p-4 text-start space-y-2">
              <p className="text-sm font-bold text-ink-900">{t("تعليمات التحويل البنكي (درهم إماراتي)", "Bank transfer instructions (AED)")}</p>
              <div className="space-y-1 text-sm">
                <p><span className="font-medium text-ink-700">{t("المستفيد:", "Beneficiary:")}</span> {result.merchantName}</p>
                {result.bankIban && (
                  <p><span className="font-medium text-ink-700">{t("حساب بنكي إماراتي (IBAN):", "UAE bank account (IBAN):")}</span> <span dir="ltr">{result.bankIban}</span></p>
                )}
                <p><span className="font-medium text-ink-700">{t("المبلغ:", "Amount:")}</span> {result.amount} {t("درهم", "AED")}</p>
                <div className="flex items-center gap-2">
                  <span className="font-medium text-ink-700">{t("رقم المرجع:", "Reference:")}</span>
                  <code className="rounded bg-white px-2 py-0.5 text-sm font-bold text-brand-700">{result.paymentRef}</code>
                  <button onClick={copyRef} className="text-ink-400 hover:text-ink-600">
                    <Copy className="h-4 w-4" />
                  </button>
                  {copied && <span className="text-xs text-emerald-600">{t("تم النسخ", "Copied")}</span>}
                </div>
              </div>
              <p className="mt-2 text-xs text-ink-500">{t("ضع رقم المرجع أعلاه في حقل مرجع التحويل", "Put the reference number above in the transfer reference field")}</p>
            </div>
          )}

          <p className="text-xs text-ink-500">
            {result.checkoutUrl ? t("سيُؤكَّد حجزك تلقائياً عند اكتمال الدفع عبر البوابة.", "Your booking is confirmed automatically once gateway payment completes.") : t("سيُؤكَّد الحجز بعد التحقق من التحويل من قبل الإدارة (عادة خلال 24 ساعة).", "Your booking is confirmed after the admin verifies the transfer (usually within 24 hours).")}
          </p>
        </CardBody>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader
        icon={<Calendar className="h-5 w-5" />}
        title={t("حجز موعد استشارة مع", "Book a consultation with") + " " + lawyerName}
        description={t("اختر موعداً يناسبك", "Pick a time that works for you")}
      />
      <CardBody>
        {error && (
          <div className="mb-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</div>
        )}

        {step === "slots" && (
          <div>
            <div className="mb-3 flex items-center gap-2 text-sm text-ink-600">
              <Info className="h-4 w-4" />
              {t("المدة: 30 دقيقة | السعر:", "Duration: 30 min | Fee:")} {CONSULTATION_PRICE} {t("درهم", "AED")}
            </div>

            {loading ? (
              <div className="flex items-center justify-center py-12">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-300 border-t-brand-600" />
              </div>
            ) : slots.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-sm text-ink-500">{t("لا توجد مواعيد متاحة حالياً", "No available slots at the moment")}</p>
              </div>
            ) : (
              <div className="grid gap-2 max-h-80 overflow-y-auto">
                {slots.map((slot) => {
                  const d = new Date(slot.start);
                  const dateStr = d.toLocaleDateString(locale === "ar" ? "ar-AE" : "en-US", {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                  });
                  const timeStr = d.toLocaleTimeString(locale === "ar" ? "ar-AE" : "en-US", {
                    hour: "2-digit",
                    minute: "2-digit",
                  });
                  return (
                    <button
                      key={slot.start}
                      onClick={() => handleReserve(slot)}
                      className="flex items-center justify-between rounded-xl border border-ink-200 bg-white p-3 text-start transition-colors hover:border-brand-300 hover:bg-brand-50"
                    >
                      <div>
                        <p className="text-sm font-semibold text-ink-900">{dateStr}</p>
                        <p className="text-xs text-ink-500">{timeStr}</p>
                      </div>
                      <Badge tone="info">{t("اختيار", "Select")}</Badge>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {step === "intake" && selectedSlot && (
          <div className="space-y-4">
            <div className="rounded-xl bg-ink-50/60 p-3 text-sm">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-ink-500" />
                <span className="font-medium">{formatDate(selectedSlot.start)}</span>
                <span className="text-ink-400">·</span>
                <Clock className="h-4 w-4 text-ink-500" />
                <span>{formatTime(selectedSlot.start)} — {formatTime(selectedSlot.end)}</span>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-ink-700">{t("نوع القضية", "Matter type")}</label>
              <select
                value={matterType}
                onChange={(e) => setMatterType(e.target.value)}
                className="w-full rounded-xl border border-ink-200 bg-white px-4 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
              >
                <option value="">{t("اختر نوع القضية", "Select matter type")}</option>
                {MATTER_TYPES.map((mt) => (
                  <option key={mt.value} value={mt.value}>
                    {locale === "ar" ? mt.ar : mt.en}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-ink-700">{t("المدينة", "City")}</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder={t("مثال: دبي", "e.g. Dubai")}
                className="w-full rounded-xl border border-ink-200 bg-white px-4 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-ink-700">{t("درجة الاستعجال", "Urgency")}</label>
              <div className="flex gap-2">
                {[
                  { value: "low", ar: "منخفضة", en: "Low" },
                  { value: "medium", ar: "متوسطة", en: "Medium" },
                  { value: "high", ar: "عالية", en: "High" },
                ].map((u) => (
                  <button
                    key={u.value}
                    type="button"
                    onClick={() => setUrgency(u.value)}
                    className={`rounded-lg border px-4 py-2 text-sm font-medium transition-colors ${
                      urgency === u.value
                        ? "border-brand-500 bg-brand-500 text-white"
                        : "border-ink-200 bg-white text-ink-700 hover:border-brand-300"
                    }`}
                  >
                    {locale === "ar" ? u.ar : u.en}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-ink-700">{t("الميزانية التقريبية (درهم)", "Estimated budget (AED)")}</label>
              <input
                type="number"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                placeholder={t("اختياري", "Optional")}
                className="w-full rounded-xl border border-ink-200 bg-white px-4 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-ink-700">{t("وصف القضية", "Case description")}</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                placeholder={t("صِف قضيتك بإيجاز...", "Briefly describe your case...")}
                className="w-full rounded-xl border border-ink-200 bg-white px-4 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
              />
            </div>

            <div className="flex gap-3">
              <Button variant="outline" onClick={() => setStep("slots")} className="flex-1">
                {t("رجوع", "Back")}
              </Button>
              <Button onClick={handleSubmit} disabled={submitting} className="flex-1">
                {submitting ? t("جاري الحجز...", "Booking...") : t("تأكيد الحجز", "Confirm booking")}
              </Button>
            </div>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
