"use client";

import {useState} from "react";
import {useRouter} from "next/navigation";
import {Button} from "@/components/ui/button";
import {showToast} from "@/components/ui/toast";
import {useLocale} from "@/lib/locale-provider";
import {useSession} from "@/lib/session-provider";
import {CONSULTATION_PRICE} from "@/lib/payments/shared";
import {Scale} from "lucide-react";

export function ConsultButton({
  analysisId,
  variant = "primary",
  className,
}: {
  analysisId: string;
  variant?: "primary" | "outline";
  className?: string;
}) {
  const router = useRouter();
  const { user } = useSession();
  const { locale } = useLocale();
  const [loading, setLoading] = useState(false);
  const t = (ar: string, en: string) => locale === "ar" ? ar : en;

  const handleRequest = async () => {
    if (!user) {
      router.push(`/auth/login?redirect=/analyses/${analysisId}`);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/consultations/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ analysisId }),
      });

      if (!res.ok) {
        const data = await res.json();
        showToast({
          variant: "danger",
          title: data.error === "rate_limited" ? t("الرجاء الانتظار قليلاً", "Please wait a moment") : t("فشل الطلب", "Request failed"),
        });
        return;
      }

      const data = await res.json();
      router.push(`/consultations/${data.consultationId}`);
    } catch {
      showToast({ variant: "danger", title: t("فشل الاتصال بالخادم", "Server connection failed") });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      variant={variant === "primary" ? "default" : variant}
      size="sm"
      onClick={handleRequest}
      loading={loading}
      iconEnd={!loading ? <Scale className="h-3.5 w-3.5" /> : undefined}
      className={className}
    >
      {loading ? t("جاري التحميل...", "Loading...") : t(`طلب مراجعة محامٍ (${CONSULTATION_PRICE} درهم)`, `Request attorney review (${CONSULTATION_PRICE} AED)`)}
    </Button>
  );
}
