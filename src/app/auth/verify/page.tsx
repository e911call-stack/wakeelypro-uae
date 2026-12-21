"use client";

/**
 * Magic-link landing page.
 *
 * The magic-link email contains a URL like:
 *   https://example.com/auth/verify?token=123456&email=user@example.com
 *
 * This page reads those params and calls /api/auth/email-otp/verify.
 * If the link is missing the token (some email clients strip query
 * strings), it shows the OTP-entry form so the user can paste the
 * 6-digit code from the email instead.
 */
import {Suspense, useEffect, useState, useCallback} from "react";
import {useRouter, useSearchParams} from "next/navigation";
import {Card, CardBody} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {Field, Input} from "@/components/ui/input";
import {Alert} from "@/components/ui/alert";
import {useLocale} from "@/lib/locale-provider";
import {showToast} from "@/components/ui/toast";
import {Scale, KeyRound, Check} from "lucide-react";

export default function VerifyPage() {
  return (
    <Suspense fallback={<div className="container-page max-w-md py-16 text-center text-ink-500" />}>
      <VerifyForm />
    </Suspense>
  );
}

function VerifyForm() {
  const { t, locale } = useLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const tokenFromUrl = searchParams.get("token");
  const emailFromUrl = searchParams.get("email");
  const [loading, setLoading] = useState(false);
  const [manualCode, setManualCode] = useState("");
  const [autoTried, setAutoTried] = useState(false);

  const submit = useCallback(async (code: string, email: string) => {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/email-otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, token: code }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        const reason = j.error === "too_many_attempts"
          ? (locale === "ar" ? "محاولات كثيرة. اطلب رابطاً جديداً." : "Too many attempts. Request a new link.")
          : (locale === "ar" ? "رمز غير صالح أو منتهي" : "Invalid or expired code");
        showToast({ variant: "danger", title: reason });
        // Send them back to the login page to request a fresh code.
        setTimeout(() => router.push("/auth/login"), 1500);
        return;
      }
      const data = await res.json();
      showToast({ variant: "success", title: locale === "ar" ? "مرحباً بك" : "Welcome" });
      router.push(data.user?.role === "LAWYER" ? "/lawyer/dashboard" : "/dashboard");
    } catch {
      showToast({ variant: "danger", title: locale === "ar" ? "فشل التحقق" : "Verification failed" });
    } finally {
      setLoading(false);
    }
  }, [locale, router]);

  // Auto-submit when both token + email are present in the URL.
  useEffect(() => {
    if (autoTried || !tokenFromUrl || !emailFromUrl) return;
    setAutoTried(true);
    void submit(tokenFromUrl, emailFromUrl);
  }, [autoTried, tokenFromUrl, emailFromUrl, submit]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailFromUrl || !manualCode.match(/^\d{6,8}$/)) return;
    void submit(manualCode, emailFromUrl);
  };

  return (
    <div className="container-page max-w-md py-16">
      <div className="mb-8 text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-brand-600 to-brand-500 text-white shadow-lg">
          <Scale className="h-7 w-7" />
        </div>
        <h1 className="mt-4 text-2xl font-extrabold text-ink-900">
          {locale === "ar" ? "تأكيد تسجيل الدخول" : "Confirm login"}
        </h1>
        <p className="mt-1 text-sm text-ink-600">
          {locale === "ar" ? "نتحقق من رابط الدخول..." : "Verifying your login link..."}
        </p>
      </div>

      <Card>
        <CardBody>
          {loading ? (
            <div className="py-8 text-center">
              <KeyRound className="mx-auto h-8 w-8 animate-pulse text-ink-400" />
              <p className="mt-3 text-sm text-ink-500">
                {locale === "ar" ? "جارٍ التحقق..." : "Verifying..."}
              </p>
            </div>
          ) : emailFromUrl && !tokenFromUrl ? (
            <form onSubmit={handleManualSubmit} className="space-y-4">
              <Field label={locale === "ar" ? "أدخل الرمز المرسل إلى بريدك" : "Enter the code sent to your email"} required>
                <Input
                  type="text"
                  inputMode="numeric"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value.replace(/\D/g, "").slice(0, 8))}
                  placeholder="123456"
                  className="text-center text-2xl tracking-widest"
                  autoFocus
                  maxLength={8}
                />
              </Field>
              <Alert variant="info">
                <div className="text-xs">
                  {locale === "ar"
                    ? "لم يصل الرابط؟ انسخ الرمز من البريد الإلكتروني."
                    : "Link not working? Copy the code from your email instead."}
                </div>
              </Alert>
              <Button type="submit" className="w-full" size="lg" icon={<Check className="h-4 w-4" />}>
                {t.auth?.verify ?? (locale === "ar" ? "تحقق" : "Verify")}
              </Button>
            </form>
          ) : !emailFromUrl ? (
            <div className="space-y-4 text-center">
              <Alert variant="danger">
                {locale === "ar" ? "الرابط غير مكتمل." : "The link is incomplete."}
              </Alert>
              <Button variant="outline" onClick={() => router.push("/auth/login")}>
                {locale === "ar" ? "العودة لتسجيل الدخول" : "Back to login"}
              </Button>
            </div>
          ) : null}
        </CardBody>
      </Card>
    </div>
  );
}
