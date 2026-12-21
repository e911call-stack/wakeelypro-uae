import Link from "next/link";
import {cookies} from "next/headers";
import {notFound} from "next/navigation";
import {requireSession} from "@/lib/session-server";
import {prisma} from "@/lib/db";
import {Card, CardBody} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
// Reuse the existing client components — they're UI-only, no dashboard-specific logic.
import {ContractStatusClient, PrintButton, LawyerReviewPanel} from "@/app/dashboard/contracts/[id]/contract-status-client";
import {ShareContractClient} from "@/app/dashboard/contracts/[id]/share-contract-client";
import {sanitizeContractHtml} from "@/lib/contracts/sanitize";
import {ArrowRight, ArrowLeft, AlertTriangle} from "lucide-react";

type ContractStatus = "draft" | "under_review" | "approved" | "signed" | "expired" | "voided";
type ContractRisk = "low" | "medium" | "high";

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

/**
 * Contract detail — migrated from /dashboard/contracts/[id].
 *
 * Reuses the existing client components (ContractStatusClient, ShareContractClient)
 * by importing them from their original path. They're UI-only and have no
 * dashboard-specific logic — only the back-link URL is updated to /app/contracts.
 *
 * Authorization is enforced server-side: contract.userId must match session.id
 * (or the user must be a reviewer/admin).
 */
export default async function ContractDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireSession();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const { id } = await params;
  const BackIcon = isAr ? ArrowRight : ArrowLeft;

  const contract = await prisma.generatedContract.findUnique({
    where: { id },
    include: {
      template: { select: { nameAr: true, nameEn: true, slug: true } },
      reviewedBy: { select: { name: true } },
    },
  });

  if (!contract) notFound();

  // Authorization: owner, reviewer, or admin only.
  const isOwner = contract.userId === session.id;
  const isReviewer = contract.reviewedByUserId === session.id;
  const isAdmin = session.role === "ADMIN";
  if (!isOwner && !isReviewer && !isAdmin) notFound();

  const status = contract.status as ContractStatus;
  const riskLevel = contract.riskLevel as ContractRisk;

  // Defense-in-depth / legacy-row guard: strip scripts, event handlers and
  // unsafe URLs from the stored document before it reaches the DOM or the
  // print window. Contracts saved after 2026-10 are regenerated server-side
  // and pass through unchanged.
  const safeHtml = sanitizeContractHtml(contract.generatedHtml) || "<p>(empty)</p>";

  const statusTone: Record<ContractStatus, "neutral" | "warning" | "info" | "success" | "danger"> = {
    draft: "neutral", under_review: "warning", approved: "info",
    signed: "success", expired: "danger", voided: "danger",
  };
  const riskTone: Record<ContractRisk, "success" | "warning" | "danger"> = {
    low: "success", medium: "warning", high: "danger",
  };

  return (
    <div className="container-page max-w-5xl py-8" dir={isAr ? "rtl" : "ltr"}>
      <Link
        href="/app/contracts"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900"
      >
        <BackIcon className="h-3.5 w-3.5" />
        {t("العودة للعقود", "Back to Contracts")}
      </Link>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-extrabold text-ink-900">
              {isAr ? contract.template.nameAr : contract.template.nameEn}
            </h1>
            <Badge tone={statusTone[status]}>{status}</Badge>
            <Badge tone={riskTone[riskLevel]}>
              {t("مخاطر", "Risk")}: {riskLevel}
            </Badge>
          </div>
          <p className="mt-1 font-mono text-xs text-ink-500">{contract.contractNumber}</p>
        </div>
        <div className="flex gap-2">
          <PrintButton html={safeHtml} locale={locale} />
          <ShareContractClient
            contractId={contract.id}
            contractNumber={contract.contractNumber}
            templateName={isAr ? contract.template.nameAr : contract.template.nameEn}
            riskLevel={riskLevel}
            locale={locale}
          />
        </div>
      </div>

      {contract.lawyerReviewRecommended && (
        <Card className="mb-4 border-amber-200 bg-amber-50/40">
          <CardBody className="flex items-center gap-3 py-4">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            <div>
              <p className="text-sm font-semibold text-amber-800">
                {t("مؤشر معلوماتي: قد يلزم الرجوع إلى محامٍ", "Informational indicator: a lawyer may be needed")}
              </p>
              <p className="text-xs text-amber-700">
                {t(
                  "هذا العقد يحتوي على بنود قد تحتاج إلى مراجعة قانونية متخصصة.",
                  "This contract contains clauses that may need specialized legal review.",
                )}
              </p>
            </div>
          </CardBody>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Contract preview — main column */}
        <Card className="lg:col-span-2">
          <CardBody>
            <div
              className="prose prose-sm max-w-none text-ink-800"
              dangerouslySetInnerHTML={{ __html: safeHtml }}
            />
          </CardBody>
        </Card>

        {/* Sidebar — status, metadata, review */}
        <div className="space-y-4">
          <Card>
            <CardBody className="space-y-3">
              <h3 className="text-sm font-bold uppercase tracking-wide text-ink-500">
                {t("معلومات العقد", "Contract Info")}
              </h3>
              <div className="flex items-center justify-between text-sm">
                <span className="text-ink-600">{t("تاريخ الإنشاء", "Created")}</span>
                <span className="font-semibold text-ink-900">
                  {new Date(contract.createdAt).toLocaleDateString(isAr ? "ar-AE" : "en-US")}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-ink-600">{t("آخر تحديث", "Updated")}</span>
                <span className="font-semibold text-ink-900">
                  {new Date(contract.updatedAt).toLocaleDateString(isAr ? "ar-AE" : "en-US")}
                </span>
              </div>
              {contract.reviewedBy && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-ink-600">{t("راجعه", "Reviewed by")}</span>
                  <span className="font-semibold text-ink-900">{contract.reviewedBy.name}</span>
                </div>
              )}
            </CardBody>
          </Card>

          {isOwner && (
            <ContractStatusClient
              contractId={contract.id}
              currentStatus={status}
              locale={locale}
            />
          )}

          {(isReviewer || isAdmin) && contract.status === "under_review" && (
            <LawyerReviewPanel contractId={contract.id} locale={locale} />
          )}
        </div>
      </div>
    </div>
  );
}
