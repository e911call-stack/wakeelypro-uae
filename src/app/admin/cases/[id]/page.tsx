import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/session-server";
import { getAdminCaseById, getAssignableLawyers } from "@/lib/admin/cases";
import { AdminActionButton } from "@/components/admin/action-button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  ArrowRight, ArrowLeft, User, Scale, FileText, MessageSquare,
  Calendar, MapPin, AlertCircle, CheckCircle2,
} from "lucide-react";
import { AssignCaseForm } from "./assign-case-form";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

export default async function AdminCaseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("cases:read");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const { id } = await params;
  const [matter, assignableLawyers] = await Promise.all([
    getAdminCaseById(id),
    getAssignableLawyers(),
  ]);
  if (!matter) notFound();

  const BackIcon = isAr ? ArrowRight : ArrowLeft;
  const isStale = (Date.now() - matter.updatedAt.getTime()) > 30 * 24 * 60 * 60 * 1000;
  const isClosed = matter.status === "closed" || matter.status === "resolved";

  return (
    <div className="container-page max-w-5xl py-8" dir={isAr ? "rtl" : "ltr"}>
      <Link href="/admin/cases" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900">
        <BackIcon className="h-3.5 w-3.5" />
        {t("العودة للقضايا", "Back to Cases")}
      </Link>

      {/* Header */}
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-extrabold text-ink-900">{matter.title}</h1>
            <Badge tone={matter.status === "resolved" || matter.status === "closed" ? "success" : matter.status === "active" ? "info" : "warning"}>
              {matter.status}
            </Badge>
            {isStale && (
              <Badge tone="warning" icon={<AlertCircle className="h-3 w-3" />}>
                {t("متوقف 30+ يوم", "Stale 30+ days")}
              </Badge>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-ink-500">
            {matter.city && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {matter.city}</span>}
            {matter.urgency && <span className="inline-flex items-center gap-1"><AlertCircle className="h-3.5 w-3.5" /> {matter.urgency}</span>}
            {matter.deadline && (
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" />
                {t("الموعد النهائي", "Deadline")}: {matter.deadline.toLocaleDateString(isAr ? "ar-AE" : "en-US")}
              </span>
            )}
            <span>{t("أُنشئت", "Created")}: {matter.createdAt.toLocaleDateString(isAr ? "ar-AE" : "en-US")}</span>
          </div>
        </div>

        {/* Status change */}
        {!isClosed && (
          <AdminActionButton
            href={`/api/admin/cases/${matter.id}/status`}
            body={{ status: "active" }}
            label={t("تفعيل القضية", "Activate Case")}
            variant="outline"
            icon={<CheckCircle2 className="h-4 w-4" />}
          />
        )}
      </div>

      {/* People */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader title={t("العميل", "Client")} icon={<User className="h-5 w-5" />} />
          <CardBody>
            <Link href={`/admin/users/${matter.clientId}`} className="block">
              <div className="font-semibold text-ink-900 hover:text-brand-700">{matter.clientName}</div>
              {matter.clientEmail && <div className="text-sm text-ink-500">{matter.clientEmail}</div>}
              <div className="text-sm text-ink-500">{matter.clientPhone}</div>
            </Link>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("المحامي", "Lawyer")} icon={<Scale className="h-5 w-5" />} />
          <CardBody>
            {matter.lawyerName ? (
              <Link href={`/admin/lawyers/${matter.lawyerId}`} className="block">
                <div className="font-semibold text-ink-900 hover:text-brand-700">{matter.lawyerName}</div>
                {matter.lawyerBarNumber && <div className="text-sm text-ink-500">{t("رقم النقابة", "Bar #")}: {matter.lawyerBarNumber}</div>}
              </Link>
            ) : (
              <div>
                <p className="mb-3 text-sm text-amber-600">{t("لا محامٍ مُسند.", "No lawyer assigned.")}</p>
                <AssignCaseForm caseId={matter.id} lawyers={assignableLawyers} isAr={isAr} />
              </div>
            )}
            {matter.lawyerName && (
              <div className="mt-3">
                <AssignCaseForm caseId={matter.id} lawyers={assignableLawyers} isAr={isAr} reassign />
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Facts + Notes */}
      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        {matter.facts && (
          <Card>
            <CardHeader title={t("الوقائع", "Facts")} />
            <CardBody>
              <p className="whitespace-pre-wrap text-sm leading-7 text-ink-800">{matter.facts}</p>
            </CardBody>
          </Card>
        )}
        {matter.notes && (
          <Card>
            <CardHeader title={t("ملاحظات", "Notes")} />
            <CardBody>
              <p className="whitespace-pre-wrap text-sm leading-7 text-ink-800">{matter.notes}</p>
            </CardBody>
          </Card>
        )}
      </div>

      {/* AI Analysis */}
      {matter.aiAnalysis && (
        <Card className="mb-6">
          <CardHeader title={t("تحليل الذكاء الاصطناعي", "AI Analysis")} icon={<MessageSquare className="h-5 w-5" />} />
          <CardBody>
            <p className="whitespace-pre-wrap text-sm leading-7 text-ink-800">{matter.aiAnalysis}</p>
          </CardBody>
        </Card>
      )}

      {/* Documents */}
      <Card className="mb-6">
        <CardHeader
          title={t("المستندات", "Documents")}
          description={t(`${matter.documents.length} مستند`, `${matter.documents.length} documents`)}
          icon={<FileText className="h-5 w-5" />}
        />
        <CardBody>
          {matter.documents.length === 0 ? (
            <p className="text-sm text-ink-400">{t("لا مستندات.", "No documents.")}</p>
          ) : (
            <ul className="space-y-2">
              {matter.documents.map((d) => (
                <li key={d.id} className="flex items-center justify-between text-sm">
                  <Link href={`/admin/documents/${d.id}`} className="truncate font-medium text-ink-900 hover:text-brand-700">
                    <FileText className="me-2 inline h-4 w-4 text-ink-400" />
                    {d.fileName}
                  </Link>
                  <div className="flex items-center gap-2 text-xs text-ink-400">
                    <span>{d.fileType}</span>
                    <span>{new Date(d.createdAt).toLocaleDateString(isAr ? "ar-AE" : "en-US")}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      {/* Conversations */}
      {matter.conversations.length > 0 && (
        <Card>
          <CardHeader title={t("المحادثات", "Conversations")} icon={<MessageSquare className="h-5 w-5" />} />
          <CardBody>
            <ul className="space-y-2">
              {matter.conversations.map((conv) => (
                <li key={conv.id} className="flex items-center justify-between text-sm">
                  <span className="font-mono text-xs text-ink-500">{conv.id.slice(0, 12)}…</span>
                  <div className="flex items-center gap-2">
                    <Badge tone="info">{conv.kind}</Badge>
                    <span className="text-xs text-ink-400">{new Date(conv.createdAt).toLocaleDateString(isAr ? "ar-AE" : "en-US")}</span>
                  </div>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
