import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { requirePermission, getUserPermissions } from "@/lib/session-server";
import { getDispatch, listEvents, isMissingTableError } from "@/lib/legal-agreements/service";
import { MigrationNeededCard } from "@/components/admin/contracts/migration-needed";
import { DISPATCH_STATUS_LABELS, EVENT_LABELS } from "@/lib/legal-agreements/status";
import { formatDubaiAr } from "@/lib/legal-agreements/dates";
import { ContractDocument } from "@/components/legal-agreements/contract-document";
import { DispatchActions } from "@/components/admin/contracts/dispatch-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Download, FileEdit, ArrowRight, ShieldCheck } from "lucide-react";
import type { AgreementFieldValues, AgreementSection } from "@/lib/legal-agreements/types";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

function MetaRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-ink-50 py-2 last:border-0">
      <span className="text-sm text-ink-500">{label}</span>
      <span className="text-sm font-medium text-ink-900">{children}</span>
    </div>
  );
}

export default async function ContractDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { session } = await requirePermission("contracts:read");
  const { permissions } = await getUserPermissions(session.id);
  const canManage = permissions.has("contracts:manage");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const { id } = await params;
  let dispatch: Awaited<ReturnType<typeof getDispatch>>;
  let events: Awaited<ReturnType<typeof listEvents>>;
  try {
    dispatch = await getDispatch(id);
    if (!dispatch) notFound();
    events = await listEvents(id);
  } catch (e) {
    if (isMissingTableError(e)) return <MigrationNeededCard />;
    throw e;
  }

  const label = DISPATCH_STATUS_LABELS[dispatch.status];
  const fields = dispatch.fields as unknown as AgreementFieldValues;
  const body = dispatch.body as unknown as AgreementSection[];

  return (
    <div className="container-page space-y-6 py-8" dir={isAr ? "rtl" : "ltr"}>
      <div>
        <Link href="/admin/contracts" className="inline-flex items-center gap-1 text-sm text-brand-700 hover:underline">
          <ArrowRight className="h-4 w-4" /> {t("سجل العقود والاتفاقيات", "Contracts ledger")}
        </Link>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-extrabold text-ink-900 sm:text-2xl">{dispatch.titleAr}</h1>
          <Badge className={label.badgeClass}>{isAr ? label.ar : label.en}</Badge>
          {dispatch.kind === "ANNEX" && (
            <Badge className="bg-violet-100 text-violet-700">{t("ملحق تعديلي", "Amendment annex")}</Badge>
          )}
        </div>
        <p dir="ltr" className="mt-1 text-left text-sm font-semibold tracking-wide text-brand-700">
          {dispatch.refNo}
        </p>
        {dispatch.parent && (
          <p className="mt-1 text-sm text-ink-500">
            {t("ملحق على:", "Annex to:")}{" "}
            <Link href={`/admin/contracts/${dispatch.parent.id}`} className="text-brand-700 hover:underline" dir="ltr">
              {dispatch.parent.refNo}
            </Link>{" "}
            — {dispatch.parent.titleAr}
          </p>
        )}
      </div>

      {canManage && <DispatchActions dispatchId={dispatch.id} status={dispatch.status} />}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardBody>
            <h2 className="mb-2 font-bold text-ink-900">{t("بيانات الاتفاقية", "Agreement record")}</h2>
            <MetaRow label={t("القالب", "Template")}>
              <span dir="ltr">{dispatch.templateSlug}</span> (v{dispatch.templateVersion})
            </MetaRow>
            <MetaRow label={t("أُنشئت", "Created")}>{formatDubaiAr(dispatch.createdAt)}</MetaRow>
            <MetaRow label={t("أُرسلت", "Sent")}>
              {dispatch.sentAt ? formatDubaiAr(dispatch.sentAt) : "—"}
            </MetaRow>
            <MetaRow label={t("شُوهِدت أول مرة", "First viewed")}>
              {dispatch.viewedAt ? formatDubaiAr(dispatch.viewedAt) : "—"}
            </MetaRow>
            <MetaRow label={t("اكتمل التوقيع", "Completed")}>
              {dispatch.completedAt ? formatDubaiAr(dispatch.completedAt) : "—"}
            </MetaRow>
            <MetaRow label={t("انتهاء روابط التوقيع", "Signing links expire")}>
              {dispatch.expiresAt ? formatDubaiAr(dispatch.expiresAt) : "—"}
            </MetaRow>
            {dispatch.contentHash && (
              <MetaRow label={t("بصمة المحتوى SHA-256", "Content fingerprint")}>
                <span dir="ltr" title={dispatch.contentHash} className="font-mono text-xs">
                  {dispatch.contentHash.slice(0, 16)}…{dispatch.contentHash.slice(-8)}
                </span>
              </MetaRow>
            )}
            {dispatch.signedPdfHash && (
              <MetaRow label={t("بصمة النسخة الموقعة SHA-256", "Signed PDF fingerprint")}>
                <span dir="ltr" title={dispatch.signedPdfHash} className="font-mono text-xs">
                  {dispatch.signedPdfHash.slice(0, 16)}…{dispatch.signedPdfHash.slice(-8)}
                </span>
              </MetaRow>
            )}

            <div className="mt-4 flex flex-wrap gap-2">
              {dispatch.unsignedPdfPath && (
                <Button variant="outline" size="sm" asChild>
                  <a href={`/api/admin/contracts/${dispatch.id}/pdf?kind=unsigned`} target="_blank" rel="noreferrer">
                    <Download className="me-1.5 h-4 w-4" /> {t("نسخة PDF غير الموقعة", "Unsigned PDF")}
                  </a>
                </Button>
              )}
              {dispatch.signedPdfPath && (
                <Button size="sm" asChild>
                  <a href={`/api/admin/contracts/${dispatch.id}/pdf?kind=signed`} target="_blank" rel="noreferrer">
                    <Download className="me-1.5 h-4 w-4" /> {t("النسخة الموقعة المختومة", "Sealed signed PDF")}
                  </a>
                </Button>
              )}
              {canManage && dispatch.status === "DRAFT" && (
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/admin/contracts/${dispatch.id}/edit`}>
                    <FileEdit className="me-1.5 h-4 w-4" /> {t("تحرير المسودة", "Edit draft")}
                  </Link>
                </Button>
              )}
            </div>
            {dispatch.status === "SIGNED" && (
              <p className="mt-3 flex items-start gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs leading-6 text-emerald-800">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                {t(
                  "هذه الاتفاقية موقّعة ومختومة ولا يمكن تعديلها بأي وسيلة. أي تعديل لاحق يتم عبر ملحق تعديلي جديد يوقّعه الطرفان.",
                  "This agreement is signed and sealed and cannot be amended by any means. Any later change requires a new signed annex.",
                )}
              </p>
            )}
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardBody>
            <h2 className="mb-3 font-bold text-ink-900">{t("الموقّعون", "Signers")}</h2>
            <div className="space-y-3">
              {dispatch.signers.map((s) => (
                <div key={s.id} className="rounded-xl border border-ink-100 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-ink-900">
                      {s.labelAr} — {s.signerName}
                    </p>
                    <Badge
                      tone={s.status === "SIGNED" ? "success" : s.status === "DECLINED" ? "danger" : "warning"}
                    >
                      {s.status === "SIGNED"
                        ? t("موقّع", "Signed")
                        : s.status === "DECLINED"
                          ? t("رفض التوقيع", "Declined")
                          : t("بانتظار التوقيع", "Awaiting signature")}
                    </Badge>
                  </div>
                  <p dir="ltr" className="mt-0.5 text-left text-xs text-ink-400">{s.signerEmail}</p>
                  <div className="mt-2 grid gap-1 text-xs text-ink-500 sm:grid-cols-3">
                    <span>
                      {t("شاهد:", "Viewed:")}{" "}
                      {s.viewedAt ? formatDubaiAr(s.viewedAt) : "—"}
                    </span>
                    <span>
                      {t("وقّع:", "Signed:")}{" "}
                      {s.signedAt ? formatDubaiAr(s.signedAt) : "—"}
                    </span>
                    <span dir="ltr" className="text-left sm:text-right">
                      IP: {s.signedIp ?? "—"}
                    </span>
                  </div>
                  {s.signatureHash && (
                    <p dir="ltr" title={s.signatureHash} className="mt-1 text-left font-mono text-[11px] text-ink-400">
                      sig {s.signatureHash.slice(0, 16)}…{s.signatureHash.slice(-8)}
                    </p>
                  )}
                  {s.declineReason && (
                    <p className="mt-1 text-xs text-red-600">{t("سبب الرفض:", "Decline reason:")} {s.declineReason}</p>
                  )}
                </div>
              ))}
            </div>

            {dispatch.annexes.length > 0 && (
              <div className="mt-4">
                <h3 className="mb-2 text-sm font-bold text-ink-900">{t("ملاحق تعديلية مرتبطة", "Linked annexes")}</h3>
                <ul className="space-y-1 text-sm">
                  {dispatch.annexes.map((a) => (
                    <li key={a.id}>
                      <Link href={`/admin/contracts/${a.id}`} className="text-brand-700 hover:underline" dir="ltr">
                        {a.refNo}
                      </Link>{" "}
                      — {a.titleAr} ({(DISPATCH_STATUS_LABELS[a.status] ?? { ar: a.status }).ar})
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardBody>
          <h2 className="mb-4 font-bold text-ink-900">{t("محضر الأحداث المختوم بالتاريخ والوقت", "Timestamped event log")}</h2>
          <ol className="relative space-y-4 border-s-2 border-ink-100 ps-5">
            {events.map((ev) => {
              const lbl = EVENT_LABELS[ev.type] ?? { ar: ev.type, en: ev.type };
              return (
                <li key={ev.id} className="relative">
                  <span className="absolute -start-[27px] top-1.5 h-3 w-3 rounded-full border-2 border-white bg-brand-600 shadow" />
                  <p className="font-semibold text-ink-900">{isAr ? lbl.ar : lbl.en}</p>
                  <p className="text-sm text-ink-500">
                    {formatDubaiAr(ev.createdAt)} {t("(بتوقيت دبي)", "(Dubai time)")}
                    {ev.actorType !== "SYSTEM" && (
                      <span className="text-ink-400"> • {ev.actorType === "ADMIN" ? t("المدير العام", "Super Admin") : t("الموقّع", "Signer")}</span>
                    )}
                    {ev.ipAddress && <span dir="ltr" className="text-ink-400"> • IP {ev.ipAddress}</span>}
                  </p>
                </li>
              );
            })}
            {events.length === 0 && <li className="text-sm text-ink-400">—</li>}
          </ol>
        </CardBody>
      </Card>

      <details className="group">
        <summary className="cursor-pointer rounded-xl border border-ink-200 bg-white px-4 py-3 text-sm font-bold text-ink-900">
          {t("معاينة نص الاتفاقية كما أُرسل", "Preview the sent contract text")}
        </summary>
        <div className="mt-4">
          <ContractDocument
            titleAr={dispatch.titleAr}
            refNo={dispatch.refNo}
            fields={fields}
            sections={body}
            signers={dispatch.signers.map((s) => ({
              partyLabelAr: s.labelAr,
              signerName: s.signerName,
              signerEmail: s.signerEmail,
              status: s.status,
              signedAt: s.signedAt,
            }))}
          />
        </div>
      </details>
    </div>
  );
}
