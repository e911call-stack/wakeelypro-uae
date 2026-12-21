import Link from "next/link";
import { cookies } from "next/headers";
import { requirePermission, getUserPermissions } from "@/lib/session-server";
import { prisma } from "@/lib/db";
import { listDispatches, isMissingTableError } from "@/lib/legal-agreements/service";
import { MigrationNeededCard } from "@/components/admin/contracts/migration-needed";
import { DISPATCH_STATUS_LABELS } from "@/lib/legal-agreements/status";
import { formatDubaiShort } from "@/lib/legal-agreements/dates";
import { AdminFilterBar, FilterSelect, SearchInput } from "@/components/admin/filter-bar";
import { AdminPagination } from "@/components/admin/pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { FileSignature, Plus, LayoutTemplate } from "lucide-react";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;
const STATUSES = ["ALL", "DRAFT", "SENT", "VIEWED", "PARTIALLY_SIGNED", "SIGNED", "EXPIRED", "REVOKED", "DECLINED"];

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

export default async function AdminContractsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { session } = await requirePermission("contracts:read");
  const { permissions } = await getUserPermissions(session.id);
  const canManage = permissions.has("contracts:manage");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const sp = await searchParams;
  const page = Math.max(parseInt((sp.page as string) ?? "1", 10) || 1, 1);
  const search = (sp.search as string) ?? "";
  const status = (sp.status as string) ?? "ALL";

  let result: Awaited<ReturnType<typeof listDispatches>>;
  let counts: { status: import("@prisma/client").LegalAgreementStatus; _count: { _all: number } }[];
  try {
    [result, counts] = await Promise.all([
      listDispatches({ search: search || undefined, status, page, pageSize: PAGE_SIZE }),
      prisma.legalAgreementDispatch.groupBy({ by: ["status"], _count: { _all: true } }),
    ]);
  } catch (e) {
    if (isMissingTableError(e)) return <MigrationNeededCard />;
    throw e;
  }
  const countOf = (s: string) => counts.find((c) => c.status === s)?._count._all ?? 0;
  const totalAll = counts.reduce((acc, c) => acc + c._count._all, 0);

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700">
          <FileSignature className="h-6 w-6" />
        </div>
        <div className="flex-1">
          <h1 className="text-2xl font-extrabold text-ink-900">{t("العقود والاتفاقيات", "Contracts & Agreements")}</h1>
          <p className="text-sm text-ink-500">
            {t(
              "سجل الاتفاقيات المُنتَجة والمُرسَلة والموقّعة — مختومة بالتاريخ والوقت وبصمة SHA-256",
              "Ledger of produced, sent and signed agreements — stamped with date/time and SHA-256 fingerprints",
            )}
          </p>
        </div>
        {canManage && (
          <div className="flex gap-2">
            <Button variant="outline" asChild>
              <Link href="/admin/contracts/templates">
                <LayoutTemplate className="me-1.5 h-4 w-4" /> {t("قوالب الاتفاقيات", "Templates")}
              </Link>
            </Button>
            <Button asChild>
              <Link href="/admin/contracts/new">
                <Plus className="me-1.5 h-4 w-4" /> {t("اتفاقية جديدة", "New agreement")}
              </Link>
            </Button>
          </div>
        )}
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: t("الكل", "All"), value: totalAll },
          { label: t("بانتظار التوقيع", "Awaiting signature"), value: countOf("SENT") + countOf("VIEWED") + countOf("PARTIALLY_SIGNED") },
          { label: t("موقّعة ومختومة", "Signed & sealed"), value: countOf("SIGNED") },
          { label: t("مسودات", "Drafts"), value: countOf("DRAFT") },
        ].map((stat) => (
          <Card key={stat.label}>
            <CardBody>
              <p className="text-2xl font-extrabold text-ink-900">{stat.value}</p>
              <p className="text-sm text-ink-500">{stat.label}</p>
            </CardBody>
          </Card>
        ))}
      </div>

      <AdminFilterBar>
        <SearchInput param="search" placeholder={t("بحث برقم المرجع أو اسم الموقّع أو البريد…", "Search by ref, signer name or email…")} className="flex-1 min-w-[240px]" />
        <FilterSelect
          param="status"
          label={t("الحالة", "Status")}
          options={STATUSES.map((s) => ({
            label: s === "ALL" ? t("الكل", "All") : isAr ? DISPATCH_STATUS_LABELS[s].ar : DISPATCH_STATUS_LABELS[s].en,
            value: s,
          }))}
        />
      </AdminFilterBar>

      <Card>
        <CardBody className="overflow-x-auto p-0">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="border-b border-ink-100 text-start text-ink-500">
                <th className="px-4 py-3 text-start font-semibold">{t("المرجع", "Reference")}</th>
                <th className="px-4 py-3 text-start font-semibold">{t("الاتفاقية / الطرف الأول", "Agreement / First party")}</th>
                <th className="px-4 py-3 text-start font-semibold">{t("الموقّعون", "Signers")}</th>
                <th className="px-4 py-3 text-start font-semibold">{t("الحالة", "Status")}</th>
                <th className="px-4 py-3 text-start font-semibold">{t("أُرسلت (دبي)", "Sent (Dubai)")}</th>
                <th className="px-4 py-3 text-start font-semibold">{t("اكتملت", "Completed")}</th>
              </tr>
            </thead>
            <tbody>
              {result.rows.map((row) => {
                const label = DISPATCH_STATUS_LABELS[row.status];
                const fields = row.fields as unknown as Record<string, string>;
                return (
                  <tr key={row.id} className="border-b border-ink-50 hover:bg-ink-50/60">
                    <td className="px-4 py-3">
                      <Link href={`/admin/contracts/${row.id}`} className="font-semibold text-brand-700 hover:underline" dir="ltr">
                        {row.refNo}
                      </Link>
                      {row.kind === "ANNEX" && (
                        <Badge className="ms-2 bg-violet-100 text-violet-700">{t("ملحق", "Annex")}</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink-900">{row.titleAr}</p>
                      <p className="text-xs text-ink-500">{fields["partyA.companyName"] ?? fields["partyB.name"] ?? ""}</p>
                    </td>
                    <td className="px-4 py-3">
                      {row.signers.map((s) => (
                        <p key={s.id} className="text-xs text-ink-600">
                          <span className={s.status === "SIGNED" ? "text-emerald-600" : s.status === "DECLINED" ? "text-red-500" : "text-amber-500"}>●</span>{" "}
                          {s.signerName} <span dir="ltr" className="text-ink-400">({s.signerEmail})</span>
                        </p>
                      ))}
                    </td>
                    <td className="px-4 py-3">
                      <Badge className={label.badgeClass}>{isAr ? label.ar : label.en}</Badge>
                    </td>
                    <td className="px-4 py-3 text-ink-600">
                      {row.sentAt ? (
                        <>
                          <p>{formatDubaiShort(row.sentAt)}</p>
                          <p className="text-xs text-ink-400">{t("بتوقيت دبي", "Dubai time")}</p>
                        </>
                      ) : (
                        <span className="text-ink-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-ink-600">
                      {row.completedAt ? formatDubaiShort(row.completedAt) : <span className="text-ink-400">—</span>}
                    </td>
                  </tr>
                );
              })}
              {result.rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-ink-400">
                    {t("لا توجد عقود مطابقة. أنشئ اتفاقية جديدة بموجب قالب معتمد.", "No matching contracts. Create one from an approved template.")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardBody>
      </Card>

      <div className="mt-4">
        <AdminPagination page={page} totalPages={Math.max(1, Math.ceil(result.total / PAGE_SIZE))} />
      </div>

      <p className="mt-4 text-xs leading-6 text-ink-400">
        {t(
          "الأوقات المعروضة بتوقيت دبي (Asia/Dubai) وتشمل اليوم والتاريخ والوقت. الاتفاقيات الموقّعة مختومة ببصمة SHA-256 ولا يمكن تعديلها — التعديلات تتم حصرياً عبر ملاحق تعديلية موقّعة.",
          "Times are shown in Dubai time (Asia/Dubai) with day, date and time. Signed agreements are sealed with a SHA-256 fingerprint and cannot be amended — amendments happen only via signed annexes.",
        )}
      </p>
    </div>
  );
}
