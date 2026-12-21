import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/session-server";
import { prisma } from "@/lib/db";
import { executeGenerationJob } from "@/lib/legal/knowledge";

// Sprint 4 (audit H4): Zod input validation
const PatchSchema = z.object({
  jobId: z.string().min(1).max(100),
  action: z.enum(["approve", "reject", "regenerate"]),
});

/** Spec §46: Admin views/manages the AI content queue */
export async function GET(request: NextRequest) {
  try {
    await requireAdmin();
    const { searchParams } = request.nextUrl;
    const status = searchParams.get("status");
    const limit = Math.min(50, parseInt(searchParams.get("limit") ?? "20", 10) || 20);

    const where: Record<string, unknown> = {};
    if (status && status !== "all") Object.assign(where, { status });

    const jobs = await prisma.qAGenerationJob.findMany({
      where,
      include: {
        source: { select: { id: true, title: true, titleEn: true, sourceType: true } },
        section: { select: { id: true, articleNumber: true, heading: true } },
        createdBy: { select: { id: true, name: true } },
        reviewedBy: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: limit,
    });

    const counts = await prisma.qAGenerationJob.groupBy({
      by: ["status"],
      _count: true,
    });

    return NextResponse.json({ jobs, counts });
  } catch (error: unknown) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("[admin-jobs] error:", error);
    return NextResponse.json({ error: "Failed to load jobs" }, { status: 500 });
  }
}

/** Approve/reject a generation job and publish as Q&A */
export async function PATCH(request: NextRequest) {
  try {
    const { session } = await requireAdmin();
    const parsed = PatchSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: "jobId and action required" }, { status: 400 });
    }
    const { jobId, action } = parsed.data;

    const job = await prisma.qAGenerationJob.findUnique({
      where: { id: jobId },
      include: { source: { select: { practiceAreaId: true, jurisdictionId: true } } },
    });
    if (!job) return NextResponse.json({ error: "Job not found" }, { status: 404 });

    if (action === "reject") {
      await prisma.qAGenerationJob.update({
        where: { id: jobId },
        data: { status: "cancelled", reviewedById: session.id },
      });
      return NextResponse.json({ ok: true, action: "rejected" });
    }

    if (action === "approve" && job.proposedQuestion && job.generatedAnswer) {
      // Create the Q&A from the job
      const { generateSlug, ensureUniqueSlug } = await import("@/lib/legal/qa");
      const slug = await ensureUniqueSlug(generateSlug(job.proposedQuestion));

      const question = await prisma.legalQuestion.create({
        data: {
          slug,
          title: job.proposedQuestion,
          originalQuestion: job.proposedQuestion,
          normalizedQuestion: job.proposedQuestion,
          language: "ar",
          visibility: "public_q",
          status: "answered",
          sourceType: "ai_generated",
          isCanonical: true,
          createdBy: session.id,
          publishedAt: new Date(),
          userId: session.id,
          practiceAreaId: job.source?.practiceAreaId,
          jurisdictionId: job.source?.jurisdictionId,
        },
      });

      // Create the AI answer
      const answer = await prisma.legalAnswer.create({
        data: {
          questionId: question.id,
          userId: session.id,
          body: job.generatedAnswer,
          answerType: "ai",
          aiProvider: job.aiProvider,
          aiModel: job.aiModel,
          promptVersion: job.promptVersion,
          confidence: 0.8,
          reviewStatus: "approved",
          qualityLevel: job.qualityLevel ?? "LEVEL_1",
          publishedAt: new Date(),
          isAccepted: true,
        },
      });

      await prisma.qAGenerationJob.update({
        where: { id: jobId },
        data: {
          status: "completed",
          reviewedById: session.id,
          reviewStatus: "approved",
        },
      });

      return NextResponse.json({ ok: true, action: "approved", questionId: question.id, answerId: answer.id });
    }

    if (action === "regenerate") {
      await prisma.qAGenerationJob.update({
        where: { id: jobId },
        data: { status: "pending", error: null, startedAt: null, completedAt: null },
      });
      executeGenerationJob(jobId).catch(console.error);
      return NextResponse.json({ ok: true, action: "regenerating" });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error: unknown) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("[admin-jobs] patch error:", error);
    return NextResponse.json({ error: "Action failed" }, { status: 500 });
  }
}
