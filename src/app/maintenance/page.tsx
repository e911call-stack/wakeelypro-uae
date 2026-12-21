import Link from "next/link";
import { cookies } from "next/headers";
import { getMaintenanceMessage } from "@/lib/admin/settings";
import { Scale, Wrench, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

/**
 * Public maintenance page.
 *
 * Shown when the admin enables the `maintenance_mode` feature flag.
 * Admins always see the normal site (the gate is in the layout, not here).
 *
 * The page renders the localized message from the flag's errorMessageAr /
 * errorMessageEn fields, with a sensible default if those are empty.
 */
export default async function MaintenancePage() {
  const locale = await getLocale();
  const isAr = locale === "ar";
  const message = await getMaintenanceMessage();

  const ar = message?.ar ?? "الموقع قيد الصيانة حالياً. سنعود قريباً.";
  const en = message?.en ?? "The site is under maintenance. We'll be back shortly.";

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-ink-50 to-white px-6 py-12"
    >
      <div className="w-full max-w-md text-center">
        {/* Brand */}
        <div className="mx-auto mb-8 grid h-16 w-16 place-items-center rounded-2xl bg-brand-600 text-white shadow-lg">
          <Scale className="h-8 w-8" />
        </div>

        {/* Maintenance icon */}
        <div className="mx-auto mb-6 grid h-20 w-20 place-items-center rounded-full bg-amber-100 text-amber-700">
          <Wrench className="h-10 w-10 animate-pulse" />
        </div>

        <h1 className="mb-3 text-3xl font-extrabold text-ink-900">
          {isAr ? "قيد الصيانة" : "Under Maintenance"}
        </h1>

        <p className="mb-8 text-base text-ink-600">
          {isAr ? ar : en}
        </p>

        <div className="rounded-xl border border-ink-200 bg-white p-4 text-sm text-ink-600">
          <p className="font-semibold text-ink-900">
            {isAr ? "ما الذي يعنيه هذا؟" : "What does this mean?"}
          </p>
          <ul className="mt-2 space-y-1 text-start text-xs">
            <li>
              {isAr
                ? "• نعمل على تحسين المنصة حالياً."
                : "• We're working on improving the platform."}
            </li>
            <li>
              {isAr
                ? "• لن تتمكن من تسجيل الدخول أو استخدام الخدمات حتى ننتهي."
                : "• You won't be able to sign in or use services until we're done."}
            </li>
            <li>
              {isAr
                ? "• بياناتك آمنة ولن تتأثر."
                : "• Your data is safe and won't be affected."}
            </li>
          </ul>
        </div>

        <p className="mt-8 text-xs text-ink-400">
          {isAr
            ? "شكراً لصبرك. إذا كانت لديك أسئلة عاجلة، تواصل مع"
            : "Thanks for your patience. If you have an urgent question, contact"}{" "}
          <a href="mailto:support@wakeelypro.ae" className="font-semibold text-brand-600 hover:underline" dir="ltr">
            support@wakeelypro.ae
          </a>
        </p>

        <Link href="/" className="mt-6 inline-block">
          <Button variant="outline" size="sm" icon={<ArrowLeft className="h-3.5 w-3.5" />}>
            {isAr ? "العودة للصفحة الرئيسية" : "Back to home"}
          </Button>
        </Link>
      </div>
    </div>
  );
}
