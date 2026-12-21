"use client";

import { useLocale } from "@/lib/locale-provider";
import { Alert } from "@/components/ui/alert";
import { Bot } from "lucide-react";

export function AiUsageNotice() {
  const { locale, t: dict } = useLocale();
  const t = (ar: string, en: string) => locale === "ar" ? ar : en;

  return (
    <Alert
      variant="warning"
      title={t("تنبيه استخدام الذكاء الاصطناعي", "AI Usage Notice")}
      icon={<Bot className="h-4 w-4" />}
    >
      {dict.disclaimer.aiNotice}
    </Alert>
  );
}
