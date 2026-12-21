"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast";
import { useLocale } from "@/lib/locale-provider";
import { FileDown, Loader2 } from "lucide-react";
import type { Analysis } from "@/lib/types";

interface Props {
  analysis: Analysis;
}

/**
 * Generates a self-contained printable HTML document from the analysis
 * and opens it in a new tab, where the user can "Save as PDF" via the
 * browser's print dialog. This avoids heavy client-side PDF libraries and
 * produces a clean, print-optimized layout.
 */
export function DownloadPdfButton({ analysis }: Props) {
  const { locale } = useLocale();
  const [loading, setLoading] = useState(false);
  const t = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const handleDownload = async () => {
    setLoading(true);
    try {
      const isAr = locale === "ar";
      const dir = isAr ? "rtl" : "ltr";
      const title = analysis.documentTitle;
      const created = new Date(analysis.createdAt).toLocaleDateString(
        isAr ? "ar-AE" : "en-US",
        { dateStyle: "long" },
      );
      const confidence = Math.round(analysis.confidenceScore * 100);

      const scoreLabel = isAr
        ? { LOW: "منخفضة", MEDIUM: "متوسطة", HIGH: "عالية" }[analysis.lawyerScore] ?? analysis.lawyerScore
        : analysis.lawyerScore;

      const listHtml = (items: string[], heading: string) =>
        items.length === 0
          ? ""
          : `<section><h2>${heading}</h2><ul>${items.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul></section>`;

      const risksHtml =
        analysis.risks.length === 0
          ? ""
          : `<section><h2>${isAr ? "المخاطر" : "Risks"}</h2><ul>${analysis.risks
              .map(
                (r) =>
                  `<li><span class="sev sev-${r.severity}">${r.severity.toUpperCase()}</span> ${escapeHtml(r.text)}</li>`,
              )
              .join("")}</ul></section>`;

      const sourcesHtml =
        analysis.sources.length === 0
          ? ""
          : `<section><h2>${isAr ? "المصادر القانونية" : "Legal sources"}</h2><ul>${analysis.sources
              .map(
                (s) =>
                  `<li><strong>${escapeHtml(s.lawName)}</strong>${s.articleNumber ? ` — ${escapeHtml(s.articleNumber)}` : ""}<br/><span class="muted">${escapeHtml(s.excerpt)}</span></li>`,
              )
              .join("")}</ul></section>`;

      const stepsHtml =
        analysis.nextSteps.length === 0
          ? ""
          : `<section><h2>${isAr ? "الخطوات التالية" : "Next steps"}</h2><ol>${analysis.nextSteps
              .map((s) => `<li><strong>${escapeHtml(s.title)}</strong><br/><span class="muted">${escapeHtml(s.description)}</span></li>`)
              .join("")}</ol></section>`;

      const html = `<!DOCTYPE html>
<html lang="${isAr ? "ar" : "en"}" dir="${dir}">
<head>
<meta charset="utf-8"/>
<title>${escapeHtml(title)}</title>
<style>
  @page { margin: 2cm; }
  body { font-family: 'Noto Sans SC', 'Segoe UI', Tahoma, sans-serif; color: #1a1a2e; line-height: 1.7; max-width: 800px; margin: 0 auto; padding: 20px; }
  h1 { font-size: 22px; border-bottom: 3px solid #4f46e5; padding-bottom: 8px; }
  h2 { font-size: 16px; color: #4f46e5; margin-top: 24px; }
  .meta { font-size: 12px; color: #6b7280; margin-bottom: 16px; }
  .badge { display: inline-block; padding: 2px 10px; border-radius: 999px; font-size: 11px; font-weight: 600; background: #e0e7ff; color: #4338ca; margin-right: 6px; }
  .sev { display: inline-block; padding: 1px 8px; border-radius: 4px; font-size: 10px; font-weight: 700; color: #fff; margin-right: 6px; }
  .sev-high { background: #dc2626; }
  .sev-medium { background: #d97706; }
  .sev-low { background: #16a34a; }
  ul, ol { padding-left: ${isAr ? "0" : "20px"}; padding-right: ${isAr ? "20px" : "0"}; }
  li { margin-bottom: 6px; font-size: 13px; }
  .muted { color: #6b7280; font-size: 12px; }
  .summary { background: #f8fafc; border-left: 4px solid #4f46e5; padding: 12px 16px; border-radius: 8px; font-size: 14px; }
  .reason { background: #fef3c7; border-radius: 8px; padding: 12px 16px; font-size: 13px; margin-top: 12px; }
  .footer { margin-top: 32px; padding-top: 12px; border-top: 1px solid #e5e7eb; font-size: 11px; color: #9ca3af; text-align: center; }
  @media print { body { padding: 0; } }
</style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  <div class="meta">
    <span class="badge">${isAr ? "تحليل قانوني" : "Legal analysis"}</span>
    <span class="badge">${isAr ? "الثقة" : "Confidence"}: ${confidence}%</span>
    <span class="badge">${isAr ? "الحاجة لمحامٍ" : "Lawyer need"}: ${scoreLabel}</span>
    <br/>${isAr ? "تاريخ الإنشاء" : "Created"}: ${created}
  </div>

  <div class="summary">${escapeHtml(analysis.summary)}</div>

  ${analysis.lawyerReason ? `<div class="reason"><strong>${isAr ? "تقييم الحاجة لمحامٍ:" : "Lawyer need assessment:"}</strong> ${escapeHtml(analysis.lawyerReason)}</div>` : ""}

  ${listHtml(analysis.rights, isAr ? "الحقوق" : "Your rights")}
  ${listHtml(analysis.obligations, isAr ? "الالتزامات" : "Your obligations")}
  ${risksHtml}
  ${stepsHtml}
  ${sourcesHtml}

  <div class="footer">
    ${isAr ? "تم إنشاؤه بواسطة WakeelyPro — هذا التحليل معلوماتي فقط وليس استشارة قانونية رسمية." : "Generated by WakeelyPro — this analysis is informational only and not formal legal advice."}
  </div>

  <script>
    window.onload = function() { window.print(); };
  </script>
</body>
</html>`;

      const blob = new Blob([html], { type: "text/html" });
      const url = URL.createObjectURL(blob);
      const win = window.open(url, "_blank");
      if (!win) {
        // Popup blocked — fall back to direct download
        const a = document.createElement("a");
        a.href = url;
        a.download = `analysis-${analysis.id}.html`;
        a.click();
      }
      // Revoke after 60s to allow printing
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      showToast({
        variant: "danger",
        title: t("فشل تحميل PDF", "PDF download failed"),
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={handleDownload}
      loading={loading}
      icon={loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
    >
      {t("تحميل PDF", "Download PDF")}
    </Button>
  );
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
