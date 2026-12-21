import { NextRequest, NextResponse } from "next/server";
import { getRelatedQuestions, getRelatedSources, getRelatedLawyers } from "@/lib/legal/knowledge/clustering";
import { getAnswerCitations } from "@/lib/legal/knowledge/citations";

/** Spec §§34-36: Related content for a Q&A page */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const questionId = searchParams.get("questionId");
    const answerId = searchParams.get("answerId");
    const practiceAreaId = searchParams.get("practiceAreaId");
    const jurisdictionId = searchParams.get("jurisdictionId");

    if (!questionId) {
      return NextResponse.json({ error: "questionId is required" }, { status: 400 });
    }

    const [relatedQuestions, relatedSources, relatedLawyers, citations] = await Promise.all([
      getRelatedQuestions(questionId, {
        practiceAreaId: practiceAreaId ?? undefined,
        jurisdictionId: jurisdictionId ?? undefined,
        limit: 5,
      }),
      getRelatedSources(
        practiceAreaId ?? undefined,
        jurisdictionId ?? undefined,
        5,
      ),
      getRelatedLawyers(
        practiceAreaId ?? undefined,
        jurisdictionId ?? undefined,
        3,
      ).catch(() => []),
      answerId ? getAnswerCitations(answerId).catch(() => []) : Promise.resolve([]),
    ]);

    return NextResponse.json({
      relatedQuestions,
      relatedSources,
      relatedLawyers,
      citations,
    });
  } catch (error) {
    console.error("[related] error:", error);
    return NextResponse.json({ error: "Failed to load related content" }, { status: 500 });
  }
}
