"use client";

import {useState, useRef, useCallback} from "react";
import {useRouter} from "next/navigation";
import {Button} from "@/components/ui/button";
import {showToast} from "@/components/ui/toast";
import {Upload, Loader2, FileText, X} from "lucide-react";
import {AI_CONSENT_TEXT} from "@/lib/ai-consent";

const MAX_FILE_SIZE = 4 * 1024 * 1024; // 4 MB (Vercel Hobby plan body limit)
const ALLOWED_MIME = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/heic",
]);

/**
 * Document upload component.
 *
 * POSTs the file to /api/analyze which handles:
 *   - Magic-byte validation (file signature)
 *   - Vercel Blob upload via uploadDocument()
 *   - Document row creation
 *   - AI analysis (Gemini)
 *   - Analysis row creation
 *
 * After upload, the page is refreshed so the new document appears in the list.
 *
 * Note: we use the existing /api/analyze endpoint (not a new /api/documents
 * POST) because that endpoint already handles file validation, storage,
 * AI analysis, and audit logging. Creating a separate upload-only endpoint
 * would duplicate the validation + storage logic.
 */
export function DocumentUpload({ isAr }: { isAr: boolean }) {
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const router = useRouter();
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [docType, setDocType] = useState("general");
  const [dragOver, setDragOver] = useState(false);
  const [aiConsent, setAiConsent] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = useCallback((file: File) => {
    if (!ALLOWED_MIME.has(file.type)) {
      showToast({
        variant: "danger",
        title: isAr ? "نوع ملف غير مدعوم" : "Unsupported file type",
        description: isAr ? "PDF, JPG, PNG, أو HEIC فقط" : "PDF, JPG, PNG, or HEIC only",
      });
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      showToast({
        variant: "danger",
        title: isAr ? "الملف كبير جداً" : "File too large",
        description: isAr ? `الحد الأقصى ${MAX_FILE_SIZE / 1024 / 1024} ميجابايت` : `Max ${MAX_FILE_SIZE / 1024 / 1024} MB`,
      });
      return;
    }
    setSelectedFile(file);
  }, [isAr]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFileSelect(file);
  }, [handleFileSelect]);

  const handleUpload = async () => {
    if (!selectedFile || !aiConsent) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("id", `doc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
      formData.append("docType", docType);
      formData.append("title", selectedFile.name);
      formData.append("aiConsent", "true");

      const res = await fetch("/api/analyze", {
        method: "POST",
        body: formData,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const errorMsg = data.error === "plan_limit"
          ? (isAr ? "وصلت إلى حد الخطة" : "Plan limit reached")
          : data.error === "rate_limited"
          ? (isAr ? `محاولات كثيرة. حاول بعد ${data.retryAfter ?? 60} ثانية.` : `Too many attempts. Try in ${data.retryAfter ?? 60}s.`)
          : data.error === "file_too_large"
          ? (isAr ? "الملف كبير جداً" : "File too large")
          : data.error === "consent_required"
          ? (isAr ? "يلزم الموافقة على معالجة الوثيقة بالذكاء الاصطناعي" : "Consent to AI processing is required")
          : data.error === "unsupported_file_type"
          ? (isAr ? "نوع ملف غير مدعوم" : "Unsupported file type")
          : data.message || data.error || (isAr ? "فشل الرفع" : "Upload failed");
        showToast({ variant: "danger", title: errorMsg });
        return;
      }

      showToast({
        variant: "success",
        title: isAr ? "تم رفع المستند وبدأ التحليل" : "Document uploaded — analysis started",
        description: isAr ? "سيظهر التحليل عند اكتماله" : "The analysis will appear when ready",
      });
      setSelectedFile(null);
      router.refresh();
    } catch {
      showToast({ variant: "danger", title: isAr ? "خطأ في الشبكة" : "Network error" });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Drop zone */}
      <div
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        className={`cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
          dragOver ? "border-brand-500 bg-brand-50" : "border-ink-300 hover:border-brand-400 hover:bg-ink-50"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.heic"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleFileSelect(file);
          }}
        />
        {selectedFile ? (
          <div className="flex items-center justify-center gap-2 text-sm">
            <FileText className="h-5 w-5 text-brand-600" />
            <span className="font-medium text-ink-900">{selectedFile.name}</span>
            <span className="text-xs text-ink-500">
              ({(selectedFile.size / 1024).toFixed(0)} KB)
            </span>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setSelectedFile(null); }}
              className="ms-2 text-ink-400 hover:text-rose-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <>
            <Upload className="mx-auto h-8 w-8 text-ink-400" />
            <p className="mt-2 text-sm font-medium text-ink-700">
              {t("اسحب ملفاً هنا أو انقر للاختيار", "Drag a file here or click to select")}
            </p>
            <p className="mt-1 text-xs text-ink-400">
              {t("PDF, JPG, PNG, HEIC — حتى 4 ميجابايت", "PDF, JPG, PNG, HEIC — up to 4 MB")}
            </p>
          </>
        )}
      </div>

      {/* Document type selector */}
      <div>
        <label className="mb-1 block text-xs font-medium text-ink-600">
          {t("نوع الوثيقة", "Document type")}
        </label>
        <select
          value={docType}
          onChange={(e) => setDocType(e.target.value)}
          className="w-full rounded-xl border border-ink-300 bg-white px-3 py-2 text-sm text-ink-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
        >
          <option value="rental">{t("عقد إيجار", "Rental agreement")}</option>
          <option value="employment">{t("عقد عمل / إنذار فصل", "Employment / warning")}</option>
          <option value="traffic">{t("مخالفة مرورية", "Traffic violation")}</option>
          <option value="consumer">{t("عقد استهلاكي", "Consumer contract")}</option>
          <option value="general">{t("وثيقة عامة", "General document")}</option>
        </select>
      </div>

      {/* Explicit consent to third-party AI processing (logged server-side with timestamp) */}
      <label className="flex items-start gap-2 rounded-xl border border-ink-200 bg-ink-50 p-3 text-xs leading-6 text-ink-700">
        <input
          type="checkbox"
          checked={aiConsent}
          onChange={(e) => setAiConsent(e.target.checked)}
          className="mt-1 h-4 w-4 shrink-0"
        />
        <span>{isAr ? AI_CONSENT_TEXT.ar : AI_CONSENT_TEXT.en}</span>
      </label>

      {/* Upload button */}
      <Button
        className="w-full"
        onClick={handleUpload}
        disabled={!selectedFile || !aiConsent || uploading}
        icon={uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
      >
        {uploading
          ? (isAr ? "جاري الرفع والتحليل..." : "Uploading + analyzing...")
          : (isAr ? "ارفع وحلل" : "Upload + analyze")}
      </Button>

      <p className="text-center text-xs text-ink-400">
        {t(
          "سيبدأ الذكاء الاصطناعي تحليل المستند فور رفعه. قد يستغرق 10-30 ثانية.",
          "AI analysis starts immediately after upload. May take 10-30 seconds.",
        )}
      </p>
    </div>
  );
}
