import { db } from '@/lib/db'
import { requireValetAccess } from '@/lib/valet-helpers'
import { validateTransition } from '@/lib/valet-status'
import { z } from 'zod'
import { NextRequest, NextResponse } from 'next/server'

// Sprint 4 (audit H4): Zod input validation
const Schema = z.object({
  comment: z.string().min(1).max(2000),
})

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireValetAccess()
  if (access instanceof NextResponse) return access
  const { workspaceId, user, lawyerName } = access

  try {
    const { id } = await params
    const parsed = Schema.safeParse(await req.json().catch(() => ({})))
    if (!parsed.success) {
      return NextResponse.json({ error: 'يجب إدخال ملاحظات التعديل' }, { status: 400 })
    }
    const { comment } = parsed.data

    const document = await db.valetDocument.findFirst({
      where: { id, workspaceId },
      select: { id: true, status: true, caseId: true, title: true, currentVersion: true },
    })
    if (!document) {
      return NextResponse.json({ error: 'المستند غير موجود' }, { status: 404 })
    }

    // Requesting changes sends the doc back to draft. This is allowed from
    // "بانتظار مراجعة" (and from any state whose transition map permits it).
    const transitionErr = validateTransition(document.status, 'مسودة')
    if (transitionErr) {
      return NextResponse.json({ error: transitionErr }, { status: 400 })
    }

    const updated = await db.valetDocument.update({
      where: { id },
      data: { status: 'مسودة' },
      include: { case: { select: { internalNumber: true, clientName: true } } },
    })

    await db.documentComment.create({
      data: {
        documentId: id,
        authorId: user.id,
        authorName: lawyerName,
        content: `📝 طلب تعديل: ${comment}`,
      },
    })

    await db.documentApproval.create({
      data: {
        documentId: id,
        action: 'request_changes',
        reviewerId: user.id,
        reviewerName: lawyerName,
        comment,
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
        action: 'REQUEST_CHANGES',
        entity: 'DOCUMENT',
        entityId: id,
        details: JSON.stringify({ title: document.title, comment }),
      },
    })

    return NextResponse.json(updated)
  } catch (error) {
    console.error('Request changes error:', error)
    return NextResponse.json({ error: 'فشل في طلب تعديل المستند' }, { status: 500 })
  }
}
