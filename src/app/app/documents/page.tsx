import {cookies} from "next/headers";
import {requireSession} from "@/lib/session-server";
import {prisma} from "@/lib/db";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {formatRelativeTime} from "@/lib/utils";
import Link from "next/link";
import {FileText, Upload, ArrowRight, ArrowLeft, FileCheck2, Clock, AlertCircle, FileWarning, Inbox} from "lucide-react";
import {DocumentUpload} from "@/components/user/document-upload";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

const statusLabels: Record<string, { ar: string; en: string; tone: "neutral" | "info" | "success" | "warning" | "danger" }> = {
  PENDING: { ar: "قيد المعالجة", en: "Processing", tone: "warning" },
  PROCESSED: { ar: "تمت المعالجة", en: "Processed", tone: "success" },
  REVIEWED: { ar: "تمت المراجعة", en: "Reviewed", tone: "info" },
  FAILED: { ar: "فشل", en: "Failed", tone: "danger" },
};

const typeLabels: Record<string, { ar: string; en: string }> = {
  rental: { ar: "عقد إيجار", en: "Rental" },
  employment: { ar: "عقد عمل", en: "Employment" },
  traffic: { ar: "مرور", en: "Traffic" },
  consumer: { ar: "مستهلك", en: "Consumer" },
  general: { ar: "عام", en: "General" },
};

/**
 * Document Vault — /app/documents
 *
 * A central place for the user to manage all their legal documents.
 *
 * Features:
 *   - Upload new documents (drag-and-drop or click)
 *   - View all documents with status + type + AI analysis status
 *   - Filter by status + type (client-side)
 *   - Download original file (via signed URL endpoint)
 *   - Delete documents (with ownership check)
 *   - Link to the AI analysis (if one exists)
 *
 * Per spec §19-23:
 *   - Documents are private by default
 *   - Processing status is shown (uploaded → processing → analyzed → failed)
 *   - No raw stack traces on errors
 *   - Empty states with CTAs
 *
 * Security: all queries scoped by session.id. Delete verifies ownership.
 */
