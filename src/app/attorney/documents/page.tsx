import {cookies} from "next/headers";
import { requireVerifiedLawyerPage } from "@/lib/session-server";
import {prisma} from "@/lib/db";
import {Card, CardBody} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {FileText} from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AttorneyDocumentsPage() {
  const { lawyerId } = await requireVerifiedLawyerPage();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  // Get documents from matters assigned to this attorney
  const matters = await prisma.legalMatter.findMany({
    where: { lawyerId },
    select: { id: true, title: true, documents: { select: { id: true, fileName: true, fileType: true, fileSize: true, createdAt: true, matter: { select: { title: true } } }, orderBy: { createdAt: "desc" } } },
    orderBy: { updatedAt: "desc" },
  });
  const docs = matters.flatMap((m) => m.documents);

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center gap-3"><div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><FileText className="h-6 w-6" /></div><div><h1 className="text-2xl font-extrabold text-ink-900">{t("المستندات", "Documents")}</h1><p className="text-sm text-ink-500">{t(`${docs.length} مستند`, `${docs.length} documents`)}</p></div></div>
      {docs.length === 0 ? (
        <Card><CardBody className="py-16 text-center"><FileText className="mx-auto h-12 w-12 text-ink-300" /><p className="mt-4 text-sm font-medium text-ink-600">{t("لا مستندات بعد.", "No documents yet.")}</p></CardBody></Card>
      ) : (
        <Card><CardBody className="p-0"><div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="border-b border-ink-200 bg-ink-50 text-xs font-semibold uppercase tracking-wide text-ink-500"><th className="px-4 py-3 text-start">{t("الملف", "File")}</th><th className="px-4 py-3 text-start">{t("القضية", "Matter")}</th><th className="px-4 py-3 text-start">{t("النوع", "Type")}</th><th className="px-4 py-3 text-start">{t("الحجم", "Size")}</th><th className="px-4 py-3 text-start">{t("التاريخ", "Date")}</th></tr></thead>
          <tbody className="divide-y divide-ink-100">
            {docs.map((d: any) => (
              <tr key={d.id} className="hover:bg-ink-50/50">
                <td className="px-4 py-3 text-sm font-medium text-ink-900"><a href={`/api/matters/${d.matter?.id ?? ""}/documents/${d.id}/download`} target="_blank" rel="noopener noreferrer" className="hover:text-brand-700">{d.fileName}</a></td>
                <td className="px-4 py-3 text-xs text-ink-500">{d.matter?.title ?? "—"}</td>
                <td className="px-4 py-3"><Badge tone="neutral">{d.fileType}</Badge></td>
                <td className="px-4 py-3 text-xs text-ink-500">{d.fileSize > 1024 * 1024 ? `${(d.fileSize / (1024 * 1024)).toFixed(1)} MB` : `${(d.fileSize / 1024).toFixed(1)} KB`}</td>
                <td className="px-4 py-3 text-xs text-ink-500">{d.createdAt.toLocaleDateString(isAr ? "ar-AE" : "en-US")}</td>
              </tr>
            ))}
          </tbody>
        </table></div></CardBody></Card>
      )}
    </div>
  );
}
