import { db } from '@/lib/db'
import { requireValetAccess } from '@/lib/valet-helpers'
import { validateTransition } from '@/lib/valet-status'
import { z } from 'zod'
import { NextRequest, NextResponse } from 'next/server'

// Sprint 4 (audit H4): Zod input validation — every updatable field is
// bounded (content cap is new; it previously went unbounded into a new
// DocumentVersion row on every save).
const PatchSchema = z.object({
  content: z.string().max(200000).optional(),
  status: z.string().max(100).optional(),
  title: z.string().max(300).optional(),
  riskLevel: z.string().max(100).optional(),
  confidentiality: z.string().max(100).optional(),
  keywords: z.string().max(1000).optional(),
  docType: z.string().max(100).optional(),
})

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireValetAccess()
  if (access instanceof NextResponse) return access
  const { workspaceId } = access

  try {
    const { id } = await params
    const document = await db.valetDocument.findFirst({
      where: { id, workspaceId },
      include: {
        case: { select: { id: true, internalNumber: true, clientName: true, courtName: true, courtCaseNumber: true } },
        template: { select: { id: true, name: true, category: true, disclaimer: true } },
        versions: { orderBy: { version: 'desc' } },
        comments: { orderBy: { createdAt: 'desc' } },
        approvals: { orderBy: { createdAt: 'desc' } },
      },
    })

    if (!document) {
      return NextResponse.json({ error: 'المستند غير موجود' }, { status: 404 })
    }

    return NextResponse.json(document)
  } catch (error) {
    console.error('Document detail error:', error)
    return NextResponse.json({ error: 'فشل في تحميل المستند' }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireValetAccess()
  if (access instanceof NextResponse) return access
  const { workspaceId, user, lawyerName } = access

  try {
    const { id } = await params
    const parsed = PatchSchema.safeParse(await req.json().catch(() => ({})))
    if (!parsed.success) {
      return NextResponse.json({ error: 'بيانات غير صالحة', details: parsed.error.flatten() }, { status: 400 })
    }
    const { content, status, title, riskLevel, confidentiality, keywords, docType } = parsed.data

    // Strict field whitelist (was: spread `...rest` into Prisma update —
    // mass-assignment hole allowing id/createdAt/currentVersion overrides).
    const updateData: Record<string, unknown> = {}
    if (typeof title === 'string' && title.trim()) updateData.title = title.slice(0, 300)
    if (typeof docType === 'string') updateData.docType = docType.slice(0, 100)
    if (typeof riskLevel === 'string') updateData.riskLevel = riskLevel.slice(0, 100)
    if (typeof confidentiality === 'string') updateData.confidentiality = confidentiality.slice(0, 100)
    if (typeof keywords === 'string') updateData.keywords = keywords.slice(0, 1000)

    const existing = await db.valetDocument.findFirst({
      where: { id, workspaceId },
      select: { id: true, content: true, currentVersion: true, status: true, templateId: true, caseId: true, title: true },
    })
    if (!existing) {
      return NextResponse.json({ error: 'المستند غير موجود' }, { status: 404 })
    }

    // Validate status transition (if the client tried to change it).
    if (typeof status === 'string' && status && status !== existing.status) {
      const err = validateTransition(existing.status, status)
      if (err) {
        return NextResponse.json({ error: err }, { status: 400 })
      }
      updateData.status = status
    }

    if (typeof content === 'string' && content && content !== existing.content) {
      const newVersion = existing.currentVersion + 1
      updateData.currentVersion = newVersion
      updateData.content = content

      await db.documentVersion.create({
        data: {
          documentId: id,
          version: newVersion,
          content,
          createdById: user.id,
          templateId: existing.templateId,
        },
      })
    }

    const updated = await db.valetDocument.update({
      where: { id },
      data: updateData,
      include: {
        case: { select: { internalNumber: true, clientName: true } },
        template: { select: { name: true } },
      },
    })

    await db.valetAuditLog.create({
      data: {
        workspaceId,
        caseId: existing.caseId,
        documentId: id,
        userId: user.id,
        userName: lawyerName,
        action: content ? 'UPDATE_DOCUMENT' : 'UPDATE_DOCUMENT_STATUS',
        entity: 'DOCUMENT',
        entityId: id,
        details: JSON.stringify({ title: updated.title, newStatus: status, contentChanged: !!content }),
      },
    })

    return NextResponse.json(updated)
  } catch (error) {
    console.error('Update document error:', error)
    return NextResponse.json({ error: 'فشل في تحديث المستند' }, { status: 500 })
  }
}
