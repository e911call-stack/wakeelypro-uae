import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/session-server";
import { getAnalyses, getDocuments, getLeadsForUser } from "@/lib/data";
import { mockAnalyses, mockDocuments, mockLeads } from "@/lib/mock-data";
import { AppointmentsListClient } from "@/components/appointments-list-client";
import { getUserAnalyzeEntitlement, PLANS } from "@/lib/plans";
import { prisma } from "@/lib/db";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  FileText,
  FileCheck2,
  Send,
  Activity,
  Plus,
  ArrowLeft,
  TrendingUp,
  Calendar,
  CheckCircle2,
  Upload as UploadIcon,
  PenLine,
} from "lucide-react";

async function getLocale(): Promise<string> {
  try {
    const c = await cookies();
    return c.get("NEXT_LOCALE")?.value ?? "ar";
  } catch {
    return "ar";
  }
}

export default async function DashboardPage() {
  const session = await getServerSession();
  // The middleware already guards /dashboard; this is defence in depth. It
  // replaces a fallback to a fake demo user ("u1") that could show invented
  // documents to anyone who got past the guard.
  if (!session) redirect("/auth/login?redirect=/dashboard");
  const userId = session.id;
  const userName = session.name ?? "زائر";
  const locale = await getLocale();

  // Start empty and fill from the real database. (Previously seeded from mock
  // fixtures, which were only ever visible by accident.)
  let docs: typeof mockDocuments = [];
  let analyses: typeof mockAnalyses = [];
  let leads: typeof mockLeads = [];
  let contractCount = 0;
  let latestContracts: Array<{
    id: string;
    contractNumber: string;
    templateNameAr: string;
    templateNameEn: string;
    status: string;
    riskLevel: string;
    createdAt: Date;
  }> = [];
  const entitlement = session?.id ? await getUserAnalyzeEntitlement(session.id) : null;
  const planCfg = entitlement ? PLANS[entitlement.planId] : null;
  const usageLimit = entitlement?.limit ?? 3;

  if (session) {
    try {
      const [realDocs, realAnalyses, realLeads] = await Promise.all([
        getDocuments(userId),
        getAnalyses(userId),
        getLeadsForUser(userId),
      ]);
      if (realDocs.length > 0) docs = realDocs;
      if (realAnalyses.length > 0) analyses = realAnalyses;
      if (realLeads.length > 0) leads = realLeads;
    } catch {
      // On failure the lists simply stay empty — never fake content.
    }
    try {
      const userContracts = await prisma.generatedContract.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 3,
        include: { template: { select: { nameAr: true, nameEn: true, slug: true } } },
      });
      contractCount = await prisma.generatedContract.count({ where: { userId } });
      latestContracts = userContracts.map((c) => ({
        id: c.id,
        contractNumber: c.contractNumber,
        templateNameAr: c.template.nameAr,
        templateNameEn: c.template.nameEn,
        status: c.status,
        riskLevel: c.riskLevel,
        createdAt: c.createdAt,
      }));
    } catch {
      // contracts section will show empty
    }
  }

  return (
    <DashboardContent
      userName={userName}
      docs={docs}
      analyses={analyses}
      leads={leads}
      contractCount={contractCount}
      latestContracts={latestContracts}
      entitlement={entitlement}
      planCfg={planCfg}
      usageLimit={usageLimit}
      locale={locale}
    />
  );
}

