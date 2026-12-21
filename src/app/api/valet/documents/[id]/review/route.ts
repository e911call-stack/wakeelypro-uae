import { db } from '@/lib/db'
import { requireValetAccess } from '@/lib/valet-helpers'
import { validateTransition } from '@/lib/valet-status'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireValetAccess()
  if (access instanceof NextResponse) return access
  const { workspaceId, user, lawyerName } = access

  try {
    const { id } = await params

    const document = await db.valetDocument.findFirst({
      where: { id, workspaceId },
      select: { id: true, status: true, caseId: true, title: true },
    })
    if (!document) {
      return NextResponse.json({ error: 'المستند غير موجود' }, { status: 404 })
    }

    // Submit-for-review moves a draft (or "بانتظار معلومات") into review.
    const transitionErr = validateTransition(document.status, 'بانتظار مراجعة')
    if (transitionErr) {
      return NextResponse.json({ error: transitionErr }, { status: 400 })
    }

    const updated = await db.valetDocument.update({
      where: { id },
      data: { status: 'بانتظار مراجعة' },
      include: { case: { select: { internalNumber: true, clientName: true } } },
    })

    await db.valetAuditLog.create({
      data: {
        workspaceId,
        caseId: document.caseId,
        documentId: id,
        userId: user.id,
        userName: lawyerName,
        action: 'SUBMIT_FOR_REVIEW',
        entity: 'DOCUMENT',
        entityId: id,
        details: JSON.stringify({ title: document.title, previousStatus: document.status }),
      },
    })

    return NextResponse.json(updated)
  } catch (error) {
    console.error('Review submit error:', error)
    return NextResponse.json({ error: 'فشل في تقديم المستند للمراجعة' }, { status: 500 })
  }
}
