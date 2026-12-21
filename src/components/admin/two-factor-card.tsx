"use client";

/**
 * Admin 2FA management card — setup / enable / disable TOTP.
 *
 * Flow:
 *  1. "Start setup" → POST /api/admin/2fa/setup → returns secret + otpauth URL
 *  2. Admin adds the key to their authenticator app (manual entry or the
 *     otpauth:// link) and types the live 6-digit code
 *  3. "Activate" → POST /api/admin/2fa/enable → returns 8 backup codes ONCE
 *  4. Disable requires the current TOTP or a backup code
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { showToast } from "@/components/ui/toast";
import { Smartphone, ShieldCheck, Copy } from "lucide-react";

type Props = { enabled: boolean; isAr: boolean };

export function TwoFactorCard({ enabled, isAr }: Props) {
  const router = useRouter();
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const [stage, setStage] = useState<"idle" | "setup" | "backup">(
    enabled ? "idle" : "idle",
  );
  const [secret, setSecret] = useState("");
  const [otpauth, setOtpauth] = useState("");
  const [code, setCode] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function startSetup() {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/2fa/setup", { method: "POST" });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast({ variant: "danger", title: j.message ?? t("فشل بدء الإعداد", "Setup failed") });
        return;
      }
      setSecret(j.secret);
      setOtpauth(j.otpauthUrl);
      setStage("setup");
    } finally {
      setBusy(false);
    }
  }

  async function enable() {
    if (!/^\d{6}$/.test(code.trim())) {
      showToast({ variant: "danger", title: t("أدخل رمزاً من 6 أرقام", "Enter a 6-digit code") });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/admin/2fa/enable", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim() }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast({
          variant: "danger",
          title: j.error === "invalid_code" ? t("رمز غير صالح", "Invalid code") : t("فشل التفعيل", "Enable failed"),
        });
        return;
      }
      setBackupCodes(j.backupCodes ?? []);
      setStage("backup");
      showToast({ variant: "success", title: t("تم تفعيل التحقق بخطوتين", "2FA enabled") });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    if (!code.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/2fa/disable", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim() }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast({
          variant: "danger",
          title: j.error === "invalid_code" ? t("رمز غير صالح", "Invalid code") : t("فشل التعطيل", "Disable failed"),
        });
        return;
      }
      showToast({ variant: "success", title: t("تم تعطيل التحقق بخطوتين", "2FA disabled") });
      setStage("idle");
      setCode("");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  function copySecret() {
    void navigator.clipboard.writeText(secret);
    showToast({ variant: "success", title: t("تم النسخ", "Copied") });
  }

  return (
    <Card className="mb-6">
      <CardHeader
        title={t("التحقق بخطوتين (2FA)", "Two-Factor Authentication (2FA)")}
        description={t(
          "حماية إضافية لحساب المشرف — رمز لمرة واحدة من تطبيق المصادقة بعد تسجيل الدخول.",
          "Extra protection for admin accounts — a one-time code from an authenticator app after login.",
        )}
        icon={<Smartphone className="h-5 w-5" />}
      />
      <CardBody className="space-y-4">
        <div className="flex items-center gap-2">
          <Badge tone={enabled ? "success" : "warning"}>
            {enabled ? t("مُفعّل", "Enabled") : t("غير مُفعّل", "Disabled")}
          </Badge>
        </div>

        {/* Not enabled → offer setup */}
        {!enabled && stage === "idle" && (
          <div className="space-y-3">
            <p className="text-sm text-ink-600">
              {t(
                "يُنصح بشدة بتفعيل الحماية الثنائية لحساب المشرف. ستحتاج إلى تطبيق مصادقة مثل Google Authenticator.",
                "Strongly recommended for the admin account. You'll need an authenticator app such as Google Authenticator.",
              )}
            </p>
            <Button onClick={startSetup} disabled={busy} icon={<ShieldCheck className="h-4 w-4" />}>
              {t("بدء الإعداد", "Start setup")}
            </Button>
          </div>
        )}

        {/* Setup stage → show secret, confirm code */}
        {!enabled && stage === "setup" && (
          <div className="space-y-4">
            <div>
              <p className="mb-1 text-sm font-medium text-ink-700">
                {t("1. أضف المفتاح في تطبيق المصادقة:", "1. Add this key in your authenticator app:")}
              </p>
              <div className="flex items-center gap-2">
                <code className="flex-1 break-all rounded-lg bg-ink-100 px-3 py-2 font-mono text-sm text-ink-900" dir="ltr">
                  {secret}
                </code>
                <button onClick={copySecret} className="rounded-lg border border-ink-200 p-2 hover:bg-ink-50" title={t("نسخ", "Copy")}>
                  <Copy className="h-4 w-4 text-ink-500" />
                </button>
              </div>
              {otpauth && (
                <a href={otpauth} className="mt-2 inline-block text-xs font-semibold text-brand-700 hover:underline" dir="ltr">
                  {t("فتح في تطبيق المصادقة (otpauth)", "Open in authenticator app (otpauth)")}
                </a>
              )}
            </div>
            <Field label={t("2. أدخل الرمز الحالي من التطبيق:", "2. Enter the current code from the app:")}>
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="123456"
                inputMode="numeric"
                maxLength={6}
                className="text-center text-xl tracking-widest"
                dir="ltr"
              />
            </Field>
            <div className="flex gap-2">
              <Button onClick={enable} disabled={busy} icon={<ShieldCheck className="h-4 w-4" />}>
                {t("تفعيل", "Activate")}
              </Button>
              <Button variant="ghost" onClick={() => { setStage("idle"); setCode(""); }}>
                {t("إلغاء", "Cancel")}
              </Button>
            </div>
          </div>
        )}

        {/* Backup codes stage */}
        {stage === "backup" && backupCodes.length > 0 && (
          <div className="space-y-3">
            <Alert variant="warning">
              {t(
                "احفظ رموز الاسترداد الآن — تُعرض مرة واحدة فقط! كل رمز يعمل مرة واحدة عند فقدان جهازك.",
                "Save these backup codes now — they are shown ONCE! Each works a single time if you lose your device.",
              )}
            </Alert>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {backupCodes.map((c) => (
                <code key={c} className="rounded-lg bg-ink-100 px-3 py-2 text-center font-mono text-sm text-ink-900" dir="ltr">
                  {c}
                </code>
              ))}
            </div>
            <Button
              variant="ghost"
              onClick={() => {
                void navigator.clipboard.writeText(backupCodes.join("\n"));
                showToast({ variant: "success", title: t("تم نسخ الرموز", "Codes copied") });
              }}
              icon={<Copy className="h-4 w-4" />}
            >
              {t("نسخ جميع الرموز", "Copy all codes")}
            </Button>
          </div>
        )}

        {/* Enabled → offer disable */}
        {enabled && (
          <div className="space-y-3">
            <p className="text-sm text-ink-600">
              {t(
                "لتعطيل الحماية أدخل الرمز الحالي من تطبيق المصادقة (أو أحد رموز الاسترداد).",
                "To turn 2FA off, enter the current code from your authenticator app (or a backup code).",
              )}
            </p>
            <div className="flex max-w-xs gap-2">
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="123456"
                className="text-center tracking-widest"
                dir="ltr"
              />
              <Button variant="destructive" onClick={disable} disabled={busy}>
                {t("تعطيل", "Disable")}
              </Button>
            </div>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