function DashboardContent({
  userName,
  docs,
  analyses,
  leads,
  contractCount,
  latestContracts,
  entitlement,
  planCfg,
  usageLimit,
  locale,
}: {
  userName: string;
  docs: typeof mockDocuments;
  analyses: typeof mockAnalyses;
  leads: typeof mockLeads;
  contractCount: number;
  latestContracts: Array<{
    id: string;
    contractNumber: string;
    templateNameAr: string;
    templateNameEn: string;
    status: string;
    riskLevel: string;
    createdAt: Date;
  }>;
  entitlement: { planId: string; used: number; limit: number | null } | null;
  planCfg: { maxAnalysesPerMonth: number | null } | null;
  usageLimit: number;
  locale: string;
}) {
  const t = (ar: string, en: string) => locale === "ar" ? ar : en;

  return (
    <div className="container-page py-10">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-ink-900 sm:text-3xl">
            {t("مرحباً،", "Welcome,")} {userName.split(" ")[0]}
          </h1>
          <p className="mt-1 text-sm text-ink-600">
            {locale === "ar" ? "إليك آخر نشاطاتك وتحليلاتك على المنصة." : "Here are your latest activities and analyses."}
          </p>
        </div>
        <Link href="/intake">
          <Button icon={<Plus className="h-4 w-4" />} size="default">
            {t("تحليل وثيقة جديدة", "Analyze new document")}
          </Button>
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={<FileText className="h-5 w-5" />} label={t("وثائقي", "My docs")} value={docs.length} tone="info" />
        <StatCard icon={<FileCheck2 className="h-5 w-5" />} label={t("تحليلاتي", "My analyses")} value={analyses.length} tone="success" />
        <StatCard icon={<PenLine className="h-5 w-5" />} label={t("عقودي", "My contracts")} value={contractCount} tone="info" />
        <StatCard icon={<Send className="h-5 w-5" />} label={t("طلباتي للمحامين", "My requests")} value={leads.length} tone="warning" />
        <StatCard
          icon={<Activity className="h-5 w-5" />}
          label={entitlement ? t(`خطة ${entitlement.planId === "free" ? "مجانية" : "مدفوعة"}`, `${entitlement.planId === "free" ? "Free" : "Paid"} plan`) : t("استخدام هذا الشهر", "Monthly usage")}
          value={entitlement ? `${entitlement.used} / ${entitlement.limit ?? "∞"}` : `${analyses.length} / ${usageLimit}`}
          tone={entitlement && entitlement.limit !== null && entitlement.used >= entitlement.limit ? "danger" : "neutral"}
        />
      </div>

      <div className="mt-8 space-y-6">
        <Card>
          <CardHeader
            icon={<PenLine className="h-5 w-5" />}
            title={t("آخر العقود", "Latest contracts")}
            action={
              <Link href="/dashboard/contracts" className="text-xs font-semibold text-brand-700 hover:underline">
                {t("عرض الكل", "View all")}
              </Link>
            }
          />
          <CardBody className="space-y-3">
            {latestContracts.length === 0 ? (
              <p className="text-sm text-ink-500">{t("لا توجد عقود محفوظة بعد.", "No saved contracts yet.")}</p>
            ) : (
              latestContracts.map((c) => (
                <Link
                  key={c.id}
                  href={`/dashboard/contracts/${c.id}`}
                  className="flex items-center gap-3 rounded-xl border border-ink-200 p-3 transition-colors hover:border-brand-300 hover:bg-brand-50/30"
                >
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div className="flex-1 overflow-hidden">
                    <div className="flex items-center gap-2">
                      <h4 className="truncate text-sm font-semibold text-ink-900">
                        {locale === "ar" ? c.templateNameAr : c.templateNameEn}
                      </h4>
                      <Badge tone={c.status === "signed" ? "success" : c.status === "under_review" ? "warning" : "neutral"}>
                        {c.status === "draft" ? t("مسودة", "Draft")
                          : c.status === "under_review" ? t("قيد المراجعة", "Under Review")
                          : c.status === "approved" ? t("مُوافق عليه", "Approved")
                          : c.status === "signed" ? t("موقّع", "Signed")
                          : c.status === "expired" ? t("منتهي", "Expired")
                          : t("ملغى", "Voided")}
                      </Badge>
                    </div>
                    <div className="mt-1 flex items-center gap-3 text-xs text-ink-500">
                      <span className="font-mono">{c.contractNumber}</span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {new Date(c.createdAt).toLocaleDateString(locale === "ar" ? "ar-AE" : "en-US", { dateStyle: "medium" })}
                      </span>
                    </div>
                  </div>
                  <ArrowLeft className="h-3.5 w-3.5 text-ink-400 flip-rtl" />
                </Link>
              ))
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            icon={<Calendar className="h-5 w-5" />}
            title={t("مواعيدي", "My appointments")}
            action={
              <Link href="/appointments" className="text-xs font-semibold text-brand-700 hover:underline">
                {t("عرض الكل", "View all")}
              </Link>
            }
          />
          <CardBody>
            <AppointmentsListClient />
          </CardBody>
        </Card>

        <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            icon={<FileCheck2 className="h-5 w-5" />}
            title={t("آخر التحليلات", "Latest analyses")}
            action={
              <Link href="/analyses" className="text-xs font-semibold text-brand-700 hover:underline">
                {t("عرض الكل", "View all")}
              </Link>
            }
          />
          <CardBody className="space-y-3">
            {analyses.length === 0 ? (
              <EmptyState
                icon={<UploadIcon className="h-8 w-8" />}
                title={t("لم ترفع أي وثيقة بعد", "No documents uploaded yet")}
                action={
                  <Link href="/intake">
                    <Button size="sm" icon={<Plus className="h-4 w-4" />}>
                      {t("ارفع وثيقتك الأولى", "Upload your first document")}
                    </Button>
                  </Link>
                }
              />
            ) : (
              analyses.slice(0, 5).map((a) => (
                <Link
                  key={a.id}
                  href={`/analyses/${a.id}`}
                  className="flex items-center gap-3 rounded-xl border border-ink-200 p-3 transition-colors hover:border-brand-300 hover:bg-brand-50/30"
                >
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div className="flex-1 overflow-hidden">
                    <div className="flex items-center gap-2">
                      <h4 className="truncate text-sm font-semibold text-ink-900">{a.documentTitle}</h4>
                      <Badge tone={a.lawyerScore === "HIGH" ? "danger" : a.lawyerScore === "MEDIUM" ? "warning" : "success"}>
                        {t("محامي:", "Lawyer:")} {a.lawyerScore === "HIGH" ? t("عالية", "High") : a.lawyerScore === "MEDIUM" ? t("متوسطة", "Medium") : t("منخفضة", "Low")}
                      </Badge>
                    </div>
                    <div className="mt-1 flex items-center gap-3 text-xs text-ink-500">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {new Date(a.createdAt).toLocaleDateString(locale === "ar" ? "ar-AE" : "en-US", { dateStyle: "medium" })}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                        {t("مكتمل", "Complete")}
                      </span>
                    </div>
                  </div>
                  <ArrowLeft className="h-3.5 w-3.5 text-ink-400 flip-rtl" />
                </Link>
              ))
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader icon={<Send className="h-5 w-5" />} title={t("طلباتي للمحامين", "My lawyer requests")} />
          <CardBody className="space-y-3">
            {leads.length === 0 ? (
              <p className="text-sm text-ink-500">{t("لا توجد طلبات بعد.", "No requests yet.")}</p>
            ) : (
              leads.slice(0, 5).map((l) => (
                <div key={l.id} className="rounded-xl border border-ink-200 p-3">
                  <div className="flex items-center justify-between">
                    <Badge
                      tone={
                        l.status === "ACCEPTED" ? "success"
                        : l.status === "REJECTED" ? "danger"
                        : l.status === "CONVERTED" ? "info"
                        : "warning"
                      }
                    >
                      {l.status === "PENDING" ? t("قيد المراجعة", "Pending")
                        : l.status === "ACCEPTED" ? t("مقبول", "Accepted")
                        : l.status === "REJECTED" ? t("مرفوض", "Rejected")
                        : t("تم التحويل", "Converted")}
                    </Badge>
                    <span className="text-xs text-ink-500">
                      {new Date(l.createdAt).toLocaleDateString(locale === "ar" ? "ar-AE" : "en-US", { dateStyle: "medium" })}
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs text-ink-600">{l.analysisSummary}</p>
                </div>
              ))
            )}
          </CardBody>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader
          icon={<TrendingUp className="h-5 w-5" />}
          title={t("الاستخدام الشهري", "Monthly usage")}
          description={
            entitlement && planCfg?.maxAnalysesPerMonth != null
              ? locale === "ar"
                ? `حدّك: ${entitlement.used}/${planCfg.maxAnalysesPerMonth} تحليل — خطة ${entitlement.planId === "free" ? "مجانية" : "مدفوعة"}`
                : `Limit: ${entitlement.used}/${planCfg.maxAnalysesPerMonth} — ${entitlement.planId === "free" ? "Free" : "Paid"} plan`
              : ""
          }
        />
        <CardBody>
          <div className="grid gap-3 sm:grid-cols-3">
            <UsageItem label={t("تحليلات", "Analyses")} used={entitlement?.used ?? analyses.length} total={usageLimit} />
            <UsageItem label={t("صفحات PDF", "PDF pages")} used={docs.filter((d) => d.fileType === "pdf").length} total={5} />
            <UsageItem label={t("طلبات محامين", "Lawyer requests")} used={leads.length} total={10} />
          </div>
        </CardBody>
      </Card>
    </div>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  tone: "info" | "success" | "warning" | "danger" | "neutral";
}) {
  const tones = {
    info: "bg-brand-50 text-brand-700",
    success: "bg-emerald-50 text-emerald-700",
    warning: "bg-amber-50 text-amber-700",
    danger: "bg-rose-50 text-rose-700",
    neutral: "bg-ink-100 text-ink-700",
  };
  return (
    <Card>
      <CardBody>
        <div className="flex items-center gap-3">
          <div className={`grid h-10 w-10 place-items-center rounded-xl ${tones[tone]}`}>
            {icon}
          </div>
          <div>
            <div className="text-2xl font-extrabold text-ink-900">{value}</div>
            <div className="text-xs text-ink-500">{label}</div>
          </div>
        </div>
      </CardBody>
    </Card>
  );
}

function UsageItem({ label, used, total }: { label: string; used: number; total: number }) {
  const pct = Math.min(100, (used / total) * 100);
  return (
    <div className="rounded-xl border border-ink-200 p-3">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium text-ink-700">{label}</span>
        <span className="font-bold text-ink-900">
          {used} / {total}
        </span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-ink-100">
        <div
          className="h-full rounded-full bg-gradient-to-l from-brand-500 to-accent-500"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function EmptyState({
  icon,
  title,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
      <div className="grid h-14 w-14 place-items-center rounded-2xl bg-ink-100 text-ink-500">
        {icon}
      </div>
      <p className="text-sm text-ink-600">{title}</p>
      {action}
    </div>
  );
}