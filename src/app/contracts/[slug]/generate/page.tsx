import Link from "next/link";
import {cookies} from "next/headers";
import {notFound} from "next/navigation";
import {getTemplateBySlug, getTemplateSteps} from "@/lib/contracts/templates";
import {ContractWizard} from "./contract-wizard-client";
import type {Locale} from "@/lib/i18n";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const template = getTemplateBySlug(slug);
  if (!template) return { title: "غير موجود" };
  return {
    title: `${template.nameAr} | مولّد العقود | WakeelyPro`,
    description: template.descriptionAr,
  };
}

export default async function ContractGeneratePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const template = getTemplateBySlug(slug);
  if (!template) notFound();

  const cookieStore = await cookies();
  const locale: Locale = cookieStore.get("NEXT_LOCALE")?.value === "en" ? "en" : "ar";
  const isAr = locale === "ar";
  const totalSteps = getTemplateSteps(template);
  const _stepLabels = getTemplateSteps(template).toString(); // just for checking

  return (
    <div className="container-page pb-24 lg:pb-12">
      {/* Breadcrumb */}
      <nav className="mb-6 flex items-center gap-2 text-sm text-ink-500">
        <Link href="/contracts" className="hover:text-brand-600 transition-colors">
          {isAr ? "مولّد العقود" : "Contract Generator"}
        </Link>
        <span>/</span>
        <span className="text-ink-800 font-medium">
          {isAr ? template.nameAr : template.nameEn}
        </span>
      </nav>

      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-extrabold text-ink-900 sm:text-3xl">
          {isAr ? template.nameAr : template.nameEn}
        </h1>
        <p className="mt-2 text-sm leading-6 text-ink-500">
          {isAr ? template.descriptionAr : template.descriptionEn}
        </p>
        {template.legalBasisAr && (
          <p className="mt-2 text-xs text-ink-400">
            {isAr ? "الأساس القانوني: " : "Legal basis: "}
            {isAr ? template.legalBasisAr : template.legalBasisEn}
          </p>
        )}
      </div>

      {/* Wizard */}
      <ContractWizard
        template={template}
        totalSteps={totalSteps}
        locale={locale}
      />
    </div>
  );
}
