import Link from "next/link";
import {cookies} from "next/headers";
import {getServerSession} from "@/lib/session-server";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {AppointmentsListClient} from "@/components/appointments-list-client";
import {Calendar} from "lucide-react";

async function getLocale(): Promise<string> {
  try {
    const c = await cookies();
    return c.get("NEXT_LOCALE")?.value ?? "ar";
  } catch {
    return "ar";
  }
}

export default async function AppointmentsPage() {
  const locale = await getLocale();
  const t = (ar: string, en: string) => locale === "ar" ? ar : en;
  const session = await getServerSession().catch(() => null);

  if (!session) {
    return (
      <div className="container-page py-20 text-center">
        <h1 className="text-2xl font-extrabold text-ink-900">{t("مواعيدي", "My appointments")}</h1>
        <p className="mt-2 text-sm text-ink-500">{t("يرجى تسجيل الدخول لعرض مواعيدك.", "Please log in to view your appointments.")}</p>
        <Link href="/auth/login" className="mt-4 inline-block">
          <Button>{t("تسجيل الدخول", "Log in")}</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="container-page py-10">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-ink-900 sm:text-3xl">
            {t("مواعيد استشاراتي", "My consultation appointments")}
          </h1>
          <p className="mt-1 text-sm text-ink-600">
            {t("جميع مواعيدك القادمة والسابقة.", "All your upcoming and past appointments.")}
          </p>
        </div>
        <Link href="/lawyers">
          <Button icon={<Calendar className="h-4 w-4" />}>
            {t("حجز موعد جديد", "Book new appointment")}
          </Button>
        </Link>
      </div>

      <Card>
        <CardHeader
          icon={<Calendar className="h-5 w-5" />}
          title={t("المواعيد القادمة", "Upcoming appointments")}
        />
        <CardBody>
          <AppointmentsListClient />
        </CardBody>
      </Card>
    </div>
  );
}
