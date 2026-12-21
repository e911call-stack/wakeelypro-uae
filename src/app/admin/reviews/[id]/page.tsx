import Link from "next/link";
import {cookies} from "next/headers";
import {notFound} from "next/navigation";
import {requirePermission} from "@/lib/session-server";
import {getAdminReviewById} from "@/lib/admin/moderation";
import {AdminActionButton} from "@/components/admin/action-button";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {ArrowRight, ArrowLeft, Star, User, Scale, Trash2} from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AdminReviewDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("moderation:read");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const { id } = await params;
  const review = await getAdminReviewById(id);
  if (!review) notFound();
  const BackIcon = isAr ? ArrowRight : ArrowLeft;

  return (
    <div className="container-page max-w-3xl py-8" dir={isAr ? "rtl" : "ltr"}>
      <Link href="/admin/reviews" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900">
        <BackIcon className="h-3.5 w-3.5" />
        {t("العودة للتقييمات", "Back to Reviews")}
      </Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-xl bg-amber-100 text-amber-700"><Star className="h-6 w-6" /></div>
          <div>
            <div className="flex items-center gap-1 text-xl font-extrabold text-amber-600">
              {Array.from({ length: 5 }).map((_, i) => <Star key={i} className={i < review.rating ? "h-5 w-5 fill-amber-400 text-amber-400" : "h-5 w-5 text-ink-200"} />)}
            </div>
            <p className="mt-1 text-sm text-ink-500">{review.createdAt.toLocaleString(isAr ? "ar-AE" : "en-US")}</p>
          </div>
        </div>
        <AdminActionButton
          href={`/api/admin/reviews/${review.id}`}
          label={t("حذف التقييم", "Delete Review")}
          variant="destructive"
          icon={<Trash2 className="h-4 w-4" />}
          requireTypedConfirm
          confirmText="DELETE"
        />
      </div>
      {review.comment && (
        <Card className="mb-4"><CardHeader title={t("التعليق", "Comment")} /><CardBody><p className="whitespace-pre-wrap text-sm leading-7 text-ink-800">{review.comment}</p></CardBody></Card>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card><CardHeader title={t("العميل", "User")} icon={<User className="h-5 w-5" />} /><CardBody><Link href={`/admin/users/${review.userId}`} className="font-semibold text-ink-900 hover:text-brand-700">{review.user.name}</Link>{review.user.email && <div className="text-sm text-ink-500">{review.user.email}</div>}</CardBody></Card>
        <Card><CardHeader title={t("المحامي", "Lawyer")} icon={<Scale className="h-5 w-5" />} /><CardBody>{review.lawyer ? <Link href={`/admin/lawyers/${review.lawyer.id}`} className="font-semibold text-ink-900 hover:text-brand-700">{review.lawyer.user.name}</Link> : <span className="text-ink-400">—</span>}</CardBody></Card>
      </div>
    </div>
  );
}
