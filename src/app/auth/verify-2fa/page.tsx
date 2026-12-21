"use client";

/**
 * /auth/verify-2fa — second-factor challenge page.
 *
 * Shown when an account with 2FA enabled logs in: the session JWT carries
 * twoFaPending=true and /admin/* redirects here until a valid TOTP (or a
 * one-time backup code) is provided. On success the API re-issues the
 * session cookie with twoFaDone=true and we continue to the callback.
 */
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { useLocale } from "@/lib/locale-provider";
import { showToast } from "@/components/ui/toast";
import { ShieldCheck, Lock } from "lucide-react";

export default function Verify2FAPage() {
  return (
    <Suspense fallback={<div className="container-page max-w-md py-16 text-center text-ink-500" />}>
      <Verify2FAForm />
    </Suspense>
  );
}

function Verify2FAForm() {
  const { locale } = useLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || "/admin";
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);

  const t = (ar: string, en: string) => (locale === "ar" ? ar : en);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const clean = code.replace(/\s/g, "");
    if (!/^\d{6}$/.test(clean) && !/^[A-Z2-7]{4}-[A-Z2-7]{4}$/i.test(clean)) return;
    setLoading(true);
    try {
      const res = await fetch("/api/auth/2fa/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: clean }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        const msg =
          j.error === "rate_limited"
            ? t("محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة.", "Too many attempts. Wait a moment and try again.")
            : t("رمز غير صالح. حاول مرة أخرى.", "Invalid code. Try again.");
        showToast({ variant: "danger", title: msg });
        return;
      }
      showToast({ variant: "success", title: t("تم التحقق بنجاح", "Verified") });
      router.push(callbackUrl.startsWith("/admin") ? callbackUrl : "/admin");
      router.refresh();
    } catch {
      showToast({ variant: "danger", title: t("فشل التحقق", "Verification failed") });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="container-page max-w-md py-16" dir={locale === "ar" ? "rtl" : "ltr"}>
      <div className="mb-8 text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-brand-600 to-brand-500 text-white shadow-lg">
          <ShieldCheck className="h-7 w-7" />
        </div>
        <h1 className="mt-4 text-2xl font-extrabold text-ink-900">
          {t("التحقق بخطوتين", "Two-Factor Verification")}
        </h1>
        <p className="mt-1 text-sm text-ink-600">
          {t(
            "أدخل الرمز المكوّن من 6 أرقام من تطبيق المصادقة، أو أحد رموز الاسترداد.",
            "Enter the 6-digit code from your authenticator app, or a backup code.",
          )}
        </p>
      </div>

      <Card>
        <CardBody>
          <form onSubmit={submit} className="space-y-4">
            <Field label={t("رمز التحقق", "Verification code")}>
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="123456"
                inputMode="text"
                autoComplete="one-time-code"
                className="text-center text-2xl tracking-widest"
                autoFocus
                dir="ltr"
              />
            </Field>
            <Button type="submit" className="w-full" size="lg" disabled={loading} icon={<Lock className="h-4 w-4" />}>
              {loading ? t("جارٍ التحقق...", "Verifying...") : t("تحقق", "Verify")}
            </Button>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}
