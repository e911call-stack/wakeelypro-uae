import Link from "next/link";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Construction, ArrowRight } from "lucide-react";

interface ComingSoonProps {
  titleAr: string;
  titleEn: string;
  phase: number;
  descriptionAr: string;
  descriptionEn: string;
  /** What the admin will be able to do here once built */
  capabilitiesAr: string[];
  capabilitiesEn: string[];
  locale: "ar" | "en";
}

/**
 * Placeholder page for admin sections that aren't built yet.
 *
 * Honest about the state — doesn't fake functionality. Tells the operator
 * which phase will deliver this section + what they'll be able to do.
 */
export function AdminComingSoon({
  titleAr,
  titleEn,
  phase,
  descriptionAr,
  descriptionEn,
  capabilitiesAr,
  capabilitiesEn,
  locale,
}: ComingSoonProps) {
  const isAr = locale === "ar";
  const title = isAr ? titleAr : titleEn;
  const description = isAr ? descriptionAr : descriptionEn;
  const capabilities = isAr ? capabilitiesAr : capabilitiesEn;
  const BackIcon = isAr ? ArrowRight : ArrowLeft;

  return (
    <div className="container-page max-w-3xl py-10" dir={isAr ? "rtl" : "ltr"}>
      <Link
        href="/admin"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900"
      >
        <BackIcon className="h-3.5 w-3.5" />
        {isAr ? "العودة لمركز القيادة" : "Back to Command Center"}
      </Link>

      <div className="mb-6 flex items-start gap-3">
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-700">
          <Construction className="h-6 w-6" />
        </div>
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-extrabold text-ink-900">{title}</h1>
            <Badge tone="warning">
              {isAr ? `المرحلة ${phase}` : `Phase ${phase}`}
            </Badge>
            <Badge tone="neutral">
              {isAr ? "قيد الإنشاء" : "Coming soon"}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-ink-600">{description}</p>
        </div>
      </div>

      <Card className="mb-6">
        <CardHeader
          title={isAr ? "ما الذي سيوفّره هذا القسم؟" : "What this section will provide"}
          icon={<Construction className="h-5 w-5" />}
        />
        <CardBody>
          <ul className="space-y-2.5">
            {capabilities.map((cap, i) => (
              <li key={i} className="flex items-start gap-2.5 text-sm text-ink-800">
                <span className="mt-1 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-brand-100 text-[10px] font-bold text-brand-700">
                  {i + 1}
                </span>
                <span className="leading-7">{cap}</span>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>

      <Alert variant="info">
        <AlertTitle>
          {isAr ? "لماذا لم يُبنَ بعد؟" : "Why isn't it built yet?"}
        </AlertTitle>
        <AlertDescription>
          {isAr
            ? "نحن نبني لوحة الإدارة على مراحل. مركز القيادة (هذه الصفحة) يعمل الآن بالكامل مع بيانات حقيقية. بقية الأقسام تُبنى واحدة تلو الأخرى وفق خطة الإصدار. لا حاجة للقلق — كل البيانات الأساسية موجودة في قاعدة البيانات، نحن فقط نبني واجهات الإدارة فوقها."
            : "We're building the admin panel in phases. The Command Center (this page) is fully functional with real data. The remaining sections are built one at a time per the release plan. No worries — all the underlying data already lives in the database, we're just building admin UIs on top of it."}
        </AlertDescription>
      </Alert>

      <div className="mt-6 flex justify-center">
        <Link href="/admin">
          <Button variant="outline">
            <BackIcon className="h-4 w-4" />
            {isAr ? "العودة لمركز القيادة" : "Back to Command Center"}
          </Button>
        </Link>
      </div>
    </div>
  );
}
