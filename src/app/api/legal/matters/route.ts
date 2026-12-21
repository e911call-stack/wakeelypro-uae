import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireSession, isLawyerVerified } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { checkRateLimitAsync } from "@/lib/rate-limit";
import { instantiateWorkflowFromService } from "@/lib/matter-workflow";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";
export const maxDuration = 60;

// Sprint 4 (audit H4): Zod input validation — facts is newly bounded
// (previously unbounded into the LegalMatter.facts text column).
const Schema = z.object({
  title: z.string().trim(),
  facts: z.string().max(8000).optional(),
  practiceAreaSlug: z.string().max(100).optional(),
  jurisdictionCode: z.string().max(50).optional(),
  urgency: z.enum(["low", "medium", "high"]).optional(),
  intakeId: z.string().max(100).optional(),
  lawyerId: z.string().max(100).optional(),
  serviceId: z.string().max(100).optional(),
});

export async function GET() {
  try {
    const session = await requireSession();
    const where: Record<string, unknown> = {};
    if (session.role === "CITIZEN") {
      where.clientId = session.id;
    } else if (session.role === "LAWYER" && session.lawyerId) {
      if (!(await isLawyerVerified(session.lawyerId))) {
        return NextResponse.json({ error: "lawyer_not_verified" }, { status: 403 });
      }
      where.lawyerId = session.lawyerId;
    } else if (session.role === "ADMIN") {
      // all
    } else {
      where.clientId = session.id;
    }

    const matters = await prisma.legalMatter.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        practiceArea: true,
        jurisdiction: true,
        client: { select: { id: true, name: true } },
        lawyer: { include: { user: { select: { name: true } } } },
        _count: { select: { documents: true, conversations: true } },
      },
    });

    return NextResponse.json({ matters });
  } catch (e) {
    return handleApiError("legal-matters.list", e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();
    // Sprint 5: async limiter (shared across instances); in_memory on backend outage.
    const rl = await checkRateLimitAsync(`legal-matter:${session.id}`, { perMinute: 3, perHour: 20 }, { onBackendError: "in_memory" });
    if (!rl.allowed) {
      return NextResponse.json({ error: "rate_limited", retryAfter: rl.retryAfter }, { status: 429 });
    }

    const parsed = Schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return NextResponse.json({ error: "title_length", min: 5, max: 200 }, { status: 400 });
    const { title, facts: parsedFacts, practiceAreaSlug, jurisdictionCode, urgency, intakeId, lawyerId, serviceId } = parsed.data;
    const facts = parsedFacts ?? null;

    if (title.length < 5 || title.length > 200) return NextResponse.json({ error: "title_length", min: 5, max: 200 }, { status: 400 });

    // M2.3: validate serviceId if provided
    if (serviceId) {
      const service = await prisma.service.findUnique({
        where: { id: serviceId },
        select: { isActive: true, deliveryMode: true },
      });
      if (!service) return NextResponse.json({ error: "service_not_found" }, { status: 404 });
      if (!service.isActive) return NextResponse.json({ error: "service_not_active" }, { status: 400 });
    }

    let intakeData: { aiAnalysis?: string | null } | null = null;
    if (intakeId) {
      const intake = await prisma.legalIntake.findUnique({
        where: { id: intakeId },
        select: { userId: true, finalSummary: true },
      });
      if (!intake) return NextResponse.json({ error: "intake_not_found" }, { status: 404 });
      if (intake.userId !== session.id) return NextResponse.json({ error: "forbidden" }, { status: 403 });
      intakeData = { aiAnalysis: intake.finalSummary };
    }

    // Validate lawyerId: if both intakeId + lawyerId are provided, the lawyer
    // must be in the intake's recommended list. This closes the
    // intake → matter → lawyer handoff (Decision §11.2). Admins are exempt
    // (they can assign any verified lawyer).
    if (lawyerId && intakeId && session.role !== "ADMIN") {
      const recommended = await prisma.legalIntakeRecommendedLawyer.findUnique({
        where: {
          intakeId_lawyerProfileId: { intakeId, lawyerProfileId: lawyerId },
        },
        select: { id: true },
      });
      if (!recommended) {
        return NextResponse.json(
          { error: "lawyer_not_recommended", message: "The chosen lawyer is not in the intake's recommended list." },
          { status: 403 },
        );
      }
    } else if (lawyerId && !intakeId && session.role !== "ADMIN") {
      // No intake → no recommendation list → client can't pick a specific lawyer.
      // They must start an intake first, or admin must assign.
      return NextResponse.json(
        { error: "lawyer_assignment_requires_intake", message: "Start an intake first; the lawyer will be recommended based on your situation." },
        { status: 400 },
      );
    }

    // Verify the lawyer exists and is available (when lawyerId provided)
    if (lawyerId) {
      const lawyer = await prisma.lawyerProfile.findUnique({
        where: { id: lawyerId },
        select: { id: true, isAvailable: true, verified: true },
      });
      if (!lawyer) return NextResponse.json({ error: "lawyer_not_found" }, { status: 404 });
      // Allow assignment even if lawyer.isAvailable is false — the lawyer will
      // see the matter in their inbox and can accept or decline.
    }

    let practiceAreaId: string | null = null;
    if (practiceAreaSlug) {
      const pa = await prisma.practiceArea.findUnique({ where: { slug: practiceAreaSlug }, select: { id: true } });
      practiceAreaId = pa?.id ?? null;
    }

    let jurisdictionId: string | null = null;
    let country: string | null = null;
    let region: string | null = null;
    let city: string | null = null;
    if (jurisdictionCode) {
      const j = await prisma.jurisdiction.findUnique({
        where: { code: jurisdictionCode },
        select: { id: true, country: true, region: true, city: true },
      });
      if (j) {
        jurisdictionId = j.id;
        country = j.country;
        region = j.region;
        city = j.city;
      }
    }

    const matter = await prisma.legalMatter.create({
      data: {
        title,
        clientId: session.id,
        // Decision §11.2 — close the intake → matter → lawyer handoff:
        // set lawyerId at matter creation when the client chose a lawyer
        // (was admin-only via PATCH before).
        lawyerId: lawyerId ?? null,
        // M2.3: set serviceId when creating a service-originated matter
        serviceId: serviceId ?? null,
        status: lawyerId ? "lawyer_assigned" : "new_matter",
        facts,
        aiAnalysis: intakeData?.aiAnalysis ?? null,
        practiceAreaId,
        jurisdictionId,
        country,
        region,
        city,
        urgency,
      },
    });

    if (intakeId) {
      await prisma.legalIntake.update({
        where: { id: intakeId },
        data: { matterId: matter.id },
      });
    }

    // M4: auto-instantiate a MatterWorkflow from the service's active
    // LegalProcedure. Best-effort: if it fails, the matter is still created
    // (the admin can manually create the workflow later via the API).
    let workflowId: string | null = null;
    if (serviceId) {
      workflowId = await instantiateWorkflowFromService(matter.id, serviceId);
    }

    // Create a matter-scoped conversation so the client + lawyer can message
    // each other immediately. Reuses the existing Conversation model —
    // hard constraint #3 (no duplicate messaging systems).
    if (lawyerId) {
      try {
        await prisma.conversation.create({
          data: {
            kind: "matter",
            clientUserId: session.id,
            lawyerId,
            matterId: matter.id,
          },
        });
      } catch (e) {
        // Non-fatal: the matter is created; the conversation can be created later.
        console.warn(
          `[matters.create] failed to create conversation for matter ${matter.id}:`,
          e instanceof Error ? e.message : String(e),
        );
      }
    }

    await audit("matter.created", "LegalMatter", matter.id, {
      actorId: session.id,
      intakeId,
      reasonCode: lawyerId ? "client_assigned_lawyer" : "matter_created_no_lawyer",
      before: { status: null, lawyerId: null },
      after: { status: matter.status, lawyerId: lawyerId ?? null },
    });

    return NextResponse.json({ matter: { id: matter.id, workflowId } }, { status: 201 });
  } catch (e) {
    return handleApiError("legal-matters.create", e);
  }
}
