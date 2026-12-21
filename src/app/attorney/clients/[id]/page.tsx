import Link from "next/link";
import {cookies} from "next/headers";
import {notFound} from "next/navigation";
import { requireVerifiedLawyerPage } from "@/lib/session-server";
import {getAttorneyClientById} from "@/lib/attorney/queries";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {ArrowRight, ArrowLeft, Users, Calendar, MessageSquare, CreditCard, Inbox, Briefcase} from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AttorneyClientDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { lawyerId } = await requireVerifiedLawyerPage();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const { id } = await params;
  const data = await getAttorneyClientById(lawyerId, id);
  if (!data || !data.user) notFound();
  const BackIcon = isAr ? ArrowRight : ArrowLeft;
  const user = data.user;

  return (
    <div className="container-page max-w-4xl py-8" dir={isAr ? "rtl" : "ltr"}>
      <Link href="/attorney/clients" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900">
        <BackIcon className="h-3.5 w-3.5" />
        {t("العودة للعملاء", "Back to Clients")}
      </Link>

      {/* Header */}
      <div className="mb-8 flex items-start gap-4">
        <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-600 to-brand-500 text-white shadow-lg">
          <Users className="h-8 w-8" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold text-ink-900">{user.name}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-ink-500">
            {user.email && <span>{user.email}</span>}
            <span>{user.phone}</span>
            <span>{t("عميل منذ", "Client since")} {user.createdAt.toLocaleDateString(isAr ? "ar-AE" : "en-US")}</span>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card><CardBody className="flex items-center gap-3 py-4"><div className="grid h-10 w-10 place-items-center rounded-lg bg-ink-100 text-ink-600"><Inbox className="h-5 w-5" /></div><div><div className="text-2xl font-extrabold text-ink-900">{data.leads.length}</div><div className="text-xs text-ink-500">{t("طلبات", "Inquiries")}</div></div></CardBody></Card>
        <Card><CardBody className="flex items-center gap-3 py-4"><div className="grid h-10 w-10 place-items-center rounded-lg bg-ink-100 text-ink-600"><Briefcase className="h-5 w-5" /></div><div><div className="text-2xl font-extrabold text-ink-900">{data.matters.length}</div><div className="text-xs text-ink-500">{t("قضايا", "Matters")}</div></div></CardBody></Card>
        <Card><CardBody className="flex items-center gap-3 py-4"><div className="grid h-10 w-10 place-items-center rounded-lg bg-ink-100 text-ink-600"><Calendar className="h-5 w-5" /></div><div><div className="text-2xl font-extrabold text-ink-900">{data.appointments.length}</div><div className="text-xs text-ink-500">{t("مواعيد", "Appointments")}</div></div></CardBody></Card>
        <Card><CardBody className="flex items-center gap-3 py-4"><div className="grid h-10 w-10 place-items-center rounded-lg bg-ink-100 text-ink-600"><CreditCard className="h-5 w-5" /></div><div><div className="text-2xl font-extrabold text-ink-900">{data.payments.length}</div><div className="text-xs text-ink-500">{t("مدفوعات", "Payments")}</div></div></CardBody></Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Inquiries */}
        {data.leads.length > 0 && (
          <Card><CardHeader title={t("الطلبات", "Inquiries")} icon={<Inbox className="h-5 w-5" />} /><CardBody>
            <ul className="space-y-2">{data.leads.map((l: any) => (
              <li key={l.id} className="flex items-center justify-between text-sm">
                <span className="truncate text-ink-700">{l.message.slice(0, 50)}</span>
                <Badge tone={l.status === "ACCEPTED" ? "success" : l.status === "REJECTED" ? "danger" : "warning"}>{l.status}</Badge>
              </li>
            ))}</ul>
          </CardBody></Card>
        )}

        {/* Matters */}
        {data.matters.length > 0 && (
          <Card><CardHeader title={t("القضايا", "Matters")} icon={<Briefcase className="h-5 w-5" />} /><CardBody>
            <ul className="space-y-2">{data.matters.map((m: any) => (
              <li key={m.id} className="flex items-center justify-between text-sm">
                <Link href={`/admin/cases/${m.id}`} className="truncate font-medium text-ink-900 hover:text-brand-700">{m.title}</Link>
                <Badge tone="neutral">{m.status}</Badge>
              </li>
            ))}</ul>
          </CardBody></Card>
        )}

        {/* Consultations */}
        {data.consultations.length > 0 && (
          <Card><CardHeader title={t("الاستشارات", "Consultations")} icon={<MessageSquare className="h-5 w-5" />} /><CardBody>
            <ul className="space-y-2">{data.consultations.map((c: any) => (
              <li key={c.id} className="flex items-center justify-between text-sm">
                <span className="truncate text-ink-700">{c.question?.slice(0, 50) ?? "—"}</span>
                <Badge tone={c.status === "COMPLETED" ? "success" : "warning"}>{c.status}</Badge>
              </li>
            ))}</ul>
          </CardBody></Card>
        )}

        {/* Appointments */}
        {data.appointments.length > 0 && (
          <Card><CardHeader title={t("المواعيد", "Appointments")} icon={<Calendar className="h-5 w-5" />} /><CardBody>
            <ul className="space-y-2">{data.appointments.map((a: any) => (
              <li key={a.id} className="flex items-center justify-between text-sm">
                <span className="text-ink-700">{new Date(a.startAt).toLocaleDateString(isAr ? "ar-AE" : "en-US")}</span>
                <Badge tone={a.status === "COMPLETED" ? "success" : a.status === "CANCELLED" ? "danger" : "info"}>{a.status}</Badge>
              </li>
            ))}</ul>
          </CardBody></Card>
        )}

        {/* Payments */}
        {data.payments.length > 0 && (
          <Card><CardHeader title={t("المدفوعات", "Payments")} icon={<CreditCard className="h-5 w-5" />} /><CardBody>
            <ul className="space-y-2">{data.payments.map((p: any) => (
              <li key={p.id} className="flex items-center justify-between text-sm">
                <span className="text-ink-700">{(p.amount / 100).toLocaleString(isAr ? "ar" : "en")} {t("درهم", "AED")} · {p.kind}</span>
                <Badge tone={p.status === "PAID" ? "success" : "danger"}>{p.status}</Badge>
              </li>
            ))}</ul>
          </CardBody></Card>
        )}
      </div>
    </div>
  );
}
