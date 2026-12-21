import type { Metadata } from "next";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { verifySessionStrict } from "@/lib/session-server";
import Link from "next/link";
import { ServiceRequestForm } from "@/components/service-request-form";
import { contactFromAccount } from "@/lib/service-request-contact";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

interface PageProps {
  searchParams: Promise<{ title?: string; ref?: string }>;
}

/**
 * Request a specific legal service. Registered users only: visitors are asked
 * to sign in first, and the request returns here afterwards. The form is emailed
 * to the team and is not the AI intake. Contact details come from the account.
 */
export default async function RequestServicePage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const c = await cookies();
  const locale: "ar" | "en" = c.get("NEXT_LOCALE")?.value === "en" ? "en" : "ar";
  const t = (a: string, e: string) => (locale === "ar" ? a : e);

  /* Links without a service (e.g. the Sejal banner) still get the form: a
     general consultation request is used when no service title is given. */
  const serviceTitle =
    (sp.title ?? "").trim().slice(0, 200) ||
    t("طلب استشارة قانونية عامة", "General legal consultation request");
  const serviceRef = (sp.ref ?? "").trim().slice(0, 100) || "general";

  const session = await verifySessionStrict();
  let initial = { name: "", email: "", phone: "" };
  if (session) {
    const u = await prisma.user.findUnique({
      where: { id: session.id },
      select: { name: true, email: true, phone: true },
    });
    if (u) initial = contactFromAccount(u);
  }

  const here = `/request-service?${new URLSearchParams({ ref: serviceRef, title: serviceTitle }).toString()}`;
  const signInHref = `/gate?callbackUrl=${encodeURIComponent(here)}`;

  const steps = [
    { n: "1", ar: "أرسل بياناتك وتفاصيل حالتك", en: "Send your details and a summary of your matter" },
    { n: "2", ar: "يراجع فريقنا الطلب ويحدد الخدمة المناسبة", en: "Our team reviews the request and confirms the right service" },
    { n: "3", ar: "يتواصل معك المحامي المختص مباشرةً", en: "The relevant attorney contacts you directly" },
  ];

  return (
    <div className="bg-ink-50/60">
      <div className="container-page py-12 sm:py-16">
        <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          {/* Summary */}
          <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-brand-600">
                {t("طلب خدمة", "Service request")}
              </p>
              <h1 className="mt-2 text-2xl font-extrabold leading-snug text-ink-900 sm:text-3xl">
                {serviceTitle || t("طلب خدمة قانونية", "Request a legal service")}
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-ink-600">
                {t(
                  "هذا ليس تحليلاً آلياً ولا يتضمن سعراً ثابتاً. يقدّم الطلب للمحامي أو الفريق المختص لمراجعته.",
                  "This is not an automated analysis and shows no fixed price. Your request goes to the relevant attorney or team for review.",
                )}
              </p>
            </div>

            <ol className="space-y-4">
              {steps.map((s) => (
                <li key={s.n} className="flex items-start gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">
                    {s.n}
                  </span>
                  <span className="pt-0.5 text-sm text-ink-700">{t(s.ar, s.en)}</span>
                </li>
              ))}
            </ol>
          </aside>

          {/* Form */}
          <div className="rounded-2xl border border-ink-100 bg-white p-6 shadow-sm sm:p-8">
            {!session ? (
              <div className="space-y-5 text-center">
                <p className="text-lg font-bold text-ink-900">
                  {t("سجّل دخولك لإرسال الطلب", "Sign in to send your request")}
                </p>
                <p className="text-sm text-ink-600">
                  {t(
                    "طلبات الخدمات متاحة للمستخدمين المسجلين فقط، لنتمكن من الرد عليك عبر حسابك.",
                    "Service requests are available to registered users only, so we can respond through your account.",
                  )}
                </p>
                <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
                  <Link
                    href={signInHref}
                    className="inline-flex items-center justify-center rounded-xl bg-brand-600 px-6 py-3 text-base font-bold text-white shadow-md transition hover:bg-brand-700"
                  >
                    {t("تسجيل الدخول", "Sign in")}
                  </Link>
                  <Link
                    href={signInHref}
                    className="inline-flex items-center justify-center rounded-xl border-2 border-ink-300 bg-white px-6 py-3 text-base font-bold text-ink-900 hover:border-ink-500"
                  >
                    {t("إنشاء حساب جديد", "Create an account")}
                  </Link>
                </div>
              </div>
            ) : (
              <ServiceRequestForm
                locale={locale}
                serviceTitle={serviceTitle}
                serviceRef={serviceRef}
                initial={initial}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
