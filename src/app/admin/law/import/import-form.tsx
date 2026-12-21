"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { showToast } from "@/components/ui/toast";
import { Loader2, Upload, Eye, FileWarning, CheckCircle2, XCircle } from "lucide-react";
import { LAW_TYPES, CORPUS_STATUSES } from "@/lib/admin/legal-corpus-shared";

interface ImportRowResult {
  row: number;
  lawName: string;
  articleNumber: string;
  lawType: string;
  status: string;
  action: string;
  outcome?: string;
  detail?: string;
  errors?: string[];
}

interface ImportApiResponse {
  ok: boolean;
  dryRun: boolean;
  error?: string;
  detail?: string;
  preview?: {
    totalRows: number;
    validRows: number;
    errorRows: number;
    plannedCreate: number;
    plannedUpdate: number;
    plannedSkip: number;
  };
  report?: {
    totalRows: number;
    validRows: number;
    errorRows: number;
    added: number;
    updated: number;
    skipped: number;
    failed: number;
    embeddings: { attempted: number; succeeded: number; failed: number; skipped: number };
  };
  totalsByLaw?: Array<{ lawName: string; count: number }>;
  totalArticles?: number;
  rows?: ImportRowResult[];
}

const ROWS_SHOWN = 100;

function StatCard({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="rounded-lg border border-ink-200 bg-white px-3 py-2 text-center">
      <div className={`text-xl font-extrabold ${tone}`}>{value}</div>
      <div className="text-[11px] font-medium text-ink-500">{label}</div>
    </div>
  );
}

