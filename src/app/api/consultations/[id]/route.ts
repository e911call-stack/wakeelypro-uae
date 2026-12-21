import { NextRequest, NextResponse } from "next/server";
import { verifySessionStrict } from "@/lib/session-server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";
import { MERCHANT_NAME } from "@/lib/payments/shared";

export const runtime = "nodejs";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await verifySessionStrict();
    if (!session) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const consultation = await prisma.consultation.findUnique({
      where: { id },
      include: {
        payment: { select: { status: true, paymentRef: true, amount: true, provider: true, invoiceUrl: true } },
      },
    });

    if (!consultation) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    // Only the owner, ASSIGNED lawyer, or admin can view.
    // Previously ANY lawyer could read any consultation by ID — IDOR that
    // exposed the user's confidential legal question + Payment payment refs.
    const isOwner = consultation.userId === session.id;
    const isAdmin = session.role === "ADMIN";
    let isAssignedLawyer = false;
    if (session.role === "LAWYER") {
      // Unverified lawyers can see nothing, even a consultation an admin assigned to them.
      const profile = await prisma.lawyerProfile.findUnique({
        where: { userId: session.id },
        select: { id: true, verified: true },
      });
      isAssignedLawyer = !!profile?.verified && consultation.lawyerId === profile.id;
    }
    if (!isOwner && !isAssignedLawyer && !isAdmin) {
      // 404 (not 403) — a 403 confirms the consultation exists, which lets a
      // caller enumerate other users' consultation IDs. 404 reveals nothing.
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    return NextResponse.json({
      id: consultation.id,
      analysisId: consultation.analysisId,
      userId: consultation.userId,
      lawyerId: consultation.lawyerId,
      status: consultation.status,
      question: consultation.question,
      // Only show attorneyNotes if completed
      attorneyNotes: consultation.status === "COMPLETED" ? consultation.attorneyNotes : undefined,
      roundNumber: consultation.roundNumber,
      payment: consultation.payment
        ? {
            status: consultation.payment.status,
            paymentRef: consultation.payment.paymentRef,
            amount: consultation.payment.amount,
            provider: consultation.payment.provider,
            checkoutUrl: consultation.payment.invoiceUrl,
          }
        : null,
      merchantName: MERCHANT_NAME,
      bankIban: process.env.PAYMENT_BANK_IBAN ?? null,
      createdAt: consultation.createdAt.toISOString(),
      completedAt: consultation.completedAt?.toISOString() ?? null,
    });
  } catch (e: unknown) {
    return handleApiError("consultation:get", e);
  }
}
