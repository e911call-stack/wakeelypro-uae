import { NextResponse } from "next/server";
import { z } from "zod";
import { verifySessionStrict } from "@/lib/session-server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";
import { checkRateLimitAsync } from "@/lib/rate-limit";
import { notify } from "@/lib/notifications";

export const runtime = "nodejs";

const BLOCKED_STATUSES = ["under_review", "approved", "signed"];

// Sprint 4 (audit H4): Zod input validation — message is newly bounded
// (it previously went unbounded into the Lead.message column).
const Schema = z.object({
  lawyerId: z.string().min(1).max(100),
  message: z.string().max(2000).optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await verifySessionStrict();
    if (!session) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    // Rate limit: 3/min, 15/hour. Sprint 5: async limiter (shared across
    // instances); in_memory on backend outage.
    const rl = await checkRateLimitAsync(`share_contract:${session.id}`, {
      perMinute: 3,
      perHour: 15,
    }, { onBackendError: "in_memory" });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "rate_limited", retryAfter: rl.retryAfter },
        { status: 429 },
      );
    }

    const { id } = await params;

    const parsed = Schema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json(
        { error: "lawyer_id_required" },
        { status: 400 },
      );
    }
    const { lawyerId, message } = parsed.data;

    // Fetch contract with ownership check
    const contract = await prisma.generatedContract.findUnique({
      where: { id },
      include: {
        template: { select: { nameAr: true, nameEn: true } },
      },
    });

    if (!contract || contract.userId !== session.id) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    if (BLOCKED_STATUSES.includes(contract.status)) {
      return NextResponse.json(
        { error: "invalid_status", current: contract.status },
        { status: 400 },
      );
    }

    // Validate lawyer
    const lawyer = await prisma.lawyerProfile.findUnique({
      where: { id: lawyerId },
      select: { id: true, userId: true, user: { select: { name: true } } },
    });

    if (!lawyer) {
      return NextResponse.json(
        { error: "lawyer_not_found" },
        { status: 400 },
      );
    }

    // Build the lead message
    const templateName = contract.template.nameAr || contract.template.nameEn;
    const leadMessage =
      (message ? message + "\n\n" : "") +
      `طلب مراجعة عقد: ${templateName} (${contract.contractNumber})`;

    // Update contract status
    await prisma.generatedContract.update({
      where: { id },
      data: {
        status: "under_review",
        reviewedByUserId: lawyer.userId,
      },
    });

    // Create lead
    const lead = await prisma.lead.create({
      data: {
        userId: session.id,
        lawyerId: lawyer.id,
        documentType: "general",
        message: leadMessage,
        status: "PENDING",
      },
    });

    // Notify user
    await notify({
      userId: session.id,
      kind: "contract_review_requested",
      title: "تم إرسال العقد للمراجعة / Contract sent for review",
      link: `/dashboard/contracts/${id}`,
    });

    // Notify lawyer
    await notify({
      userId: lawyer.userId,
      kind: "new_lead",
      title: "طلب مراجعة عقد جديد / New contract review request",
      link: `/dashboard/contracts/${id}`,
      metadata: { contractId: id, contractNumber: contract.contractNumber },
    });

    return NextResponse.json({
      ok: true,
      leadId: lead.id,
      contractId: id,
    });
  } catch (e: unknown) {
    return handleApiError("user:contracts:share", e);
  }
}