export function CorpusImportForm({ isAr }: { isAr: boolean }) {
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const [fileName, setFileName] = useState("");
  const [fileText, setFileText] = useState("");
  const [format, setFormat] = useState<"csv" | "json">("csv");
  const [busy, setBusy] = useState<"preview" | "import" | null>(null);
  const [result, setResult] = useState<ImportApiResponse | null>(null);
  const [apiError, setApiError] = useState("");

  const shownRows = useMemo(() => (result?.rows ?? []).slice(0, ROWS_SHOWN), [result]);

  const handleFile = async (file: File | null) => {
    setResult(null);
    setApiError("");
    if (!file) {
      setFileName("");
      setFileText("");
      return;
    }
    setFileName(file.name);
    setFormat(/\.json$/i.test(file.name) ? "json" : "csv");
    setFileText(await file.text());
  };

  const callApi = async (dryRun: boolean): Promise<ImportApiResponse | null> => {
    const res = await fetch("/api/admin/law/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: fileText,
        format,
        dryRun,
        ...(dryRun ? {} : { confirm: "IMPORT_CORPUS" }),
      }),
    });
    const data = (await res.json().catch(() => ({}))) as ImportApiResponse;
    if (!res.ok) {
      setApiError(data.detail ?? data.error ?? t("فشل الطلب", "Request failed"));
      return null;
    }
    return data;
  };

  const handlePreview = async () => {
    if (!fileText.trim()) {
      showToast({ variant: "warning", title: t("اختر ملفاً أولاً", "Choose a file first") });
      return;
    }
    setBusy("preview");
    setApiError("");
    try {
      const data = await callApi(true);
      if (data) setResult(data);
    } catch {
      setApiError(t("خطأ في الشبكة", "Network error"));
    } finally {
      setBusy(null);
    }
  };

  const handleImport = async () => {
    if (!result?.preview) return;
    const confirmed = window.confirm(
      t(
        "سيتم حفظ الصفوف الصالحة الآن (تُستبدل المواد الموجودة بنفس اسم القانون ورقم المادة). متابعة؟",
        "Valid rows will be saved now (existing articles with the same law name + article number are updated). Continue?",
      ),
    );
    if (!confirmed) return;
    setBusy("import");
    setApiError("");
    try {
      const data = await callApi(false);
      if (data) {
        setResult(data);
        showToast({
          variant: data.report && data.report.failed === 0 ? "success" : "warning",
          title: t("اكتمل الاستيراد", "Import complete"),
          description: data.report
            ? `${t("أُضيف", "Added")} ${data.report.added} · ${t("حُدِّث", "Updated")} ${data.report.updated} · ${t("تُخطِّي", "Skipped")} ${data.report.skipped} · ${t("فشل", "Failed")} ${data.report.failed}`
            : undefined,
        });
      }
    } catch {
      setApiError(t("خطأ في الشبكة", "Network error"));
    } finally {
      setBusy(null);
    }
  };

  const actionLabel = (row: ImportRowResult): string => {
    if (row.action === "error") return t("خطأ", "Error");
    if (row.outcome === "failed") return t("فشل", "Failed");
    if (result?.dryRun) {
      if (row.action === "create") return t("جديد", "Create");
      if (row.action === "update") return t("تحديث", "Update");
      return t("بدون تغيير", "Unchanged");
    }
    if (row.outcome === "added") return t("أُضيف", "Added");
    if (row.outcome === "updated") return t("حُدِّث", "Updated");
    return t("تُخطِّي", "Skipped");
  };

  return (
    <div className="space-y-5">
      <div className="rounded-lg bg-ink-50 px-4 py-3 text-xs leading-relaxed text-ink-600">
        <p>
          {t("الأعمدة:", "Columns:")}{" "}
          <code dir="ltr" className="rounded bg-white px-1 py-0.5 font-mono text-[11px]">
            lawName, lawNameEn, lawNumber, lawType, articleNumber, title, content, status, effectiveFrom, amendedBy, supersededBy, sourceUrl
          </code>
        </p>
        <p className="mt-1">
          {t(
            `مطلوب: lawName و lawType (${LAW_TYPES.join(", ")}) و articleNumber و content. اختياري: lawNumber بصيغة رقم/سنة (مثال 33/2021) ليصبح الصف قابلاً للبحث برقم القانون الرسمي. الحالة: ${CORPUS_STATUSES.join(", ")} (الافتراضي in_force). يُحفظ الصف برقم المادة واسم القانون نفسه عند إعادة الاستيراد فلا تتكرر المواد.`,
            `Required: lawName, lawType (${LAW_TYPES.join(", ")}), articleNumber and content. Optional lawNumber in number/year form (e.g. 33/2021) makes the row searchable by official law number. Status: ${CORPUS_STATUSES.join(", ")} (default in_force). Re-importing updates the row with the same law name + article number instead of duplicating it.`,
          )}
        </p>
      </div>

      <Field label={t("ملف CSV أو JSON", "CSV or JSON file")} required>
        <input
          type="file"
          accept=".csv,.json,application/json,text/csv"
          onChange={(e) => void handleFile(e.target.files?.[0] ?? null)}
          className="w-full rounded-md border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
        />
      </Field>
      {fileName && (
        <p className="text-xs text-ink-500">
          {fileName} · {format.toUpperCase()} · {(fileText.length / 1024).toFixed(1)} KB
        </p>
      )}

      {apiError && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{apiError}</span>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button onClick={handlePreview} disabled={busy !== null || !fileText} icon={busy === "preview" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}>
          {t("معاينة (بدون حفظ)", "Preview (dry run)")}
        </Button>
        <Button
          onClick={handleImport}
          disabled={busy !== null || !result?.preview || result.preview.validRows === 0}
          icon={busy === "import" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
        >
          {t("استيراد الصفوف الصالحة", "Import valid rows")}
        </Button>
      </div>

      {result?.preview && (
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-ink-900">
            {t("المعاينة — لم يُحفظ شيء بعد", "Preview — nothing saved yet")}
          </h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <StatCard label={t("صفوف الملف", "File rows")} value={result.preview.totalRows} tone="text-ink-900" />
            <StatCard label={t("ستُضاف", "To create")} value={result.preview.plannedCreate} tone="text-emerald-600" />
            <StatCard label={t("ستُحدَّث", "To update")} value={result.preview.plannedUpdate} tone="text-brand-600" />
            <StatCard label={t("بدون تغيير", "Unchanged")} value={result.preview.plannedSkip} tone="text-ink-500" />
            <StatCard label={t("أخطاء صفوف", "Row errors")} value={result.preview.errorRows} tone="text-red-600" />
          </div>
          <p className="text-xs text-ink-500">
            {t("المقالات حالياً في قاعدة البيانات:", "Articles currently in the database:")} {result.totalArticles ?? 0}
            {(result.totalsByLaw ?? []).map((x) => ` · ${x.lawName}: ${x.count}`).join("")}
          </p>
        </div>
      )}

      {result?.report && (
        <div className="space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-bold text-ink-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            {t("تقرير الاستيراد", "Import report")}
          </h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <StatCard label={t("أُضيف", "Added")} value={result.report.added} tone="text-emerald-600" />
            <StatCard label={t("حُدِّث", "Updated")} value={result.report.updated} tone="text-brand-600" />
            <StatCard label={t("تُخطِّي", "Skipped")} value={result.report.skipped} tone="text-ink-500" />
            <StatCard label={t("فشل", "Failed")} value={result.report.failed} tone="text-red-600" />
          </div>
          <p className="text-xs text-ink-500">
            {t("التضمينات (embeddings):", "Embeddings:")} {result.report.embeddings.succeeded} {t("نجح", "succeeded")} ·{" "}
            {result.report.embeddings.failed} {t("فشل", "failed")} · {result.report.embeddings.skipped} {t("تخطٍّ", "skipped")}
            {result.report.embeddings.failed > 0 &&
              t(" — أعد الاستيراد لاحقاً لإعادة محاولة التضمين فقط.", " — re-import later to retry embeddings only.")}
          </p>
          {(result.totalsByLaw ?? []).length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-ink-200">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-ink-200 bg-ink-50 text-xs font-semibold text-ink-500">
                    <th className="px-3 py-2 text-start">{t("القانون", "Law")}</th>
                    <th className="px-3 py-2 text-start">{t("المقالات الآن", "Articles now")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {result.totalsByLaw!.map((x) => (
                    <tr key={x.lawName}>
                      <td className="px-3 py-2">{x.lawName}</td>
                      <td className="px-3 py-2">{x.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {result && (result.rows?.length ?? 0) > 0 && (
        <div className="space-y-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-ink-900">
            <FileWarning className="h-4 w-4 text-ink-400" />
            {t("تفاصيل الصفوف", "Row details")}
            {(result.rows?.length ?? 0) > ROWS_SHOWN &&
              t(` (يُعرض أول ${ROWS_SHOWN} من ${result.rows!.length})`, ` (showing first ${ROWS_SHOWN} of ${result.rows!.length})`)}
          </h3>
          <div className="max-h-96 overflow-auto rounded-lg border border-ink-200">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-ink-50">
                <tr className="border-b border-ink-200 text-xs font-semibold text-ink-500">
                  <th className="px-3 py-2 text-start">#</th>
                  <th className="px-3 py-2 text-start">{t("القانون", "Law")}</th>
                  <th className="px-3 py-2 text-start">{t("المادة", "Article")}</th>
                  <th className="px-3 py-2 text-start">{t("الإجراء", "Action")}</th>
                  <th className="px-3 py-2 text-start">{t("ملاحظات", "Notes")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {shownRows.map((r) => (
                  <tr key={r.row}>
                    <td className="px-3 py-2 text-ink-500">{r.row}</td>
                    <td className="px-3 py-2">{r.lawName}</td>
                    <td className="px-3 py-2 text-ink-600">{r.articleNumber || "—"}</td>
                    <td className="px-3 py-2">
                      <span className={r.action === "error" || r.outcome === "failed" ? "font-semibold text-red-600" : "text-ink-800"}>
                        {actionLabel(r)}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-xs text-red-700">
                      {[...(r.errors ?? []), ...(r.detail ? [r.detail] : [])].join("؛ ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