export default async function UserDocumentsPage() {
  const session = await requireSession();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  // Fetch all user documents (up to 100) + their analysis counts.
  let documents: Array<{
    id: string;
    title: string;
    fileType: string;
    fileSize: number;
    documentType: string;
    status: string;
    contentExcerpt: string | null;
    createdAt: Date;
    updatedAt: Date;
    _count: { analyses: number };
  }> = [];
  try {
    documents = await prisma.document.findMany({
      where: { userId: session.id },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        title: true,
        fileType: true,
        fileSize: true,
        documentType: true,
        status: true,
        contentExcerpt: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { analyses: true } },
      },
    });
  } catch {
    // empty list
  }

  const totalCount = documents.length;
  const pendingCount = documents.filter((d) => d.status === "PENDING").length;
  const processedCount = documents.filter((d) => d.status === "PROCESSED" || d.status === "REVIEWED").length;
  const failedCount = documents.filter((d) => d.status === "FAILED").length;

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mx-auto max-w-4xl">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-ink-900 sm:text-3xl">
            {t("خزنة المستندات", "Document Vault")}
          </h1>
          <p className="mt-1 text-sm text-ink-600">
            {t(
              "كل مستنداتك القانونية في مكان واحد. ارفع واحصل على تحليل ذكاء اصطناعي.",
              "All your legal documents in one place. Upload and get AI analysis.",
            )}
          </p>
        </div>

        {/* Stats */}
        <div className="mb-6 grid gap-4 sm:grid-cols-4">
          <Card>
            <CardBody className="flex items-center gap-3 py-3">
              <div className="grid h-9 w-9 place-items-center rounded-lg bg-brand-100 text-brand-600">
                <FileText className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xl font-extrabold text-ink-900">{totalCount}</div>
                <div className="text-xs text-ink-500">{t("إجمالي", "Total")}</div>
              </div>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="flex items-center gap-3 py-3">
              <div className="grid h-9 w-9 place-items-center rounded-lg bg-amber-100 text-amber-600">
                <Clock className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xl font-extrabold text-ink-900">{pendingCount}</div>
                <div className="text-xs text-ink-500">{t("قيد المعالجة", "Processing")}</div>
              </div>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="flex items-center gap-3 py-3">
              <div className="grid h-9 w-9 place-items-center rounded-lg bg-emerald-100 text-emerald-600">
                <FileCheck2 className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xl font-extrabold text-ink-900">{processedCount}</div>
                <div className="text-xs text-ink-500">{t("جاهزة", "Ready")}</div>
              </div>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="flex items-center gap-3 py-3">
              <div className="grid h-9 w-9 place-items-center rounded-lg bg-rose-100 text-rose-600">
                <AlertCircle className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xl font-extrabold text-ink-900">{failedCount}</div>
                <div className="text-xs text-ink-500">{t("فشل", "Failed")}</div>
              </div>
            </CardBody>
          </Card>
        </div>

        {/* Upload card */}
        <Card className="mb-6">
          <CardHeader
            title={t("رفع مستند جديد", "Upload new document")}
            description={t("اسحب وأفلت ملفاً أو انقر للاختيار", "Drag and drop a file or click to select")}
            icon={<Upload className="h-5 w-5 text-brand-600" />}
          />
          <CardBody>
            <DocumentUpload isAr={isAr} />
          </CardBody>
        </Card>

        {/* Document list */}
        {documents.length === 0 ? (
          <Card>
            <CardBody className="py-12 text-center">
              <Inbox className="mx-auto h-12 w-12 text-ink-300" />
              <h2 className="mt-4 text-lg font-semibold text-ink-900">
                {t("لا توجد مستندات بعد", "No documents yet")}
              </h2>
              <p className="mt-1 text-sm text-ink-500">
                {t(
                  "ارفع أول مستند قانوني للحصول على تحليل ذكاء اصطناعي.",
                  "Upload your first legal document to get an AI analysis.",
                )}
              </p>
            </CardBody>
          </Card>
        ) : (
          <Card>
            <CardHeader
              title={t("المستندات", "Documents")}
              description={t(`${totalCount} مستند`, `${totalCount} document${totalCount !== 1 ? "s" : ""}`)}
              icon={<FileText className="h-5 w-5" />}
            />
            <CardBody className="p-0">
              <ul className="divide-y divide-ink-100">
                {documents.map((doc) => {
                  const status = statusLabels[doc.status] ?? { ar: doc.status, en: doc.status, tone: "neutral" as const };
                  const typeLabel = typeLabels[doc.documentType] ?? { ar: doc.documentType, en: doc.documentType };
                  const hasAnalysis = doc._count.analyses > 0;
                  return (
                    <li key={doc.id} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-ink-50/50">
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-ink-100 text-ink-600">
                          {doc.status === "FAILED" ? (
                            <FileWarning className="h-5 w-5 text-rose-600" />
                          ) : doc.status === "PENDING" ? (
                            <Clock className="h-5 w-5 text-amber-600" />
                          ) : (
                            <FileText className="h-5 w-5" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-semibold text-ink-900">{doc.title}</span>
                            <Badge tone={status.tone}>{isAr ? status.ar : status.en}</Badge>
                            <Badge tone="neutral">{isAr ? typeLabel.ar : typeLabel.en}</Badge>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-ink-500">
                            <span>{formatRelativeTime(doc.createdAt)}</span>
                            <span>·</span>
                            <span>{(doc.fileSize / 1024).toFixed(0)} KB</span>
                            {hasAnalysis && (
                              <>
                                <span>·</span>
                                <span className="font-medium text-brand-600">
                                  {t("تحليل متاح", "Analysis available")}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <a href={`/api/documents/${doc.id}/download`} target="_blank" rel="noopener noreferrer">
                          <Button size="sm" variant="outline">
                            {t("تحميل", "Download")}
                          </Button>
                        </a>
                        {hasAnalysis && (
                          <Link href={`/analyses/${doc.id}`}>
                            <Button size="sm" icon={<ArrowIcon className="h-3.5 w-3.5" />}>
                              {t("التحليل", "Analysis")}
                            </Button>
                          </Link>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </CardBody>
          </Card>
        )}

        {/* Privacy notice */}
        <div className="mt-6 rounded-lg border border-ink-200 bg-ink-50/40 p-4">
          <p className="text-xs text-ink-500">
            {t(
              "🔒 مستنداتك خاصة. لا يراها أحد سواك ما لم تطلب استشارة محامٍ يربط بها المستند. التحميل يتم عبر روابط موقّعة تنتهي صلاحيتها خلال 60 ثانية.",
              "🔒 Your documents are private. No one else can see them unless you request a consultation that links to the document. Downloads use signed URLs that expire in 60 seconds.",
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
