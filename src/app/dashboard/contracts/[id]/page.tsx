import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { getServerSession } from "@/lib/session-server";
import { prisma } from "@/lib/db";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ContractStatusClient, PrintButton, LawyerReviewPanel } from "./contract-status-client";
import { ShareContractClient } from "./share-contract-client";
import { sanitizeContractHtml } from "@/lib/contracts/sanitize";
import {
  ArrowRight,
  AlertTriangle,
  AlertCircle,
  ShieldCheck,
  Calendar,
  Clock,
  MessageSquare,
} from "lucide-react";

type ContractStatus = "draft" | "under_review" | "approved" | "signed" | "expired" | "voided";
type ContractRisk = "low" | "medium" | "high";

async function getLocale(): Promise<string> {
  try {
    const c = await cookies();
    return c.get("NEXT_LOCALE")?.value ?? "ar";
  } catch {
    return "ar";
  }
}

export default async function ContractDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getServerSession();
  const locale = await getLocale();
  const { id } = await params;
  const t = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const contract = session
    ? await prisma.generatedContract.findUnique({
        where: { id },
        include: {
          template: { select: { nameAr: true, nameEn: true, slug: true } },
          reviewedBy: { select: { name: true } },
        },
      })
    : null;

  // Allow owner or assigned reviewer to view
  const isOwner = contract?.userId === session?.id;
  const isReviewer = contract?.reviewedByUserId === session?.id;
  const isAdmin = session?.role === "ADMIN";

  if (!contract || !(isOwner || isReviewer || isAdmin)) {
    notFound();
  }

  const status = contract.status as ContractStatus;
  const riskLevel = contract.riskLevel as ContractRisk;

  const riskFactors = Array.isArray(contract.riskFactors)
    ? (contract.riskFactors as string[])
    : [];

  const showShareButton =
    isOwner &&
    status === "draft" &&
    (riskLevel === "medium" || riskLevel === "high" || contract.lawyerReviewRecommended);

  // Show review panel when current user is the assigned reviewer and contract is under review
  const showReviewPanel =
    isReviewer &&
    status === "under_review";

  const statusTone: Record<ContractStatus, "neutral" | "warning" | "info" | "success" | "danger"> = {
    draft: "neutral",
    under_review: "warning",
    approved: "info",
    signed: "success",
    expired: "danger",
    voided: "danger",
  };

  const statusLabel: Record<ContractStatus, { ar: string; en: string }> = {
    draft: { ar: "مسودة", en: "Draft" },
    under_review: { ar: "قيد المراجعة", en: "Under Review" },
    approved: { ar: "مُوافق عليه", en: "Approved" },
    signed: { ar: "موقّع", en: "Signed" },
    expired: { ar: "منتهي", en: "Expired" },
    voided: { ar: "ملغى", en: "Voided" },
  };

  const riskTone: Record<ContractRisk, "success" | "warning" | "danger"> = {
    low: "success",
    medium: "warning",
    high: "danger",
  };

  const riskLabel: Record<ContractRisk, { ar: string; en: string }> = {
    low: { ar: "منخفض", en: "Low" },
    medium: { ar: "متوسط", en: "Medium" },
    high: { ar: "مرتفع", en: "High" },
  };

  const templateName = locale === "ar" ? contract.template.nameAr : contract.template.nameEn;

  // Defense-in-depth / legacy-row guard: strip scripts, event handlers and
  // unsafe URLs from the stored document before it reaches the DOM or the
  // print window. Contracts saved after 2026-10 are regenerated server-side
  // and pass through unchanged.
  const safeHtml = sanitizeContractHtml(contract.generatedHtml);

  return (
    <div className="container-page py-10">
      <Link
        href="/dashboard/contracts"
        className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-brand-700"
      >
        <ArrowRight className="h-4 w-4 flip-rtl" />
        {t("العودة لعقودي", "Back to My Contracts")}
      </Link>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-ink-900 sm:text-3xl">
            {templateName}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <span className="font-mono text-sm text-ink-500">{contract.contractNumber}</span>
            <Badge tone={statusTone[status]}>
              {locale === "ar"
                ? statusLabel[status].ar
                : statusLabel[status].en}
            </Badge>
            <Badge tone={riskTone[riskLevel]}>
              {locale === "ar"
                ? riskLabel[riskLevel].ar
                : riskLabel[riskLevel].en}
            </Badge>
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-xs text-ink-500">
            <Calendar className="h-3.5 w-3.5" />
            {contract.createdAt.toLocaleDateString(
              locale === "ar" ? "ar-AE" : "en-US",
              { dateStyle: "medium" },
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <PrintButton html={safeHtml} locale={locale} />
          {showShareButton && (
            <ShareContractClient
              contractId={contract.id}
              contractNumber={contract.contractNumber}
              templateName={templateName}
              riskLevel={riskLevel}
              locale={locale}
            />
          )}
          {isOwner && (
            <ContractStatusClient
              contractId={contract.id}
              currentStatus={status}
              locale={locale}
            />
          )}
        </div>
      </div>

      {/* Lawyer review panel (shown to assigned reviewer) */}
      {showReviewPanel && (
        <LawyerReviewPanel
          contractId={contract.id}
          locale={locale}
        />
      )}

      {/* Under review banner (shown to owner) */}
      {status === "under_review" && isOwner && (
        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-5">
          <div className="flex items-start gap-3">
            <Clock className="mt-0.5 h-6 w-6 shrink-0 text-amber-600" />
            <div>
              <h3 className="text-base font-bold text-amber-800">
                {t("هذا العقد قيد المراجعة", "This contract is under review")}
              </h3>
              <p className="mt-1 text-sm leading-6 text-amber-700">
                {t(
                  "تم إرسال هذا العقد لمحامٍ مرخص للمراجعة. سيتم إعلامك فور اكتمال المراجعة.",
                  "This contract has been sent to a licensed lawyer for review. You will be notified once the review is complete.",
                )}
              </p>
              {contract.reviewedBy && (
                <p className="mt-2 text-xs text-amber-600">
                  {t("المراجع: ", "Reviewer: ")}
                  <span className="font-semibold">{contract.reviewedBy.name}</span>
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {riskLevel === "high" && contract.lawyerReviewRecommended && (
        <div className="mb-6 rounded-xl border border-rose-200 bg-rose-50 p-5">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-6 w-6 shrink-0 text-rose-600" />
            <div>
              <h3 className="text-base font-bold text-rose-800">
                {t("يُنصح بمراجعة محامٍ", "Lawyer Review Recommended")}
              </h3>
              <p className="mt-1 text-sm leading-6 text-rose-700">
                {t(
                  "نظراً لطبيعة هذا العقد ومستوى المخاطر المرتفع، نوصي بشدة بمراجعة محامٍ مرخص في الإمارات قبل التوقيع.",
                  "Given the nature of this contract and high risk level, we strongly recommend review by a licensed UAE attorney before signing.",
                )}
              </p>
              {riskFactors.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {riskFactors.map((f, i) => (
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

      {riskLevel === "medium" && contract.lawyerReviewRecommended && (
        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <h3 className="text-sm font-bold text-amber-800">
                {t("مخاطر متوسطة", "Medium Risk")}
              </h3>
              <p className="mt-1 text-xs leading-5 text-amber-700">
                {t(
                  "يُنصح بمراجعة محامٍ لضمان ملاءمة العقد لوضعك الخاص.",
                  "Lawyer review is recommended to ensure the contract fits your specific situation.",
                )}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Lawyer review notes */}
      {status === "approved" && contract.reviewNotes && (
        <div className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 p-5">
          <div className="flex items-start gap-3">
            <MessageSquare className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
            <div className="flex-1">
              <h3 className="text-base font-bold text-emerald-800">
                {t("ملاحظات المراجعة", "Review Notes")}
              </h3>
              {contract.reviewedBy && (
                <p className="mt-1 text-xs text-emerald-600">
                  {contract.reviewedBy.name}
                  {contract.reviewedAt && (
                    <>
                      {" · "}
                      {contract.reviewedAt.toLocaleDateString(
                        locale === "ar" ? "ar-AE" : "en-US",
                        { dateStyle: "medium" },
                      )}
                    </>
                  )}
                </p>
              )}
              <div className="mt-2 rounded-lg border border-emerald-200 bg-white p-4">
                <p className="whitespace-pre-wrap text-sm leading-7 text-ink-800">
                  {contract.reviewNotes}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      <Card>
        <CardBody className="p-0">
          <div
            className="prose prose-sm max-w-none"
            dangerouslySetInnerHTML={{ __html: safeHtml }}
          />
        </CardBody>
      </Card>
    </div>
  );
}
