import Link from "next/link";
import {cookies} from "next/headers";
import {notFound} from "next/navigation";
import {prisma} from "@/lib/db";
import {requireSession} from "@/lib/session-server";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {Alert} from "@/components/ui/alert";
import {Button} from "@/components/ui/button";
import {formatRelativeTime, formatDate} from "@/lib/utils";
import {Gavel, FileText, MessageSquare, Sparkles, ArrowRight, ArrowLeft, ShieldAlert, CheckCircle2, Clock, Loader2, AlertCircle, History} from "lucide-react";
import {MatterWorkflowClient} from "./matter-workflow-client";
import {MatterTabs} from "@/components/user/matter-tabs";
import {getMatterTimeline, getNextAction} from "@/lib/user/matter-timeline";

export const dynamic = "force-dynamic";

const statusLabels: Record<string, { ar: string; en: string; tone: "neutral" | "info" | "success" | "warning" | "danger" }> = {
  new_matter: { ar: "جديدة", en: "New", tone: "info" },
  intake: { ar: "تحليل", en: "Intake", tone: "info" },
  awaiting_documents: { ar: "بانتظار المستندات", en: "Awaiting documents", tone: "warning" },
  lawyer_requested: { ar: "تم طلب محامٍ", en: "Lawyer requested", tone: "warning" },
  lawyer_assigned: { ar: "تم إسناد محامٍ", en: "Lawyer assigned", tone: "info" },
  consultation_scheduled: { ar: "استشارة مجدولة", en: "Consultation scheduled", tone: "info" },
  active: { ar: "نشطة", en: "Active", tone: "info" },
  resolved: { ar: "تم الحل", en: "Resolved", tone: "success" },
  closed: { ar: "مغلقة", en: "Closed", tone: "neutral" },
};

const timelineTypeIcon: Record<string, typeof History> = {
  matter_created: CheckCircle2,
  workflow_step: CheckCircle2,
  document_uploaded: FileText,
  message_sent: MessageSquare,
  inquiry_submitted: MessageSquare,
  appointment_booked: Clock,
  appointment_completed: CheckCircle2,
  lawyer_assigned: Gavel,
  analysis_ready: Sparkles,
  audit: History,
};

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

interface PageProps {
  params: Promise<{ id: string }>;
}

/**
 * Matter detail page — unified legal matter workspace (Phase 4).
 *
 * Tabbed sections per spec §10:
 *   - Overview: matter info, facts, assigned lawyer, next action
 *   - Analysis: AI legal analysis with transparency notice
 *   - Documents: uploaded documents with download links
 *   - Questions: legal questions linked to this matter
 *   - Timeline: chronological event feed
 *
 * Bilingual (Arabic + English) via NEXT_LOCALE cookie.
 * IDOR protection: isClient || isAssignedLawyer || isAdmin — else 404.
 */
