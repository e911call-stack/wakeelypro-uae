import { db } from '@/lib/db'
import { requireValetAccess } from '@/lib/valet-helpers'
import { validateTransition } from '@/lib/valet-status'
import { z } from 'zod'
import { NextRequest, NextResponse } from 'next/server'

// Sprint 4 (audit H4): Zod input validation
const Schema = z.object({
  comment: z.string().max(2000).optional(),
})

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireValetAccess()
  if (access instanceof NextResponse) return access
  const { workspaceId, user, lawyerName } = access

  try {
    const { id } = await params
    const parsed = Schema.safeParse(await req.json().catch(() => ({})))
    if (!parsed.success) {
      return NextResponse.json({ error: 'بيانات غير صالحة' }, { status: 400 })
    }
    const { comment } = parsed.data

    const document = await db.valetDocument.findFirst({
      where: { id, workspaceId },
      select: { id: true, status: true, caseId: true, title: true, currentVersion: true },
    })
    if (!document) {
      return NextResponse.json({ error: 'المستند غير موجود' }, { status: 404 })
    }

    // Server-side status transition check.
    const transitionErr = validateTransition(document.status, 'معتمد داخلياً')
    if (transitionErr) {
      return NextResponse.json({ error: transitionErr }, { status: 400 })
    }

    const updated = await db.valetDocument.update({
      where: { id },
      data: {
        status: 'معتمد داخلياً',
        approvedById: user.id,
        approvedAt: new Date(),
      },
      include: { case: { select: { internalNumber: true, clientName: true } } },
    })

    await db.documentApproval.create({
      data: {
        documentId: id,
        action: 'approve',
        reviewerId: user.id,
        reviewerName: lawyerName,
        comment: comment || null,
        version: document.currentVersion,
      },
    })

    await db.valetAuditLog.create({
      data: {
        workspaceId,
        caseId: document.caseId,
        documentId: id,
        userId: user.id,
        userName: lawyerName,
        action: 'APPROVE_DOCUMENT',
        entity: 'DOCUMENT',
        entityId: id,
        details: JSON.stringify({ title: document.title, version: document.currentVersion }),
      },
    })

    return NextResponse.json(updated)
  } catch (error) {
    console.error('Approve document error:', error)
    return NextResponse.json({ error: 'فشل في اعتماد المستند' }, { status: 500 })
  }
}
