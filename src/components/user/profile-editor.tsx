"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/session-provider";
import { useLocale } from "@/lib/locale-provider";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { showToast } from "@/components/ui/toast";
import { User as UserIcon, Save, Loader2 } from "lucide-react";

export function ProfileEditor({
  user,
}: {
  user: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    language: string;
  };
}) {
  const { setUser } = useSession();
  const { locale, setLocale } = useLocale();
  const router = useRouter();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email ?? "");
  const [phone, setPhone] = useState(user.phone ?? "");
  const [language, setLanguage] = useState(user.language);
  const [saving, setSaving] = useState(false);
  // Set after an email change is requested; the change applies only once the
  // codes sent to the current and new addresses are entered (see PATCH/PUT
  // /api/user/profile).
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [currentCode, setCurrentCode] = useState("");
  const [needsCurrentCode, setNeedsCurrentCode] = useState(false);

  async function handleSave() {
    setSaving(true);
    try {
      const res = await fetch("/api/user/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim() || undefined,
          email: email.trim() || null,
          phone: phone.trim() || null,
          language,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast({ variant: "danger", title: errorMessage(data.error) });
        return;
      }
      if (data.user) setUser(data.user);
      if (data.verificationSent && data.pendingEmail) {
        // Email is not changed yet; wait for the codes.
        setPendingEmail(data.pendingEmail);
        setEmail(data.pendingEmail);
        setNeedsCurrentCode(Boolean(data.currentCodeRequired));
        setCode("");
        setCurrentCode("");
        showToast({
          variant: "success",
          title: data.currentCodeRequired
            ? t("أرسلنا رمزاً إلى بريدك الحالي وآخر إلى الجديد", "We sent a code to your current email and to your new one")
            : t("أرسلنا رمز تحقق إلى بريدك الجديد", "We sent a code to your new email"),
        });
      }
      if (language !== locale) {
        setLocale(language as "ar" | "en");
        document.cookie = `NEXT_LOCALE=${language};path=/;max-age=31536000`;
        router.refresh();
      }
      showToast({ variant: "success", title: isAr ? "تم الحفظ" : "Saved" });
    } catch {
      showToast({ variant: "danger", title: isAr ? "خطأ في الشبكة" : "Network error" });
    } finally {
      setSaving(false);
    }
  }

  function errorMessage(error?: string) {
    switch (error) {
      case "email_in_use":
        return isAr ? "البريد مستخدم بالفعل" : "Email already in use";
      case "phone_in_use":
        return isAr ? "الهاتف مستخدم بالفعل" : "Phone already in use";
      case "name_too_short":
        return isAr ? "الاسم قصير جداً" : "Name too short";
      case "email_required":
        return isAr ? "لا يمكن حذف البريد الإلكتروني" : "Email cannot be removed";
      case "invalid_code":
        return t("الرمز غير صحيح أو منتهي. احفظ مجدداً لإرسال رموز جديدة", "Invalid or expired code. Save again to get new codes");
      case "too_many_attempts":
        return t("محاولات كثيرة. احفظ مجدداً لإرسال رموز جديدة", "Too many attempts. Save again to get new codes");
      default:
        return error || (isAr ? "فشل الحفظ" : "Save failed");
    }
  }

  async function handleConfirmEmail() {
    if (!pendingEmail) return;
    setSaving(true);
    try {
      const res = await fetch("/api/user/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: pendingEmail,
          code: code.trim(),
          currentCode: needsCurrentCode ? currentCode.trim() : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast({ variant: "danger", title: errorMessage(data.error) });
        if (data.error === "invalid_code" || data.error === "too_many_attempts") {
          // One code may already be used up, so start again with fresh ones.
          setPendingEmail(null);
          setCode("");
          setCurrentCode("");
        }
        return;
      }
      if (data.user) setUser(data.user);
      setPendingEmail(null);
      setCode("");
      showToast({ variant: "success", title: isAr ? "تم تغيير البريد الإلكتروني" : "Email updated" });
    } catch {
      showToast({ variant: "danger", title: isAr ? "خطأ في الشبكة" : "Network error" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title={t("الملف الشخصي", "Profile")}
        description={t("معلوماتك على ويكيلي برو", "Your information on WakeelyPro")}
        icon={<UserIcon className="h-5 w-5" />}
      />
      <CardBody className="space-y-4">
        <Field label={t("الاسم الكامل", "Full name")} required htmlFor="name">
          <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder={isAr ? "أحمد محمد" : "Ahmad Mohammad"} />
        </Field>
        <Field label={t("البريد الإلكتروني", "Email")} htmlFor="email" hint={t("للتسجيل والإشعارات", "For login and notifications")}>
          <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" dir="ltr" />
        </Field>
        {pendingEmail && needsCurrentCode && (
          <Field
            label={t("الرمز المرسل إلى بريدك الحالي", "Code sent to your current email")}
            htmlFor="email-current-code"
            hint={t("للتأكد من أنك صاحب الحساب", "Confirms that you own this account")}
          >
            <Input
              id="email-current-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={currentCode}
              onChange={(e) => setCurrentCode(e.target.value.replace(/\D/g, ""))}
              dir="ltr"
            />
          </Field>
        )}
        {pendingEmail && (
          <Field
            label={t("رمز التحقق المرسل إلى بريدك الجديد", "Code sent to your new email")}
            htmlFor="email-code"
            hint={t(`أدخل الرمز المكون من 6 أرقام المرسل إلى ${pendingEmail}`, `Enter the 6-digit code sent to ${pendingEmail}`)}
          >
            <Input
              id="email-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              dir="ltr"
            />
            <Button
              className="mt-2 w-full"
              onClick={handleConfirmEmail}
              disabled={saving || code.length !== 6 || (needsCurrentCode && currentCode.length !== 6)}
            >
              {t("تأكيد البريد الإلكتروني", "Confirm new email")}
            </Button>
          </Field>
        )}
        <Field label={t("رقم الهاتف", "Phone")} htmlFor="phone" hint={t("اختياري", "Optional")}>
          <Input id="phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+9717XXXXXXXX" dir="ltr" />
        </Field>
        <Field label={t("اللغة", "Language")} htmlFor="language">
          <Select id="language" value={language} onChange={(e) => setLanguage(e.target.value)}>
            <option value="ar">{t("العربية", "Arabic")}</option>
            <option value="en">English</option>
          </Select>
        </Field>
        <Button className="w-full" onClick={handleSave} disabled={saving} icon={saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}>
          {saving ? (isAr ? "جاري الحفظ..." : "Saving...") : (isAr ? "حفظ" : "Save changes")}
        </Button>
      </CardBody>
    </Card>
  );
}
