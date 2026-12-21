"use client";

import {useState, useCallback, useMemo, useEffect} from "react";
import {useRouter} from "next/navigation";
import Link from "next/link";
import {ArrowLeft, ArrowRight, Check, HelpCircle, Loader2, AlertTriangle, AlertCircle, ShieldCheck, FileText, Printer, Save} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Card, CardBody} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import type {ContractTemplateDef, ContractFieldDef} from "@/lib/contracts/templates";
import {getFieldsByStep, getStepLabels} from "@/lib/contracts/templates";
import {sanitizeContractHtml} from "@/lib/contracts/sanitize";

interface Props {
  template: ContractTemplateDef;
  totalSteps: number;
  locale: "ar" | "en";
}

export function ContractWizard({ template, totalSteps, locale }: Props) {
  const isAr = locale === "ar";
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState(1);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [showHelp, setShowHelp] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedHtml, setGeneratedHtml] = useState<string | null>(null);
  const [result, setResult] = useState<{
    riskLevel: string;
    riskFactors: string[];
    lawyerReviewRecommended: boolean;
    contractNumber: string;
    templateName: string;
  } | null>(null);

  const stepLabels = useMemo(
    () => getStepLabels(template, locale),
    [template, locale],
  );

  const currentFields = useMemo(
    () => getFieldsByStep(template, currentStep, answers),
    [template, currentStep, answers],
  );

  const updateAnswer = useCallback((slug: string, value: string) => {
    setAnswers((prev) => ({ ...prev, [slug]: value }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next[slug];
      return next;
    });
  }, []);

  const toggleMultiSelect = useCallback(
    (slug: string, value: string) => {
      const current = answers[slug] || "";
      const selected = current ? current.split(",") : [];
      const idx = selected.indexOf(value);
      if (idx >= 0) selected.splice(idx, 1);
      else selected.push(value);
      updateAnswer(slug, selected.join(","));
    },
    [answers, updateAnswer],
  );

  const validateStep = useCallback((): boolean => {
    const newErrors: Record<string, string> = {};
    for (const field of currentFields) {
      if (!field.isRequired) continue;
      const val = answers[field.slug];
      if (!val || val.trim() === "") {
        newErrors[field.slug] = isAr
          ? `يرجى تعبئة: ${field.labelAr}`
          : `Required: ${field.labelEn}`;
      } else if (field.validationRule === "positive_number") {
        if (isNaN(parseFloat(val)) || parseFloat(val) <= 0) {
          newErrors[field.slug] = field.validationMsgAr || field.validationMsgEn || "Invalid number";
        }
      }
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }, [currentFields, answers, isAr]);

  const handleNext = () => {
    if (validateStep()) {
      setCurrentStep((s) => Math.min(s + 1, totalSteps));
    }
  };

  const handleBack = () => {
    setCurrentStep((s) => Math.max(s - 1, 1));
  };

  const handleGenerate = async () => {
    if (!validateStep()) return;
    setIsGenerating(true);
    try {
      const res = await fetch("/api/contracts/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: template.slug, answers, locale }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.missing) {
          alert(isAr ? `حقول مطلوبة: ${data.missing.join(", ")}` : `Missing: ${data.missing.join(", ")}`);
        } else {
          alert(data.error || (isAr ? "حدث خطأ" : "An error occurred"));
        }
        return;
      }
      setGeneratedHtml(data.html);
      setResult({
        riskLevel: data.riskLevel,
        riskFactors: data.riskFactors,
        lawyerReviewRecommended: data.lawyerReviewRecommended,
        contractNumber: data.contractNumber,
        templateName: data.templateName,
      });
    } catch {
      alert(isAr ? "حدث خطأ في الاتصال" : "Connection error");
    } finally {
      setIsGenerating(false);
    }
  };

  const handlePrint = () => {
    if (!generatedHtml) return;
    // F11: the print window is a fresh document — sanitize before writing so
    // a compromised/poisoned generation response can't inject scripts there
    // either (defense-in-depth; the server escapes values at generation).
    const win = window.open("", "_blank");
    if (win) {
      win.document.write(sanitizeContractHtml(generatedHtml));
      win.document.close();
      win.focus();
      setTimeout(() => win.print(), 500);
    }
  };

  // If contract is generated, show the result view
  if (generatedHtml && result) {
    return (
      <ContractResult
        html={generatedHtml}
        result={result}
        locale={locale}
        templateSlug={template.slug}
        answers={answers}
        onPrint={handlePrint}
        onNewContract={() => {
          setGeneratedHtml(null);
          setResult(null);
          setAnswers({});
          setCurrentStep(1);
        }}
        onBackToTemplates={() => router.push("/contracts")}
      />
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
      {/* Steps sidebar */}
      <div className="hidden lg:block">
        <div className="sticky top-24 space-y-1">
          {Array.from({ length: totalSteps }, (_, i) => i + 1).map((step) => {
            const isActive = step === currentStep;
            const isCompleted = step < currentStep;
            const hasErrors = step === currentStep && Object.keys(errors).length > 0;
            return (
              <button
                key={step}
                type="button"
                onClick={() => {
                  if (isCompleted || isActive) setCurrentStep(step);
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-start text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-brand-50 text-brand-700"
                    : isCompleted
                      ? "text-ink-700 hover:bg-ink-50"
                      : "text-ink-400"
                } ${!isCompleted && !isActive ? "cursor-not-allowed" : "cursor-pointer"}`}
              >
                <div
                  className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${
                    isActive
                      ? "bg-brand-600 text-white"
                      : isCompleted
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-ink-100 text-ink-400"
                  } ${hasErrors ? "!bg-rose-100 !text-rose-700" : ""}`}
                >
                  {isCompleted ? <Check className="h-3.5 w-3.5" /> : step}
                </div>
                <span>{stepLabels[step] || (isAr ? `الخطوة ${step}` : `Step ${step}`)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Mobile step indicator */}
      <div className="lg:hidden">
        <div className="flex items-center gap-2 mb-4 overflow-x-auto pb-2">
          {Array.from({ length: totalSteps }, (_, i) => i + 1).map((step) => (
            <button
              key={step}
              type="button"
              onClick={() => {
                if (step < currentStep || step === currentStep) setCurrentStep(step);
              }}
              className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold transition-colors ${
                step === currentStep
                  ? "bg-brand-600 text-white"
                  : step < currentStep
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-ink-100 text-ink-400"
              }`}
            >
              {step < currentStep ? <Check className="h-3.5 w-3.5" /> : step}
            </button>
          ))}
        </div>
        <p className="text-sm font-semibold text-ink-800 mb-4">
          {stepLabels[currentStep] || (isAr ? `الخطوة ${currentStep}` : `Step ${currentStep}`)}
        </p>
      </div>

      {/* Form area */}
      <Card>
        <CardBody className="p-6 sm:p-8">
          <h2 className="text-lg font-bold text-ink-900 mb-6">
            {stepLabels[currentStep] || (isAr ? `الخطوة ${currentStep}` : `Step ${currentStep}`)}
          </h2>
          <div className="space-y-5">
            {currentFields.map((field) => (
              <FieldInput
                key={field.slug}
                field={field}
                value={answers[field.slug] || ""}
                error={errors[field.slug]}
                locale={locale}
                showHelp={showHelp === field.slug}
                onHelpToggle={() =>
                  setShowHelp((h) => (h === field.slug ? null : field.slug))
                }
                onChange={(val) => updateAnswer(field.slug, val)}
                onToggleMulti={(val) => toggleMultiSelect(field.slug, val)}
              />
            ))}
          </div>

          {/* Navigation */}
          <div className="mt-8 flex items-center justify-between border-t border-ink-100 pt-5">
            <Button
              variant="outline"
              onClick={handleBack}
              disabled={currentStep === 1}
              icon={<ArrowRight className="h-4 w-4" />}
            >
              {isAr ? "السابق" : "Previous"}
            </Button>
            <div className="text-xs text-ink-400">
              {currentStep} / {totalSteps}
            </div>
            {currentStep < totalSteps ? (
              <Button
                onClick={handleNext}
                iconEnd={<ArrowLeft className="h-4 w-4" />}
              >
                {isAr ? "التالي" : "Next"}
              </Button>
            ) : (
              <Button
                onClick={handleGenerate}
                disabled={isGenerating}
                iconEnd={isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
              >
                {isGenerating
                  ? isAr
                    ? "جارٍ التوليد..."
                    : "Generating..."
                  : isAr
                    ? "إنشاء العقد"
                    : "Generate Contract"}
              </Button>
            )}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

// ========================================================================
// FIELD INPUT COMPONENT
// ========================================================================
function FieldInput({
  field,
  value,
  error,
  locale,
  showHelp,
  onHelpToggle,
  onChange,
  onToggleMulti,
}: {
  field: ContractFieldDef;
  value: string;
  error?: string;
  locale: "ar" | "en";
  showHelp: boolean;
  onHelpToggle: () => void;
  onChange: (val: string) => void;
  onToggleMulti: (val: string) => void;
}) {
  const isAr = locale === "ar";
  const label = isAr ? field.labelAr : field.labelEn;
  const helpText = isAr ? field.helpTextAr : field.helpTextEn;

  return (
    <div>
      <div className="flex items-start gap-2 mb-1.5">
        <label className="text-sm font-semibold text-ink-800">
          {label}
          {field.isRequired && <span className="text-rose-500 ms-1">*</span>}
        </label>
        {helpText && (
          <button
            type="button"
            onClick={onHelpToggle}
            className="mt-0.5 text-ink-400 hover:text-brand-600 transition-colors"
            title={isAr ? "لماذا نسأل؟" : "Why we ask?"}
          >
            <HelpCircle className="h-4 w-4" />
          </button>
        )}
      </div>

      {showHelp && helpText && (
        <div className="mb-2 rounded-lg bg-brand-50 border border-brand-100 px-3 py-2 text-xs leading-5 text-brand-700">
          <strong>{isAr ? "لماذا نسأل؟" : "Why we ask?"}</strong>: {helpText}
        </div>
      )}

      {field.fieldType === "text" && (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-ink-900 placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-brand-200 focus:border-brand-400 ${error ? "border-rose-300" : "border-ink-200"}`}
          placeholder={label}
        />
      )}

      {field.fieldType === "textarea" && (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={3}
          className={`w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-ink-900 placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-brand-200 focus:border-brand-400 resize-y ${error ? "border-rose-300" : "border-ink-200"}`}
          placeholder={label}
        />
      )}

      {field.fieldType === "number" && (
        <input
          type="number"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          min="0"
          className={`w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-ink-900 placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-brand-200 focus:border-brand-400 ${error ? "border-rose-300" : "border-ink-200"}`}
          placeholder={label}
        />
      )}

      {field.fieldType === "date" && (
        <input
          type="date"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-ink-900 focus:outline-none focus:ring-2 focus:ring-brand-200 focus:border-brand-400 ${error ? "border-rose-300" : "border-ink-200"}`}
        />
      )}

      {field.fieldType === "boolean" && (
        <div className="flex gap-3">
          {["true", "false"].map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => onChange(opt)}
              className={`flex-1 rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors ${
                value === opt
                  ? "bg-brand-50 border-brand-400 text-brand-700"
                  : "border-ink-200 text-ink-600 hover:bg-ink-50"
              }`}
            >
              {opt === "true"
                ? isAr
                  ? "نعم"
                  : "Yes"
                : isAr
                  ? "لا"
                  : "No"}
            </button>
          ))}
        </div>
      )}

      {field.fieldType === "select" && field.options && (
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-ink-900 focus:outline-none focus:ring-2 focus:ring-brand-200 focus:border-brand-400 ${error ? "border-rose-300" : "border-ink-200"}`}
        >
          <option value="">{isAr ? "-- اختر --" : "-- Select --"}</option>
          {field.options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {isAr ? opt.labelAr : opt.labelEn}
            </option>
          ))}
        </select>
      )}

      {field.fieldType === "multiselect" && field.options && (
        <div className="flex flex-wrap gap-2">
          {field.options.map((opt) => {
            const selected = value.split(",").includes(opt.value);
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onToggleMulti(opt.value)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  selected
                    ? "bg-brand-50 border-brand-400 text-brand-700"
                    : "border-ink-200 text-ink-600 hover:bg-ink-50"
                }`}
              >
                {isAr ? opt.labelAr : opt.labelEn}
              </button>
            );
          })}
        </div>
      )}

      {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
    </div>
  );
}

// ========================================================================
// CONTRACT RESULT VIEW
// ========================================================================
function ContractResult({
  html,
  result,
  locale,
  templateSlug,
  answers,
  onPrint,
  onNewContract,
  onBackToTemplates,
}: {
  html: string;
  result: {
    riskLevel: string;
    riskFactors: string[];
    lawyerReviewRecommended: boolean;
    contractNumber: string;
    templateName: string;
  };
  locale: "ar" | "en";
  templateSlug: string;
  answers: Record<string, string>;
  onPrint: () => void;
  onNewContract: () => void;
  onBackToTemplates: () => void;
}) {
  const isAr = locale === "ar";
  const [isLoggedIn, setIsLoggedIn] = useState<boolean | null>(null);
  const [savedContractId, setSavedContractId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Check login status once when result appears
  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me")
      .then((res) => {
        if (cancelled) return;
        setIsLoggedIn(res.ok);
      })
      .catch(() => {
        if (!cancelled) setIsLoggedIn(false);
      });
    return () => { cancelled = true; };
  }, []);

  const handleSave = async () => {
    setIsSaving(true);
    setSaveError(null);
    try {
      const res = await fetch("/api/user/contracts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateSlug,
          answers,
          html,
          riskLevel: result.riskLevel,
          riskFactors: result.riskFactors,
          lawyerReviewRecommended: result.lawyerReviewRecommended,
          locale,
        }),
      });
      if (res.status === 401) {
        setSaveError(isAr ? "يرجى تسجيل الدخول لحفظ العقد" : "Please login to save your contract");
        setIsLoggedIn(false);
        return;
      }
      if (!res.ok) {
        setSaveError(isAr ? "حدث خطأ أثناء الحفظ" : "Failed to save contract");
        return;
      }
      const data = await res.json();
      setSavedContractId(data.contract.id);
    } catch {
      setSaveError(isAr ? "حدث خطأ في الاتصال" : "Connection error");
    } finally {
      setIsSaving(false);
    }
  };

  const riskTone =
    result.riskLevel === "high"
      ? "danger"
      : result.riskLevel === "medium"
        ? "warning"
        : "success";

  return (
    <div className="space-y-6">
      {/* Action bar */}
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={onPrint} icon={<Printer className="h-4 w-4" />}>
          {isAr ? "طباعة / حفظ PDF" : "Print / Save PDF"}
        </Button>
        {savedContractId ? (
          <Link href={`/dashboard/contracts/${savedContractId}`}>
            <Button variant="outline" icon={<FileText className="h-4 w-4" />}>
              {isAr ? "عرض العقد المحفوظ" : "View Saved Contract"}
            </Button>
          </Link>
        ) : isLoggedIn === true ? (
          <Button
            variant="outline"
            icon={isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            onClick={handleSave}
            disabled={isSaving}
          >
            {isSaving
              ? isAr ? "جارٍ الحفظ..." : "Saving..."
              : isAr ? "حفظ العقد" : "Save Contract"}
          </Button>
        ) : null}
        <Button variant="ghost" onClick={onNewContract}>
          {isAr ? "عقد جديد" : "New Contract"}
        </Button>
        <Button variant="ghost" onClick={onBackToTemplates}>
          {isAr ? "العودة للقوالب" : "Back to Templates"}
        </Button>
      </div>

      {/* Save error */}
      {saveError && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {saveError}
        </div>
      )}

      {/* Risk warning */}
      {result.lawyerReviewRecommended && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-5">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-6 w-6 shrink-0 text-rose-600" />
            <div>
              <h3 className="text-base font-bold text-rose-800">
                {isAr ? "مؤشر معلوماتي: قد يلزم الرجوع إلى محامٍ" : "Informational indicator: a lawyer may be needed"}
              </h3>
              <p className="mt-1 text-sm leading-6 text-rose-700">
                {isAr
                  ? "مؤشر معلوماتي عام وليس تقييماً قانونياً: يبدو أن مستوى المخاطر في هذا العقد مرتفع. قد يلزم الرجوع إلى محامٍ مرخّص قبل التوقيع، ويمكنك تصفّح دليل المحامين المرخصين."
                  : "General informational indicator, not a legal assessment: this contract appears to carry a high risk level. A licensed lawyer may be needed before signing; you can browse the directory of licensed lawyers."}
              </p>
              {result.riskFactors.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {result.riskFactors.map((f, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-rose-600">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      {f}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {result.riskLevel === "medium" && !result.lawyerReviewRecommended && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <h3 className="text-sm font-bold text-amber-800">
                {isAr ? "مخاطر متوسطة" : "Medium Risk"}
              </h3>
              <p className="mt-1 text-xs leading-5 text-amber-700">
                {isAr
                  ? "مؤشر معلوماتي عام: قد يلزم الرجوع إلى محامٍ مرخّص للتأكد من ملاءمة العقد لوضعك الخاص."
                  : "General informational indicator: a licensed lawyer may be needed to confirm the contract fits your specific situation."}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Risk badge */}
      <div className="flex items-center gap-2">
        <Badge tone={riskTone as any}>
          {result.riskLevel === "high"
            ? isAr
              ? "مخاطر مرتفعة"
              : "High Risk"
            : result.riskLevel === "medium"
              ? isAr
                ? "مخاطر متوسطة"
                : "Medium Risk"
              : isAr
                  ? "مخاطر منخفضة"
                  : "Low Risk"}
        </Badge>
        <span className="text-xs text-ink-400">
          {result.contractNumber}
        </span>
      </div>

      {/* Contract preview */}
      <Card>
        <CardBody className="p-0">
      {/* Contract preview — F11: ALWAYS pass the server's HTML through the
          sanitizer before rendering with dangerouslySetInnerHTML, even though
          generate.ts escapes values: the browser-side defense must not depend
          on the server's construction being correct forever. */}
          <div
            className="prose prose-sm max-w-none"
            dangerouslySetInnerHTML={{ __html: sanitizeContractHtml(html) }}
          />
        </CardBody>
      </Card>
    </div>
  );
}
