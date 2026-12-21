import { requireRole } from "@/lib/session-server";
import { prisma } from "@/lib/db";
import KnowledgeAdminClient from "./knowledge-admin-client";

export const dynamic = "force-dynamic";

export default async function KnowledgeAdminPage() {
  // Defense-in-depth: enforce admin role server-side, not just via middleware.
  // (The middleware at src/middleware.ts already gates /admin/* on role=ADMIN,
  // but this guarantees the check runs even if the matcher is changed.)
  await requireRole("ADMIN");

  // The three counts below depend on Legal Intelligence Layer tables that may
  // not exist yet on a freshly-deployed production DB (the migration folder
  // 20260811000000_legal_intelligence_layer contains only a README, no SQL —
  // so `prisma migrate deploy` has been a no-op for this feature).
  //
  // We wrap them in a defensive try/catch so the page renders with zeros
  // instead of white-screening. The actual fix is to run `prisma db push`
  // against the production DB; this catch is just a graceful-degradation
  // safety net so admins can still load the page while the DB is being fixed.
  let jobCounts: { status: string; count: number }[] = [];
  let gapCount = 0;
  let impactCount = 0;

  try {
    const counts = await prisma.qAGenerationJob.groupBy({
      by: ["status"],
      _count: true,
    });
    jobCounts = counts.map((j) => ({ status: j.status, count: j._count }));
    gapCount = await prisma.knowledgeGap.count({ where: { status: "open" } });
    impactCount = await prisma.sourceChangeImpact.count({ where: { status: "pending_review" } });
  } catch (e) {
    console.error("[admin/knowledge] failed to load counts — DB schema may be out of sync:", e);
  }

  return (
    <KnowledgeAdminClient
      initialJobCounts={jobCounts}
      gapCount={gapCount}
      impactCount={impactCount}
    />
  );
}
