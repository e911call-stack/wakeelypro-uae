import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session-server";
import { verifySessionStrict } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { checkRateLimitAsync } from "@/lib/rate-limit";
import { isFeatureEnabled } from "@/lib/admin/settings";
import { notify } from "@/lib/notifications";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_STATUSES = ["PENDING", "ACCEPTED", "REJECTED", "CONVERTED"] as const;

/**
 * POST /api/leads
 *
 * Creates an inquiry (lead) from the authenticated citizen to an attorney.
 * This handler was MISSING — the hire form posted here and got a 405, so the
 * "send inquiry to attorney" flow was completely broken. It is now restored.
 *
 * Body: { lawyerId, message, feeOffered?, attachAnalysis?, analysisContext? { id } }
 *
 * Security:
 *  - Session required (citizens only).
 *  - Feature flag `lawyer_matching` enforced — admins can disable inquiries.
 *  - Rate limited per user.
 *  - attachAnalysis is OWNERSHIP-CHECKED: the referenced analysis must belong
 *    to the caller (prevents attaching someone else's legal analysis).
 */
const CreateLeadSchema = z.object({
  lawyerId: z.string().min(1).max(64),
  message: z.string().trim().min(5, "الرسالة قصيرة جداً").max(4000),
  feeOffered: z.number().int().min(0).max(1_000_000).optional().nullable(),
  attachAnalysis: z.boolean().optional(),
  analysisContext: z
    .object({
      id: z.string().min(1).max(64),
      title: z.string().max(300).optional(),
      summary: z.string().max(2000).optional(),
    })
    .optional()
    .nullable(),
});

export async function POST(req: NextRequest) {
  try {
    const session = await verifySessionStrict();
    if (!session) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    // Feature flag — admin can switch inquiries off platform-wide.
    if (!(await isFeatureEnabled("lawyer_matching"))) {
      return NextResponse.json(
        { error: "feature_disabled", feature: "lawyer_matching" },
        { status: 503 },
      );
    }

    const rl = await checkRateLimitAsync(`lead:create:${session.id}`, { perMinute: 3, perHour: 15 });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "rate_limited", retryAfter: rl.retryAfter },
        { status: 429, headers: { "Retry-After": String(rl.retryAfter ?? 60) } },
      );
    }

    const body = await req.json().catch(() => ({}));
    const parsed = CreateLeadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_request", details: parsed.error.flatten() }, { status: 400 });
    }
    const { lawyerId, message, feeOffered, attachAnalysis, analysisContext } = parsed.data;

    // The target attorney must exist and be verified.
    const lawyer = await prisma.lawyerProfile.findUnique({
      where: { id: lawyerId },
      select: { id: true, userId: true, verified: true },
    });
    if (!lawyer) {
      return NextResponse.json({ error: "lawyer_not_found" }, { status: 404 });
    }
    if (!lawyer.verified) {
      return NextResponse.json({ error: "lawyer_not_available" }, { status: 400 });
    }

    // Optional analysis attachment — must belong to the caller.
    let analysisId: string | null = null;
    let documentType: "rental" | "employment" | "traffic" | "consumer" | "general" = "general";
    if (attachAnalysis && analysisContext?.id) {
      const analysis = await prisma.analysis.findUnique({
        where: { id: analysisContext.id },
        select: { id: true, userId: true, documentType: true },
      });
      if (!analysis || analysis.userId !== session.id) {
        // 404 — do not confirm analyses owned by other users.
        return NextResponse.json({ error: "not_found" }, { status: 404 });
      }
      analysisId = analysis.id;
      if (["rental", "employment", "traffic", "consumer", "general"].includes(analysis.documentType)) {
        documentType = analysis.documentType as typeof documentType;
      }
    }

    const lead = await prisma.lead.create({
      data: {
        userId: session.id,
        lawyerId: lawyer.id,
        analysisId,
        documentType,
        message,
        feeOffered: feeOffered ?? null,
        status: "PENDING",
      },
      select: { id: true },
    });

    // Notify the attorney (best-effort — never blocks the request).
    await notify({
      userId: lawyer.userId,
      kind: "new_lead",
      title: "استفسار جديد من موكّل محتمل",
      body: message.slice(0, 140),
      link: `/attorney/inquiries/${lead.id}`,
      metadata: { leadId: lead.id },
    });

    await audit("lead.create", "Lead", lead.id, { actorId: session.id, lawyerId: lawyer.id });

    return NextResponse.json({ id: lead.id, status: "PENDING" }, { status: 201 });
  } catch (e: unknown) {
    return handleApiError("leads:create", e);
  }
}

/**
 * GET /api/leads?status=PENDING
 *
 * Returns the authenticated user's leads (inquiries sent to attorneys).
 * Scoped to session.id. Supports optional status filter.
 */
export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    const url = new URL(req.url);

    const statusParam = url.searchParams.get("status");
    const where: Record<string, unknown> = { userId: session.id };
    if (statusParam && (VALID_STATUSES as readonly string[]).includes(statusParam)) {
      where.status = statusParam;
    }

    const [leads, total] = await Promise.all([
      prisma.lead.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: 50,
        include: {
          lawyer: {
            include: {
              user: { select: { name: true } },
            },
          },
          analysis: { select: { id: true, documentTitle: true } },
        },
      }),
      prisma.lead.count({ where }),
    ]);

    return NextResponse.json({
      leads: leads.map((l) => ({
        id: l.id,
        message: l.message,
        feeOffered: l.feeOffered,
        status: l.status,
        respondedAt: l.respondedAt?.toISOString() ?? null,
        convertedAt: l.convertedAt?.toISOString() ?? null,
        createdAt: l.createdAt.toISOString(),
        lawyer: l.lawyer
          ? {
              id: l.lawyer.id,
              name: l.lawyer.user.name,
              specialties: l.lawyer.specialties,
              cities: l.lawyer.cities,
              rating: l.lawyer.rating,
              avatar: l.lawyer.avatarUrl ?? "/attorneys/placeholder.svg",
            }
          : null,
        analysis: l.analysis
          ? { id: l.analysis.id, documentTitle: l.analysis.documentTitle }
          : null,
      })),
      total,
    });
  } catch (e: unknown) {
    return handleApiError("leads:list", e);
  }
}
