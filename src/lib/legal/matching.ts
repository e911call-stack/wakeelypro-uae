import "server-only";
import { prisma } from "../db";
import type { StructuredIntake } from "./intake";

export interface MatchInput {
  country?: string | null;
  region?: string | null;
  city?: string | null;
  practiceAreaSlug?: string | null;
  subAreaSlug?: string | null;
  languages?: Array<"ar" | "en">;
  urgency?: "low" | "medium" | "high" | null;
  needsVerified?: boolean;
  limit?: number;
}

/**
 * A directory entry that matches the user's filters. This is NOT a
 * recommendation: there is no score, rank, rating or reputation. The legacy
 * numeric fields are kept at neutral constants only so existing callers keep
 * compiling; they carry no information and must not be displayed.
 */
export interface LawyerMatch {
  lawyerId: string;
  userId: string;
  name: string;
  barNumber: string;
  avatarUrl: string | null;
  verified: boolean;
  isAvailable: boolean;
  /** @deprecated neutral constant 0 — ratings are not used. */
  rating: number;
  /** @deprecated neutral constant 0. */
  totalReviews: number;
  /** @deprecated neutral constant 0 — fees are not shown in the directory. */
  hourlyRate: number;
  cities: string[];
  specialties: string[];
  languages: string[];
  bio: { ar?: string; en?: string };
  /** @deprecated neutral constant 0. */
  reputationScore: number;
  /** @deprecated neutral constant 0. */
  responseRate: number;
  /** @deprecated neutral constant 0. */
  yearsExperience: number;
  /** @deprecated neutral constant 0 — the platform does not rank or match lawyers. */
  matchScore: number;
  matchReasons: string[];
}

/**
 * Filter-only directory lookup (city / specialty / language).
 *
 * Compliance: the platform must not rank, rate or recommend lawyers. Results
 * are ordered alphabetically (same for everyone). Rating, reputation,
 * response rate, availability and subscription data are NOT read or used.
 */
export async function findMatchingLawyers(input: MatchInput): Promise<LawyerMatch[]> {
  const limit = Math.max(1, Math.min(input.limit ?? 10, 50));

  const where: Record<string, unknown> = { verified: true };
  if (input.city) where.cities = { has: input.city };
  if (input.practiceAreaSlug) {
    where.OR = [
      { specialties: { has: input.practiceAreaSlug } },
      { practiceAreas: { some: { practiceArea: { slug: input.practiceAreaSlug } } } },
    ];
  }
  if (input.languages?.length) {
    where.languages = { hasSome: input.languages };
  }

  try {
    const rows = await prisma.lawyerProfile.findMany({
      where,
      select: {
        id: true,
        userId: true,
        barNumber: true,
        verified: true,
        cities: true,
        specialties: true,
        languages: true,
        user: { select: { name: true } },
      },
      take: limit,
      orderBy: [{ user: { name: "asc" } }, { barNumber: "asc" }],
    });

    return rows.map((row) => ({
      lawyerId: row.id,
      userId: row.userId,
      name: row.user.name,
      barNumber: row.barNumber,
      avatarUrl: null,
      verified: row.verified,
      isAvailable: true,
      rating: 0,
      totalReviews: 0,
      hourlyRate: 0,
      cities: row.cities,
      specialties: row.specialties,
      languages: row.languages,
      bio: {},
      reputationScore: 0,
      responseRate: 0,
      yearsExperience: 0,
      matchScore: 0,
      matchReasons: [],
    }));
  } catch (e) {
    console.error("[lawyer-directory] query failed:", e instanceof Error ? e.message : String(e));
    return [];
  }
}

export function matchInputFromIntake(s: StructuredIntake): MatchInput {
  return {
    country: s.jurisdiction.country,
    region: s.jurisdiction.region,
    city: s.jurisdiction.city,
    practiceAreaSlug: s.practice_area,
    languages: s.jurisdiction.country?.toLowerCase() === "uae" ? ["ar"] : ["ar", "en"],
    urgency: s.urgency,
    needsVerified: s.urgency === "high",
    limit: 5,
  };
}

