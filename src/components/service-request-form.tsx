"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";

interface Props {
  locale: "ar" | "en";
  serviceTitle: string;
  serviceRef: string;
  initial: { name: string; email: string; phone: string };
}

const MSG = {
  ar: {
    contactTitle: "بيانات التواصل",
    contactHint: "سنستخدم هذه البيانات للرد على طلبك فقط.",
    name: "الاسم الكامل",
    email: "البريد الإلكتروني",
    emailHint: "مرتبط بحسابك ولا يمكن تغييره هنا.",
    phone: "رقم الهاتف",
    phoneHint: "أدخل رقمك مع رمز الدولة، مثال: +971 7X XXX XXXX. سيُحفظ في حسابك.",
    detailsTitle: "تفاصيل الطلب",
    details: "وصف مختصر لحالتك",
    detailsHint: "اختياري. كلما كانت التفاصيل أوضح، كان الرد أدق. (حتى 3000 حرف)",
    required: "حقول مطلوبة",
    submit: "إرسال الطلب",
    sending: "جارٍ الإرسال...",
    note: "لا يتم دفع أي مبلغ الآن. سنراجع طلبك ونتواصل معك لتحديد الخطوات التالية.",
    sentTitle: "تم استلام طلبك",
    sent: "سنتواصل معك على البريد الإلكتروني أو الهاتف الذي أدخلته.",
    err: "تعذر إرسال الطلب. تحقق من البيانات وحاول مرة أخرى.",
    rate: "طلبات كثيرة في وقت قصير. حاول لاحقاً.",
  },
  en: {
    contactTitle: "Contact details",
    contactHint: "We use these details only to respond to your request.",
    name: "Full name",
    email: "Email",
    emailHint: "Linked to your account and cannot be changed here.",
    phone: "Phone number",
    phoneHint: "Include the country code, for example +971 7X XXX XXXX. Saved to your account.",
    detailsTitle: "Request details",
    details: "Brief description of your matter",
    detailsHint: "Optional. The more detail you share, the more precise our response. (Up to 3000 characters)",
    required: "Required fields",
    submit: "Send request",
    sending: "Sending...",
    note: "No payment is taken now. We will review your request and contact you about the next steps.",
    sentTitle: "We received your request",
    sent: "We will contact you at the email address or phone number you provided.",
    err: "We could not send the request. Check your details and try again.",
    rate: "Too many requests in a short time. Please try again later.",
  },
};

export function ServiceRequestForm({ locale, serviceTitle, serviceRef, initial }: Props) {
  const m = MSG[locale];
  const dir = locale === "ar" ? "rtl" : "ltr";
  const [form, setForm] = useState(initial);
  const [details, setDetails] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error" | "rate">("idle");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("sending");
    try {
      const r = await fetch("/api/service-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serviceTitle, serviceRef, locale, details, ...form }),
      });
      if (r.ok) return setStatus("sent");
      setStatus(r.status === 429 ? "rate" : "error");
    } catch {
      setStatus("error");
    }
  }

  if (status === "sent") {
    return (
      <div dir={dir} className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
        <p className="text-lg font-bold text-emerald-900">{m.sentTitle}</p>
        <p className="mt-2 text-sm text-emerald-800">{m.sent}</p>
      </div>
    );
  }

  const fieldClass = "mt-2 border-2 border-ink-300 bg-white text-base font-medium text-ink-900 placeholder:text-ink-400 focus-visible:border-brand-600";
  const labelClass = "text-sm font-bold text-ink-900";
  const hintClass = "mt-2 text-sm text-ink-600";

  return (
    <form onSubmit={submit} dir={dir} className="space-y-8">
      <fieldset className="space-y-5">
        <legend className="text-lg font-extrabold text-ink-900">{m.contactTitle}</legend>
        <p className="-mt-3 text-sm font-medium text-ink-600">{m.contactHint}</p>

        <div>
          <Label htmlFor="sr-name" className={labelClass}>{m.name}</Label>
          <Input id="sr-name" required minLength={2} autoComplete="name" className={fieldClass}
            value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <Label htmlFor="sr-email" className={labelClass}>{m.email}</Label>
            <Input id="sr-email" type="email" readOnly autoComplete="email" dir="ltr"
              className={`${fieldClass} bg-ink-50 text-ink-700`}
              value={form.email} />
            <p className={hintClass}>{m.emailHint}</p>
          </div>
          <div>
            <Label htmlFor="sr-phone" className={labelClass}>{m.phone}</Label>
            <Input id="sr-phone" type="tel" required autoComplete="tel" dir="ltr" className={fieldClass}
              value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <p className={hintClass}>{m.phoneHint}</p>
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-5 border-t-2 border-ink-200 pt-8">
        <legend className="text-lg font-extrabold text-ink-900">{m.detailsTitle}</legend>
        <div>
          <Label htmlFor="sr-details" className={labelClass}>{m.details}</Label>
          <Textarea id="sr-details" rows={6} maxLength={3000} className={fieldClass}
            value={details} onChange={(e) => setDetails(e.target.value)} />
          <p className={hintClass}>{m.detailsHint}</p>
        </div>
      </fieldset>

      {status === "error" && <Alert variant="danger">{m.err}</Alert>}
      {status === "rate" && <Alert variant="warning">{m.rate}</Alert>}

      <div className="border-t-2 border-ink-200 pt-6">
        <Button type="submit" size="lg"
          className="h-14 w-full rounded-xl bg-brand-600 text-lg font-extrabold text-white shadow-lg shadow-brand-600/30 hover:bg-brand-700 sm:w-auto sm:px-10"
          disabled={status === "sending"}>
          {status === "sending" ? m.sending : m.submit}
        </Button>
        <p className="mt-3 text-sm font-medium leading-relaxed text-ink-600">{m.note}</p>
      </div>
    </form>
  );
}
