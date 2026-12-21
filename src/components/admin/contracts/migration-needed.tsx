import { AlertTriangle } from "lucide-react";

/**
 * Shown instead of a crash when this environment's database does not yet
 * have the legal-agreements tables (e.g. a stale preview deployment whose
 * branched database predates migration 20261219000000_legal_agreements).
 * Production is unaffected once the migration is applied.
 */
export function MigrationNeededCard() {
  return (
    <div className="container-page py-8" dir="rtl">
      <div className="mx-auto max-w-2xl rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center">
        <AlertTriangle className="mx-auto h-10 w-10 text-amber-600" />
        <h1 className="mt-3 text-lg font-extrabold text-amber-900">
          قاعدة بيانات هذه البيئة تحتاج إلى تحديث
        </h1>
        <p className="mt-2 text-sm leading-8 text-amber-800">
          جداول العقود والاتفاقيات غير موجودة في قاعدة بيانات هذا النشر (غالباً بيئة
          معاينة قديمة). طبّق ترحيل قاعدة البيانات
          <code dir="ltr" className="mx-1 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-semibold">
            20261219000000_legal_agreements
          </code>
          على قاعدة بيانات هذه البيئة، أو استخدم موقع الإنتاج الرئيسي.
        </p>
        <p dir="ltr" className="mt-2 text-left text-xs leading-6 text-amber-700">
          This environment&apos;s database predates the legal-agreements migration.
          Apply migration 20261219000000_legal_agreements or use the production site.
        </p>
      </div>
    </div>
  );
}
