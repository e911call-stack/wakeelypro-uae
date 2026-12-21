import {NextRequest, NextResponse} from "next/server";
import { z } from "zod";
import {requireAdmin} from "@/lib/session-server";
import {analyzeChangeImpact, getPendingImpacts, resolveImpact} from "@/lib/legal/knowledge/change-impact";

// Sprint 4 (audit H4): Zod input validation
const ImpactSchema = z.object({
  sourceId: z.string().min(1).max(100),
  sectionId: z.string().max(100).optional(),
  changeType: z.enum(["amendment", "repeal", "superseded"]),
  changeDescription: z.string().max(5000).optional(),
});

const ResolveSchema = z.object({
  impactId: z.string().min(1).max(100),
});

/** Spec §51: Change impact analysis */
export async function GET() {
  try {
    await requireAdmin();
    const impacts = await getPendingImpacts();
    return NextResponse.json({ impacts });
  } catch (error: unknown) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireAdmin();
    const parsed = ImpactSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: "sourceId and changeType required" }, { status: 400 });
    }
    const { sourceId, sectionId, changeType, changeDescription } = parsed.data;

    const result = await analyzeChangeImpact({ sourceId, sectionId, changeType, changeDescription });
    return NextResponse.json({ ok: true, ...result });
  } catch (error: unknown) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("[admin-impact] error:", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { session } = await requireAdmin();
    const parsed = ResolveSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) return NextResponse.json({ error: "impactId required" }, { status: 400 });
    const { impactId } = parsed.data;
    await resolveImpact(impactId, session.id);
    return NextResponse.json({ ok: true });
  } catch (error: unknown) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
