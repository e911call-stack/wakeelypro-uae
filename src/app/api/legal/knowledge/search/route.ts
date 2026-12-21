/**
 * Knowledge Library Search — Spec §§39-42
 */

import {NextRequest, NextResponse} from "next/server";
import {prisma} from "@/lib/db";
import { verifySessionStrict } from "@/lib/session-server";
import {checkRateLimitAsync} from "@/lib/rate-limit";
import {recordUnansweredSearch} from "@/lib/legal/knowledge/gaps";
import {handleApiError} from "@/lib/api-error";

const MAX_RESULTS = 20;
const DEFAULT_PAGE_SIZE = 10;
const MAX_QUERY_LEN = 200;

export async function GET(request: NextRequest) {
  try {
    // Auth + rate limit — previously this endpoint was completely open,
    // allowing DoS via huge ILIKE patterns (1MB query string → 1MB regex).
    const session = await verifySessionStrict();
    if (!session) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    const _ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim();
    const rlKey = `knowledge-search:${session.id}`;
    const rl = await checkRateLimitAsync(rlKey, { perMinute: 30, perHour: 200 });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "rate_limited", retryAfter: rl.retryAfter },
        { status: 429, headers: { "Retry-After": String(rl.retryAfter ?? 60) } },
      );
    }

    const { searchParams } = request.nextUrl;
    const q = searchParams.get("q")?.trim().slice(0, MAX_QUERY_LEN);
    const jurisdictionId = searchParams.get("jurisdictionId");
    const practiceAreaId = searchParams.get("practiceAreaId");
    const topicId = searchParams.get("topicId");
    const legalIssueId = searchParams.get("legalIssueId");
    const language = searchParams.get("language");
    const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10) || 1);
    const pageSize = Math.min(MAX_RESULTS, Math.max(1, parseInt(searchParams.get("pageSize") ?? String(DEFAULT_PAGE_SIZE), 10) || DEFAULT_PAGE_SIZE));
    const includeAI = searchParams.get("includeAI") === "true";

    if (!q) {
      return NextResponse.json({ error: "Search query is required" }, { status: 400 });
    }

    const where: Record<string, unknown> = {
      visibility: "public_q",
      status: { in: ["submitted", "answered", "resolved"] },
      moderationStatus: "ok",
      ...(jurisdictionId ? { jurisdictionId } : {}),
      ...(practiceAreaId ? { practiceAreaId } : {}),
      ...(topicId ? { topicId } : {}),
      ...(legalIssueId ? { legalIssueId } : {}),
      ...(language ? { language: language as "ar" | "en" } : {}),
    };

    where.OR = [
      { title: { contains: q, mode: "insensitive" } },
      { originalQuestion: { contains: q, mode: "insensitive" } },
      { normalizedQuestion: { contains: q, mode: "insensitive" } },
    ];

    const skip = (page - 1) * pageSize;
    const total = await prisma.legalQuestion.count({ where });

    const questions = await prisma.legalQuestion.findMany({
      where,
      include: {
        practiceArea: { select: { id: true, nameAr: true, nameEn: true, slug: true } },
        jurisdiction: { select: { id: true, nameAr: true, nameEn: true, country: true } },
        answers: {
          where: { isAccepted: true, ...(includeAI ? {} : { answerType: "lawyer" }) },
          select: {
            id: true, body: true, answerType: true, qualityLevel: true, reviewStatus: true,
            lawyer: { select: { id: true, user: { select: { name: true } }, verified: true } },
          },
          take: 1, orderBy: { createdAt: "desc" },
        },
        _count: { select: { answers: true, votes: true } },
      },
      orderBy: [{ viewCount: "desc" }, { helpfulCount: "desc" }, { createdAt: "desc" }],
      skip, take: pageSize,
    });

    if (total === 0) {
      try {
        await recordUnansweredSearch({
          searchQuery: q,
          jurisdictionId: jurisdictionId ?? undefined,
          practiceAreaId: practiceAreaId ?? undefined,
        });
      } catch { /* non-critical */ }
    }

    const formatted = questions.map((q) => ({
      id: q.id, slug: q.slug, title: q.title,
      // Prefer normalizedQuestion for output to avoid leaking raw PII.
      question: q.normalizedQuestion ?? q.originalQuestion,
      language: q.language, practiceArea: q.practiceArea, jurisdiction: q.jurisdiction,
      viewCount: q.viewCount, helpfulCount: q.helpfulCount, answerCount: q._count.answers,
      bestAnswer: q.answers[0] ? {
        id: q.answers[0].id, body: q.answers[0].body, type: q.answers[0].answerType,
        qualityLevel: q.answers[0].qualityLevel, reviewStatus: q.answers[0].reviewStatus,
        lawyerName: q.answers[0].lawyer?.user.name, lawyerVerified: q.answers[0].lawyer?.verified,
      } : null,
      createdAt: q.createdAt,
    }));

    return NextResponse.json({ results: formatted, total, page, pageSize, totalPages: Math.ceil(total / pageSize) });
  } catch (error) {
    return handleApiError("knowledge-search", error);
  }
}