export default async function MatterDetailPage({ params }: PageProps) {
  const { id } = await params;
  const session = await requireSession();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const BackIcon = isAr ? ArrowRight : ArrowLeft;

  const matter = await prisma.legalMatter.findUnique({
    where: { id },
    include: {
      documents: true,
      practiceArea: true,
      jurisdiction: true,
      service: {
        select: {
          id: true, slug: true, nameAr: true, nameEn: true,
          priceAed: true, deliveryMode: true, category: true,
        },
      },
      client: { select: { id: true, name: true, phone: true } },
      lawyer: {
        include: {
          user: { select: { name: true } },
          lawyerReputation: { select: { score: true } },
        },
      },
      conversations: { orderBy: { lastMessageAt: "desc" }, take: 1 },
      question: {
        select: {
          id: true, slug: true, title: true,
          status: true, visibility: true, createdAt: true,
        },
      },
      workflow: {
        include: {
          currentStep: { select: { id: true, nameAr: true, nameEn: true, status: true } },
          steps: {
            orderBy: { sortOrder: "asc" },
            include: {
              tasks: { orderBy: { createdAt: "asc" } },
              procedureStep: {
                select: {
                  id: true, requiresDocumentUpload: true, requiresSignature: true,
                  requiresNotary: true, estimatedHours: true,
                  descriptionAr: true, descriptionEn: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!matter) notFound();

  const isClient = matter.clientId === session.id;
  const isAssignedLawyer = session.lawyerId && matter.lawyerId === session.lawyerId;
  const isAdmin = session.role === "ADMIN";
  if (!isClient && !isAssignedLawyer && !isAdmin) notFound();

  const completedSteps = matter.workflow?.steps.filter((s) => s.status === "completed").length ?? 0;
  const totalSteps = matter.workflow?.steps.length ?? 0;
  const progressPercent = totalSteps > 0 ? Math.round((completedSteps / totalSteps) * 100) : 0;

  const status = statusLabels[matter.status] ?? { ar: matter.status, en: matter.status, tone: "neutral" as const };
  const nextAction = getNextAction(matter.status);
  const timeline = await getMatterTimeline(matter.id);
  const hasAnalysis = !!matter.aiAnalysis || !!matter.analysisId;
  const hasQuestions = !!matter.question;

  // Find the conversation for this matter (for "Message attorney" link)
  const conversation = matter.conversations[0];

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mx-auto max-w-4xl">
        <Link href="/matters" className="mb-4 inline-flex items-center gap-1 text-sm text-ink-600 hover:text-ink-900">
          <BackIcon className="h-4 w-4" />
          {t("العودة إلى القضايا", "Back to Matters")}
        </Link>

        {/* Hero */}
        <Card className="mb-4">
          <CardBody>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Badge tone={status.tone}>{isAr ? status.ar : status.en}</Badge>
              {matter.urgency === "high" && (
                <Badge tone="danger" icon={<AlertCircle className="h-3 w-3" />}>
                  {t("عاجل", "Urgent")}
                </Badge>
              )}
              {matter.practiceArea && <Badge tone="neutral">{isAr ? matter.practiceArea.nameAr : matter.practiceArea.nameEn}</Badge>}
              {matter.city && <Badge tone="neutral">{matter.city}</Badge>}
              {matter.service && (
                <Badge tone="success">{isAr ? matter.service.nameAr : matter.service.nameEn}</Badge>
              )}
            </div>
            <h1 className="text-2xl font-bold text-ink-900">{matter.title}</h1>
            <p className="mt-2 text-xs text-ink-500">
              {t("تم الإنشاء", "Created")} {formatRelativeTime(matter.createdAt)}
              {isClient && (
                <span> · {t("العميل", "Client")}: {matter.client.name}</span>
              )}
            </p>
            {matter.deadline && (
              <Alert variant="warning" className="mt-3">
                {t("الموعد النهائي", "Deadline")}: {formatDate(matter.deadline)}
              </Alert>
            )}
          </CardBody>
        </Card>

        {/* Next action — prominent per spec §18 */}
        {nextAction && (
          <Card className="mb-4 border-brand-200 bg-brand-50/40">
            <CardBody className="flex items-center justify-between gap-3 py-4">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-lg bg-brand-100 text-brand-700">
                  <ArrowLeft className="h-5 w-5 rotate-180" />
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">
                    {t("الخطوة التالية", "Next step")}
                  </p>
                  <p className="text-sm font-bold text-ink-900">
                    {isAr ? nextAction.titleAr : nextAction.titleEn}
                  </p>
                  <p className="text-xs text-ink-600">
                    {isAr ? nextAction.descriptionAr : nextAction.descriptionEn}
                  </p>
                </div>
              </div>
              <Link href={nextAction.href}>
                <Button size="sm" icon={<BackIcon className="h-3.5 w-3.5 rotate-180" />}>
                  {t("ابدأ", "Go")}
                </Button>
              </Link>
            </CardBody>
          </Card>
        )}

        {/* Workflow progress (if exists) */}
        {matter.workflow && (
          <Card className="mb-4 border-r-4 border-r-brand-500">
            <CardHeader
              title={t("مراحل الإجراء", "Procedure Steps")}
              description={`${completedSteps} / ${totalSteps} ${t("مكتملة", "completed")} (${progressPercent}%)`}
              icon={<Loader2 className="h-4 w-4 text-brand-600" />}
            />
            <CardBody>
              <div className="mb-4 h-2 w-full overflow-hidden rounded-full bg-ink-100">
                <div className="h-full bg-brand-500 transition-all" style={{ width: `${progressPercent}%` }} />
              </div>
              <MatterWorkflowClient
                matterId={matter.id}
                workflow={JSON.parse(JSON.stringify(matter.workflow))}
                canEdit={isClient || isAssignedLawyer || isAdmin}
              />
            </CardBody>
          </Card>
        )}

        {/* Tabbed sections */}
        <MatterTabs
          isAr={isAr}
          hasAnalysis={hasAnalysis}
          hasQuestions={hasQuestions}
        >
          {/* ─── Overview ─── */}
          {{
            overview: (
              <div className="grid gap-4 md:grid-cols-3">
                <Card className="md:col-span-2">
                  <CardHeader title={t("الوقائع", "Facts")} />
                  <CardBody>
                    <p className="whitespace-pre-wrap text-sm text-ink-700">
                      {matter.facts || t("لا توجد وقائع مسجلة.", "No facts recorded.")}
                    </p>
                  </CardBody>
                </Card>
                <Card>
                  <CardHeader title={t("المحامي المسند", "Assigned Attorney")} icon={<Gavel className="h-4 w-4" />} />
                  <CardBody>
                    {matter.lawyer ? (
                      <div>
                        <Link href={`/lawyers/${matter.lawyer.id}`} className="font-semibold text-ink-900 hover:text-brand-700">
                          {matter.lawyer.user.name}
                        </Link>
                        <p className="mt-1 text-xs text-ink-500">
                          {matter.lawyer.cities.join("، ")} · {t("تقييم", "Rating")} {matter.lawyer.rating}
                        </p>
                        {conversation && (
                          <Link href={`/app/messages/${conversation.id}`} className="mt-2 inline-block">
                            <Button size="sm" icon={<MessageSquare className="h-3 w-3" />}>
                              {t("راسل المحامي", "Message attorney")}
                            </Button>
                          </Link>
                        )}
                      </div>
                    ) : (
                      <p className="text-sm text-ink-500">
                        {t("لم يُسند محامٍ بعد.", "No attorney assigned yet.")}
                      </p>
                    )}
                  </CardBody>
                </Card>
              </div>
            ),
            analysis: (
              <Card className="border-r-4 border-r-brand-500">
                <CardHeader title={t("التحليل القانوني الذكي", "AI Legal Analysis")} icon={<Sparkles className="h-4 w-4 text-brand-600" />} />
                <CardBody>
                  {matter.aiAnalysis ? (
                    <>
                      <div className="whitespace-pre-wrap text-sm text-ink-800">{matter.aiAnalysis}</div>
                      <Alert variant="warning" className="mt-3" icon={<ShieldAlert className="h-4 w-4" />}>
                        {t(
                          "هذا التحليل لأغراض إعلامية فقط ولا يُشكل استشارة قانونية.",
                          "This analysis is for informational purposes only and does not constitute legal advice.",
                        )}
                      </Alert>
                    </>
                  ) : matter.analysisId ? (
                    <div>
                      <p className="text-sm text-ink-600">
                        {t("التحليل قيد المراجعة.", "Analysis is under review.")}
                      </p>
                      <Link href={`/analyses/${matter.analysisId}`} className="mt-2 inline-block">
                        <Button size="sm" variant="outline">
                          {t("عرض التحليل", "View analysis")}
                        </Button>
                      </Link>
                    </div>
                  ) : (
                    <p className="text-sm text-ink-500">
                      {t("لا يوجد تحليل قانوني بعد.", "No legal analysis yet.")}
                    </p>
                  )}
                </CardBody>
              </Card>
            ),
            documents: (
              <Card>
                <CardHeader title={t("المستندات", "Documents")} icon={<FileText className="h-4 w-4" />} />
                <CardBody>
                  {matter.documents.length === 0 ? (
                    <p className="text-sm text-ink-500">
                      {t("لا توجد مستندات مرفوعة.", "No documents uploaded.")}
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {matter.documents.map((d) => (
                        <li key={d.id} className="flex items-center justify-between rounded-lg bg-ink-50 p-2">
                          <div>
                            <div className="text-sm font-medium text-ink-900">{d.fileName}</div>
                            <div className="text-xs text-ink-500">{formatDate(d.createdAt)}</div>
                          </div>
                          <a href={`/api/matters/${matter.id}/documents/${d.id}/download`} target="_blank" rel="noopener noreferrer">
                            <Button size="sm" variant="outline">
                              {t("عرض", "View")}
                            </Button>
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardBody>
              </Card>
            ),
            questions: (
              <Card>
                <CardHeader title={t("الأسئلة القانونية", "Legal Questions")} icon={<MessageSquare className="h-4 w-4" />} />
                <CardBody>
                  {!matter.question ? (
                    <p className="text-sm text-ink-500">
                      {t("لا توجد أسئلة مرتبطة بهذه القضية.", "No questions linked to this matter.")}
                    </p>
                  ) : (
                    <Link
                      href={`/questions/${matter.question.slug}`}
                      className="flex items-center justify-between rounded-lg bg-ink-50 p-3 hover:bg-ink-100"
                    >
                      <div>
                        <div className="text-sm font-medium text-ink-900">
                          {matter.question.title}
                        </div>
                        <div className="text-xs text-ink-500">
                          {formatRelativeTime(matter.question.createdAt)} · {matter.question.status}
                        </div>
                      </div>
                      <BackIcon className="h-4 w-4 text-ink-400" />
                    </Link>
                  )}
                </CardBody>
              </Card>
            ),
            timeline: (
              <Card>
                <CardHeader title={t("السجل الزمني", "Timeline")} icon={<History className="h-4 w-4" />} />
                <CardBody>
                  {timeline.length === 0 ? (
                    <p className="text-sm text-ink-500">
                      {t("لا توجد أحداث بعد.", "No events yet.")}
                    </p>
                  ) : (
                    <ol className="relative space-y-4 border-s-2 border-ink-100 ps-4">
                      {timeline.map((event) => {
                        const Icon = timelineTypeIcon[event.type] ?? History;
                        return (
                          <li key={event.id} className="relative">
                            <span className="absolute -start-[1.32rem] grid h-6 w-6 place-items-center rounded-full bg-white ring-2 ring-ink-200">
                              <Icon className="h-3 w-3 text-ink-500" />
                            </span>
                            <div className="ms-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-semibold text-ink-900">
                                  {isAr ? event.titleAr : event.titleEn}
                                </span>
                                <span className="text-xs text-ink-400">
                                  {formatRelativeTime(event.timestamp)}
                                </span>
                              </div>
                              {(isAr ? event.descriptionAr : event.descriptionEn) && (
                                <p className="mt-0.5 text-xs text-ink-600">
                                  {isAr ? event.descriptionAr : event.descriptionEn}
                                </p>
                              )}
                              {event.actorName && (
                                <p className="mt-0.5 text-xs text-ink-400">
                                  {t("بواسطة", "by")} {event.actorName}
                                </p>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </CardBody>
              </Card>
            ),
          }}
        </MatterTabs>
      </div>
    </div>
  );
}
