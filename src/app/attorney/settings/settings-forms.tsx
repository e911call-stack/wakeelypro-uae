"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {Button} from "@/components/ui/button";
import {showToast} from "@/components/ui/toast";
import {Loader2} from "lucide-react";

export function SignOutButton({ isAr }: { isAr: boolean }) {
  const [loading, setLoading] = useState(false);

  const handleSignOut = async () => {
    setLoading(true);
    try {
      await fetch("/api/auth/signout", { method: "POST" });
      window.location.href = "/";
    } catch {
      showToast({ variant: "danger", title: isAr ? "خطأ" : "Error" });
      setLoading(false);
    }
  };

  return (
    <Button size="sm" variant="destructive" onClick={handleSignOut} disabled={loading}>
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
      {isAr ? "تسجيل الخروج" : "Sign out"}
    </Button>
  );
}

export function LanguageToggle({ currentLocale, isAr }: { currentLocale: string; isAr: boolean }) {
  const [locale, _setLocale] = useState(currentLocale);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleSet = async (newLocale: string) => {
    setLoading(true);
    try {
      document.cookie = `NEXT_LOCALE=${newLocale};path=/;max-age=${60 * 60 * 24 * 365}`;
      showToast({ variant: "success", title: isAr ? "تم" : "Done" });
      router.refresh();
    } catch { showToast({ variant: "danger", title: isAr ? "خطأ" : "Error" }); }
    finally { setLoading(false); }
  };

  return (
    <div className="flex items-center gap-3">
      <button onClick={() => handleSet("ar")} disabled={loading || locale === "ar"} className={`rounded-lg border px-4 py-2 text-sm font-semibold ${locale === "ar" ? "border-brand-500 bg-brand-50 text-brand-700" : "border-ink-200 text-ink-600 hover:bg-ink-50"}`}>العربية</button>
      <button onClick={() => handleSet("en")} disabled={loading || locale === "en"} className={`rounded-lg border px-4 py-2 text-sm font-semibold ${locale === "en" ? "border-brand-500 bg-brand-50 text-brand-700" : "border-ink-200 text-ink-600 hover:bg-ink-50"}`}>English</button>
    </div>
  );
}

export function AvailabilityToggle({ isAvailable, isAr }: { lawyerId: string; isAvailable: boolean; isAr: boolean }) {
  const [available, setAvailable] = useState(isAvailable);
  const [loading, setLoading] = useState(false);

  const toggle = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/attorney/profile`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isAvailable: !available }) });
      if (res.ok) { setAvailable(!available); showToast({ variant: "success", title: !available ? (isAr ? "متاح" : "Available") : (isAr ? "غير متاح" : "Unavailable") }); }
    } catch { showToast({ variant: "danger", title: isAr ? "خطأ" : "Error" }); }
    finally { setLoading(false); }
  };

  return (
    <div className="flex items-center justify-between">
      <span className="text-sm text-ink-600">{isAr ? "متاح لاستقبال طلبات جديدة" : "Available for new inquiries"}</span>
      <button onClick={toggle} disabled={loading} className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${available ? "bg-brand-600" : "bg-ink-300"} disabled:opacity-50`}>
        {loading ? <Loader2 className="absolute left-1/2 h-4 w-4 -translate-x-1/2 animate-spin text-white" /> : <span className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${available ? "translate-x-6" : "translate-x-1"}`} />}
      </button>
    </div>
  );
}
