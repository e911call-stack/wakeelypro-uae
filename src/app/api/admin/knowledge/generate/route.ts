import {NextRequest, NextResponse} from "next/server";
import { z } from "zod";
import {requireAdmin} from "@/lib/session-server";
import {prisma} from "@/lib/db";
import {executeGenerationJob} from "@/lib/legal/knowledge/ai-pipeline";
import {PROMPT_VERSIONS} from "@/lib/legal/knowledge/types";

// Sprint 4 (audit H4): Zod input validation — sectionIds are Prisma FKs, so
// each element must be a bounded string (invalid FKs previously hit P2003 → 500).
const Schema = z.object({
  sourceId: z.string().min(1).max(100),
  sectionIds: z.array(z.string().min(1).max(100)).max(200).optional(),
});

/** Spec §17: Admin triggers Q&A generation from legal sources */
export async function POST(request: NextRequest) {
  try {
    const { session } = await requireAdmin();
    const parsed = Schema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: "sourceId is required" }, { status: 400 });
    }
    const { sourceId, sectionIds } = parsed.data;

    // Verify source exists
    const source = await prisma.legalSource.findUnique({
      where: { id: sourceId },
      include: { sections: { select: { id: true } } },
    });
    if (!source) {
      return NextResponse.json({ error: "Source not found" }, { status: 404 });
    }

    // Create generation jobs
    const targetSectionIds = sectionIds?.length
      ? sectionIds
      : source.sections.map((s) => s.id);

    const jobs = await Promise.all(
      targetSectionIds.map((sid) =>
        prisma.qAGenerationJob.create({
          data: {
            sourceId,
            sectionId: sid,
            createdById: session.id,
            status: "pending",
            promptVersion: PROMPT_VERSIONS.QUESTION_GENERATOR,
          },
        }),
      ),
    );

    // Execute jobs in background (don't await)
    for (const job of jobs) {
      executeGenerationJob(job.id).catch((err) => {
        console.error(`[gen-job] job ${job.id} failed:`, err);
      });
    }

    return NextResponse.json({
      ok: true,
      jobsCreated: jobs.length,
      jobIds: jobs.map((j) => j.id),
    });
  } catch (error: unknown) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("[admin-generate] error:", error);
    return NextResponse.json({ error: "Generation failed" }, { status: 500 });
  }
}
