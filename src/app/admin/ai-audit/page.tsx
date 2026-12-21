import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/session-server";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatRelativeTime } from "@/lib/utils";
import Link from "next/link";
import { AlertTriangle, Shield, Sparkles } from "lucide-react";

export const dynamic = "force-dynamic";

async function getLogs() {
  try {
    return await prisma.aIAnalysisLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { user: { select: { name: true } } },
    });
  } catch {
    return [];
  }
}

export default async function AdminAIAuditPage() {
  await requireRole("ADMIN");
  const logs = await getLogs();

  return (
    <div className="container-page py-8 lg:py-12">
      <div className="mx-auto max-w-5xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-ink-900">سجل تدقيق الذكاء الاصطناعي</h1>
            <p className="text-sm text-ink-600">
              كل عملية تحليل ذكي تسجل هنا — المصادر المسترجعة، الثقة، الإشارات الأمنية.
            </p>
          </div>
          <Link
            href="/admin"
            className="rounded-lg border border-ink-200 px-3 py-1.5 text-xs font-semibold text-ink-700 hover:bg-ink-50"
          >
            العودة إلى لوحة التحكم
          </Link>
        </div>

        {logs.length === 0 ? (
          <Card>
            <CardBody>
              <div className="py-12 text-center">
                <Sparkles className="mx-auto h-12 w-12 text-ink-300" />
                <h2 className="mt-4 text-lg font-semibold text-ink-900">لا توجد سجلات بعد</h2>
                <p className="mt-1 text-sm text-ink-500">ستظهر هنا عمليات التحليل القانوني الذكي عند حدوثها.</p>
              </div>
            </CardBody>
          </Card>
        ) : (
          <div className="space-y-3">
            {logs.map((l) => (
              <Card key={l.id}>
                <CardBody>
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <Badge variant="info">{l.promptVersion}</Badge>
                    {l.model && <Badge variant="neutral">{l.model}</Badge>}
                    {l.confidence !== null && (
                      <Badge variant={l.confidence > 0.7 ? "success" : l.confidence > 0.4 ? "warning" : "danger"}>
                        الثقة: {Math.round((l.confidence ?? 0) * 100)}%
                      </Badge>
                    )}
                    {l.safetyFlags.length > 0 && (
                      <Badge variant="danger" icon={<AlertTriangle className="h-3 w-3" />}>
                        {l.safetyFlags.length} إشارة أمنية
                      </Badge>
                    )}
                    <span className="text-xs text-ink-500">
                      {l.user?.name ?? "مستخدم"} · {formatRelativeTime(l.createdAt)}
                    </span>
                  </div>
                  {l.inputSummary && (
                    <p className="line-clamp-2 text-sm text-ink-700">
                      <span className="font-semibold">المدخلات:</span> {l.inputSummary.slice(0, 200)}
                    </p>
                  )}
                  {l.sourceIds.length > 0 && (
                    <div className="mt-2">
                      <div className="text-xs font-semibold text-ink-700">المصادر المسترجعة:</div>
                      <ul className="mt-1 space-y-0.5">
                        {l.sourceIds.slice(0, 5).map((s, i) => (
                          <li key={i} className="text-xs text-ink-600">
                            <Shield className="inline h-3 w-3 text-brand-600" /> {s}
                          </li>
                        ))}
                        {l.sourceIds.length > 5 && <li className="text-xs text-ink-500">+ {l.sourceIds.length - 5} أخرى</li>}
                      </ul>
                    </div>
                  )}
                  {l.response && (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-xs font-semibold text-ink-700">عرض الاستجابة الكاملة</summary>
                      <pre className="mt-2 max-h-60 overflow-y-auto rounded-lg bg-ink-50 p-3 text-xs text-ink-700">
                        {l.response.slice(0, 4000)}
                      </pre>
                    </details>
                  )}
                </CardBody>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