export async function recalculateLawyerReputation(lawyerId: string): Promise<number> {
  try {
    const [answers, reviews, profile] = await Promise.all([
      prisma.legalAnswer.findMany({
        where: { lawyerId },
        select: { helpfulVotes: true, reportCount: true, isAccepted: true },
      }),
      prisma.review.findMany({
        where: { lawyerId },
        select: { rating: true },
      }),
      prisma.lawyerProfile.findUnique({
        where: { id: lawyerId },
        select: { verified: true, rating: true, totalReviews: true, bio: true, specialties: true, cities: true, languages: true, avatarUrl: true },
      }),
    ]);

    if (!profile) return 0;

    const totalAnswers = answers.length;
    const acceptedAnswers = answers.filter((a) => a.isAccepted).length;
    const totalHelpfulVotes = answers.reduce((sum, a) => sum + a.helpfulVotes, 0);
    const totalReports = answers.reduce((sum, a) => sum + a.reportCount, 0);
    const clientReviewsAvg = reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length / 5 : 0;
    const clientReviewsCount = reviews.length;

    const quality = totalAnswers > 0 ? acceptedAnswers / totalAnswers : 0;
    const helpfulness = totalAnswers > 0 ? Math.min(1, totalHelpfulVotes / (totalAnswers * 3)) : 0;
    const verified = profile.verified ? 1 : 0;
    const feedback = clientReviewsAvg;
    const profileCompleteness = computeProfileCompleteness(profile);
    const responseRate = 0.5;

    const score =
      quality * 30 +
      helpfulness * 20 +
      verified * 15 +
      responseRate * 10 +
      profileCompleteness * 10 +
      feedback * 15;

    const scoreBreakdown = {
      quality: Math.round(quality * 100),
      helpfulness: Math.round(helpfulness * 100),
      verified: Math.round(verified * 100),
      response: Math.round(responseRate * 100),
      profile: Math.round(profileCompleteness * 100),
      feedback: Math.round(feedback * 100),
    };

    const finalScore = Math.round(score);

    await prisma.lawyerReputation.upsert({
      where: { lawyerId },
      update: {
        totalAnswers,
        acceptedAnswers,
        totalHelpfulVotes,
        totalReports,
        responseRate,
        profileCompleteness,
        verifiedCredentials: profile.verified,
        clientReviewsAvg: clientReviewsAvg * 5,
        clientReviewsCount,
        score: finalScore,
        scoreBreakdown,
        lastRecalculatedAt: new Date(),
      },
      create: {
        lawyerId,
        totalAnswers,
        acceptedAnswers,
        totalHelpfulVotes,
        totalReports,
        responseRate,
        profileCompleteness,
        verifiedCredentials: profile.verified,
        clientReviewsAvg: clientReviewsAvg * 5,
        clientReviewsCount,
        score: finalScore,
        scoreBreakdown,
        lastRecalculatedAt: new Date(),
      },
    });

    return finalScore;
  } catch (e) {
    console.error("[lawyer-matching] reputation recalc failed:", e instanceof Error ? e.message : String(e));
    return 0;
  }
}

function computeProfileCompleteness(profile: {
  bio: unknown;
  specialties: string[];
  cities: string[];
  languages: string[];
  avatarUrl: string | null;
}): number {
  let score = 0;
  const bio = profile.bio as { ar?: string; en?: string } | null;
  if (bio?.ar && bio.ar.length > 30) score += 0.25;
  if (bio?.en && bio.en.length > 30) score += 0.15;
  if (profile.specialties.length >= 2) score += 0.2;
  if (profile.cities.length >= 1) score += 0.15;
  if (profile.languages.length >= 1) score += 0.15;
  if (profile.avatarUrl) score += 0.1;
  return Math.min(1, score);
}
