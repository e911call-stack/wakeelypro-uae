import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-error";
import { enforceRateLimit } from "@/lib/rate-limit";
import { isFeatureEnabled } from "@/lib/admin/settings";
import { findMatchingLawyers, type MatchInput } from "@/lib/legal/matching";

export const runtime = "nodejs";
export const maxDuration = 60;

// Sprint 4 (audit H4): Zod input validation — types + caps previously absent
// (e.g. limit=NaN or a 10MB urgency string went straight into the matcher).
const Schema = z.object({
  country: z.string().max(100).optional(),
  region: z.string().max(100).optional(),
  city: z.string().max(100).optional(),
  practiceAreaSlug: z.string().max(100).optional(),
  subAreaSlug: z.string().max(100).optional(),
  languages: z.array(z.enum(["ar", "en"])).max(5).optional(),
  urgency: z.enum(["low", "medium", "high"]).optional(),
  needsVerified: z.boolean().optional(),
  limit: z.number().int().min(1).max(50).optional(),
});

export async function POST(req: NextRequest) {
  try {
    // Public funnel endpoint — IP rate-limited.
    const denied = await enforceRateLimit(req, { bucket: "legal-match", perMinute: 10, perHour: 60 });
    if (denied) return denied;

    // Feature flag — admin can disable lawyer matching platform-wide.
    if (!(await isFeatureEnabled("lawyer_matching"))) {
      return NextResponse.json(
        { error: "feature_disabled", feature: "lawyer_matching" },
        { status: 503 },
      );
    }

    const parsed = Schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
    const d = parsed.data;
    const input: MatchInput = {
      country: d.country ?? null,
      region: d.region ?? null,
      city: d.city ?? null,
      practiceAreaSlug: d.practiceAreaSlug ?? null,
      subAreaSlug: d.subAreaSlug ?? null,
      languages: d.languages,
      urgency: d.urgency ?? null,
      needsVerified: d.needsVerified ?? false,
      limit: d.limit ?? 10,
    };
    const matches = await findMatchingLawyers(input);
    return NextResponse.json({ matches });
  } catch (e) {
    return handleApiError("legal-match", e);
  }
}
