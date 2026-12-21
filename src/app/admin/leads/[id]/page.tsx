import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/session-server";
import { prisma } from "@/lib/db";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowRight, ArrowLeft, Flag, User, Scale, FileText } from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AdminLeadDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("appointments:read");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const { id } = await params;
  const lead = await prisma.lead.findUnique({
    where: { id },
    include: { user: { select: { name: true, email: true } }, lawyer: { select: { id: true, user: { select: { name: true } } } }, analysis: { select: { id: true, documentTitle: true } } },
  });
  if (!lead) notFound();
  const BackIcon = isAr ? ArrowRight : ArrowLeft;

  return (
    <div className="container-page max-w-3xl py-8" dir={isAr ? "rtl" : "ltr"}>
      <Link href="/admin/leads" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900">
        <BackIcon className="h-3.5 w-3.5" />
        {t("العودة للطلبات", "Back to Leads")}
      </Link>
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><Flag className="h-6 w-6" /></div>
        <div>
          <h1 className="text-xl font-extrabold text-ink-900">{t("طلب", "Lead")}</h1>
          <Badge tone={lead.status === "CONVERTED" ? "success" : lead.status === "ACCEPTED" ? "info" : lead.status === "REJECTED" ? "danger" : "warning"}>{lead.status}</Badge>
        </div>
      </div>
      <Card className="mb-6">
        <CardHeader title={t("الرسالة", "Message")} icon={<FileText className="h-5 w-5" />} />
        <CardBody><p className="whitespace-pre-wrap text-sm leading-7 text-ink-800">{lead.message}</p></CardBody>
      </Card>
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader title={t("العميل", "Client")} icon={<User className="h-5 w-5" />} />
          <CardBody>
            <Link href={`/admin/users/${lead.userId}`} className="font-semibold text-ink-900 hover:text-brand-700">{lead.user.name}</Link>
            {lead.user.email && <div className="text-sm text-ink-500">{lead.user.email}</div>}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("المحامي", "Lawyer")} icon={<Scale className="h-5 w-5" />} />
          <CardBody>
            {lead.lawyer ? (
              <Link href={`/admin/lawyers/${lead.lawyer.id}`} className="font-semibold text-ink-900 hover:text-brand-700">{lead.lawyer.user.name}</Link>
            ) : <span className="text-ink-400">—</span>}
          </CardBody>
        </Card>
      </div>
      {lead.feeOffered && (
        <Card className="mt-4"><CardBody className="flex items-center justify-between py-3"><span className="text-sm text-ink-600">{t("الرسوم المعروضة", "Fee Offered")}</span><span className="text-lg font-bold text-brand-700">{lead.feeOffered} {t("درهم", "AED")}</span></CardBody></Card>
      )}
      {lead.analysis && (
        <Card className="mt-4"><CardBody className="flex items-center justify-between py-3"><span className="text-sm text-ink-600">{t("التحليل المرتبط", "Linked Analysis")}</span><Link href={`/admin/legal-analysis/${lead.analysis.id}`} className="text-sm font-semibold text-brand-700 hover:underline">{lead.analysis.documentTitle}</Link></CardBody></Card>
      )}
      <Card className="mt-4">
        <CardBody>
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <div><span className="text-ink-400">{t("تاريخ الإنشاء", "Created")}</span><div className="font-semibold text-ink-900">{lead.createdAt.toLocaleString(isAr ? "ar-AE" : "en-US")}</div></div>
            {lead.respondedAt && <div><span className="text-ink-400">{t("تاريخ الرد", "Responded")}</span><div className="font-semibold text-ink-900">{lead.respondedAt.toLocaleString(isAr ? "ar-AE" : "en-US")}</div></div>}
            {lead.convertedAt && <div><span className="text-ink-400">{t("تاريخ التحويل", "Converted")}</span><div className="font-semibold text-ink-900">{lead.convertedAt.toLocaleString(isAr ? "ar-AE" : "en-US")}</div></div>}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
