import {cookies} from "next/headers";
import { requireVerifiedLawyerPage } from "@/lib/session-server";
import {prisma} from "@/lib/db";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Star, CheckCircle2, TrendingUp} from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AttorneyReviewsPage() {
  const { lawyerId } = await requireVerifiedLawyerPage();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const reviews = await prisma.review.findMany({
    where: { lawyerId },
    orderBy: { createdAt: "desc" },
    include: { user: { select: { name: true } } },
    take: 50,
  });

  const totalReviews = reviews.length;
  const avgRating = totalReviews > 0 ? reviews.reduce((s, r) => s + r.rating, 0) / totalReviews : 0;
  const dist = [5,4,3,2,1].map(star => ({ star, count: reviews.filter(r => r.rating === star).length }));

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><Star className="h-6 w-6" /></div>
        <div><h1 className="text-2xl font-extrabold text-ink-900">{t("التقييمات والسمعة", "Reviews & Reputation")}</h1><p className="text-sm text-ink-500">{t(`${totalReviews} تقييم`, `${totalReviews} reviews`)}</p></div>
      </div>

      {/* Summary */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card><CardBody className="flex items-center gap-3 py-4"><div className="grid h-10 w-10 place-items-center rounded-lg bg-amber-100 text-amber-600"><Star className="h-5 w-5" /></div><div><div className="text-2xl font-extrabold text-ink-900">{avgRating > 0 ? avgRating.toFixed(1) : "—"}</div><div className="text-xs text-ink-500">{t("متوسط التقييم", "Average rating")}</div></div></CardBody></Card>
        <Card><CardBody className="flex items-center gap-3 py-4"><div className="grid h-10 w-10 place-items-center rounded-lg bg-emerald-100 text-emerald-600"><CheckCircle2 className="h-5 w-5" /></div><div><div className="text-2xl font-extrabold text-ink-900">{totalReviews}</div><div className="text-xs text-ink-500">{t("إجمالي المراجعات", "Total reviews")}</div></div></CardBody></Card>
        <Card><CardBody className="flex items-center gap-3 py-4"><div className="grid h-10 w-10 place-items-center rounded-lg bg-emerald-100 text-emerald-600"><CheckCircle2 className="h-5 w-5" /></div><div><div className="text-2xl font-extrabold text-ink-900">{reviews.filter(r => r.rating >= 4).length}</div><div className="text-xs text-ink-500">{t("تقييمات إيجابية", "Positive (4-5★)")}</div></div></CardBody></Card>
        <Card><CardBody className="flex items-center gap-3 py-4"><div className="grid h-10 w-10 place-items-center rounded-lg bg-rose-100 text-rose-600"><Star className="h-5 w-5" /></div><div><div className="text-2xl font-extrabold text-ink-900">{reviews.filter(r => r.rating <= 2).length}</div><div className="text-xs text-ink-500">{t("تقييمات سلبية", "Negative (1-2★)")}</div></div></CardBody></Card>
      </div>

      {/* Rating distribution */}
      <Card className="mb-6"><CardHeader title={t("توزيع التقييمات", "Rating Distribution")} icon={<TrendingUp className="h-5 w-5" />} /><CardBody>
        <div className="space-y-2">
          {dist.map((d) => (
            <div key={d.star} className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1 text-sm font-medium text-ink-700 w-16"><Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />{d.star}</span>
              <div className="h-3 flex-1 overflow-hidden rounded-full bg-ink-100"><div className="h-full rounded-full bg-gradient-to-l from-amber-400 to-amber-500" style={{ width: `${totalReviews > 0 ? (d.count / totalReviews) * 100 : 0}%` }} /></div>
              <span className="w-8 text-right text-sm font-semibold text-ink-700">{d.count}</span>
            </div>
          ))}
        </div>
      </CardBody></Card>

      {/* Recent reviews */}
      <Card><CardHeader title={t("أحدث التقييمات", "Recent Reviews")} /><CardBody>
        {reviews.length === 0 ? (
          <p className="py-8 text-center text-sm text-ink-400">{t("لا تقييمات بعد.", "No reviews yet.")}</p>
        ) : (
          <ul className="space-y-4">
            {reviews.slice(0, 20).map((r: any) => (
              <li key={r.id} className="border-b border-ink-100 pb-4 last:border-0">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink-100 text-xs font-bold text-ink-700">{r.user?.name?.slice(0, 1) ?? "?"}</div>
                    <span className="text-sm font-semibold text-ink-900">{r.user?.name ?? t("عميل", "Client")}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    {[1,2,3,4,5].map(i => <Star key={i} className={`h-3.5 w-3.5 ${i <= r.rating ? "fill-amber-400 text-amber-400" : "text-ink-200"}`} />)}
                  </div>
                </div>
                {r.comment && <p className="mt-2 text-sm leading-7 text-ink-700">{r.comment}</p>}
                <div className="mt-1 text-xs text-ink-400">{r.createdAt.toLocaleDateString(isAr ? "ar-AE" : "en-US")}</div>
              </li>
            ))}
          </ul>
        )}
      </CardBody></Card>
    </div>
  );
}
