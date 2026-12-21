import Link from "next/link";
import {cookies} from "next/headers";
import {requirePermission} from "@/lib/session-server";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {ArrowRight, ArrowLeft, Plus} from "lucide-react";
import {CorpusCreateForm} from "./create-form";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

export default async function AdminNewArticlePage() {
  await requirePermission("legal_content:read");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const BackIcon = isAr ? ArrowRight : ArrowLeft;

  return (
    <div className="container-page max-w-3xl py-8" dir={isAr ? "rtl" : "ltr"}>
      <Link href="/admin/law" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900">
        <BackIcon className="h-3.5 w-3.5" />
        {t("العودة لقاعدة المعرفة", "Back to Legal Knowledge")}
      </Link>

      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700">
          <Plus className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold text-ink-900">{t("مقال قانوني جديد", "New Legal Article")}</h1>
          <p className="text-sm text-ink-500">{t("أضف مقالاً جديداً إلى قاعدة المعرفة القانونية", "Add a new article to the legal knowledge base")}</p>
        </div>
      </div>

      <Card>
        <CardHeader title={t("بيانات المقال", "Article Details")} />
        <CardBody>
          <CorpusCreateForm isAr={isAr} />
        </CardBody>
      </Card>
    </div>
  );
}
