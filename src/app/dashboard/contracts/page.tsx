import Link from "next/link";
import { cookies } from "next/headers";
import { getServerSession } from "@/lib/session-server";
import { prisma } from "@/lib/db";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  FileText,
  Plus,
  ArrowLeft,
  FileCheck2,
  PenLine,
  Inbox,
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

export default async function MyContractsPage() {
  const session = await getServerSession();
  const locale = await getLocale();
  const t = (ar: string, en: string) => locale === "ar" ? ar : en;

  let contracts: Array<{
    id: string;
    contractNumber: string;
    templateNameAr: string;
    templateNameEn: string;
    templateSlug: string;
    status: ContractStatus;
    riskLevel: ContractRisk;
    createdAt: Date;
    updatedAt: Date;
  }> = [];

  if (session) {
    try {
      const rows = await prisma.generatedContract.findMany({
        where: { userId: session.id },
        orderBy: { createdAt: "desc" },
        include: {
          template: { select: { nameAr: true, nameEn: true, slug: true } },
        },
      });
      contracts = rows.map((r) => ({
        id: r.id,
        contractNumber: r.contractNumber,
        templateNameAr: r.template.nameAr,
        templateNameEn: r.template.nameEn,
        templateSlug: r.template.slug,
        status: r.status as ContractStatus,
        riskLevel: r.riskLevel as ContractRisk,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      }));
    } catch {
      // empty list
    }
  }

  const total = contracts.length;
  const drafts = contracts.filter((c) => c.status === "draft").length;
  const signed = contracts.filter((c) => c.status === "signed").length;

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

  const formatDate = (d: Date) =>
    d.toLocaleDateString(locale === "ar" ? "ar-AE" : "en-US", {
      dateStyle: "medium",
    });

  return (
    <div className="container-page py-10">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-ink-900 sm:text-3xl">
            {t("عقودي", "My Contracts")}
          </h1>
          <p className="mt-1 text-sm text-ink-600">
            {t(
              "إدارة العقود التي أنشأتها وحفظتها.",
              "Manage contracts you\u2019ve generated and saved.",
            )}
          </p>
        </div>
        <Link href="/contracts">
          <Button icon={<Plus className="h-4 w-4" />} size="default">
            {t("إنشاء عقد جديد", "Create New Contract")}
          </Button>
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          icon={<FileText className="h-5 w-5" />}
          label={t("إجمالي العقود", "Total contracts")}
          value={total}
          tone="info"
        />
        <StatCard
          icon={<PenLine className="h-5 w-5" />}
          label={t("مسودات", "Drafts")}
          value={drafts}
          tone="neutral"
        />
        <StatCard
          icon={<FileCheck2 className="h-5 w-5" />}
          label={t("موقّعة", "Signed")}
          value={signed}
          tone="success"
        />
      </div>

      {contracts.length === 0 ? (
        <Card className="mt-8">
          <CardBody>
            <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
              <div className="grid h-14 w-14 place-items-center rounded-2xl bg-ink-100 text-ink-500">
                <Inbox className="h-8 w-8" />
              </div>
              <p className="text-sm text-ink-600">
                {t("لا توجد عقود محفوظة بعد.", "No saved contracts yet.")}
              </p>
              <Link href="/contracts">
                <Button size="sm" icon={<Plus className="h-4 w-4" />}>
                  {t("إنشاء عقدك الأول", "Create your first contract")}
                </Button>
              </Link>
            </div>
          </CardBody>
        </Card>
      ) : (
        <Card className="mt-8">
          <CardHeader
            icon={<FileText className="h-5 w-5" />}
            title={t("العقود المحفوظة", "Saved contracts")}
            description={t(`${total} عقد`, `${total} contract${total !== 1 ? "s" : ""}`)}
          />
          <CardBody className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("رقم العقد", "Contract #")}</TableHead>
                    <TableHead>{t("نوع العقد", "Template")}</TableHead>
                    <TableHead>{t("الحالة", "Status")}</TableHead>
                    <TableHead>{t("المخاطر", "Risk")}</TableHead>
                    <TableHead>{t("التاريخ", "Date")}</TableHead>
                    <TableHead>{t("الإجراءات", "Actions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {contracts.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-mono text-xs">
                        {c.contractNumber}
                      </TableCell>
                      <TableCell className="text-sm font-medium text-ink-900">
                        {locale === "ar" ? c.templateNameAr : c.templateNameEn}
                      </TableCell>
                      <TableCell>
                        <Badge tone={statusTone[c.status]}>
                          {locale === "ar" ? statusLabel[c.status].ar : statusLabel[c.status].en}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge tone={riskTone[c.riskLevel]}>
                          {locale === "ar" ? riskLabel[c.riskLevel].ar : riskLabel[c.riskLevel].en}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-ink-500">
                        {formatDate(c.createdAt)}
                      </TableCell>
                      <TableCell>
                        <Link
                          href={`/dashboard/contracts/${c.id}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
                        >
                          {t("عرض", "View")}
                          <ArrowLeft className="h-3 w-3 flip-rtl" />
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardBody>
        </Card>
      )}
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
  value: number;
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
