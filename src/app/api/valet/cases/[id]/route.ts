import {db} from '@/lib/db'
import {requireValetAccess} from '@/lib/valet-helpers'
import {valetCaseUpdateSchema, toDateOrNull} from '@/lib/valet-validation'
import {NextRequest, NextResponse} from 'next/server'

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireValetAccess()
  if (access instanceof NextResponse) return access
  const { workspaceId } = access

  try {
    const { id } = await params
    const legalCase = await db.valetCase.findFirst({
      where: { id, workspaceId },
      include: {
        parties: { orderBy: { id: 'asc' } },
        documents: {
          where: { workspaceId },
          orderBy: { updatedAt: 'desc' },
          include: { template: { select: { name: true } } },
        },
        hearings: { orderBy: { date: 'asc' } },
        deadlines: { orderBy: { dueDate: 'asc' } },
        tasks: { orderBy: { createdAt: 'desc' } },
        attachments: { orderBy: { createdAt: 'desc' } },
        _count: { select: { documents: true, hearings: true } },
      },
    })

    if (!legalCase) {
      return NextResponse.json({ error: 'القضية غير موجودة' }, { status: 404 })
    }

    return NextResponse.json(legalCase)
  } catch (error) {
    console.error('Case detail error:', error)
    return NextResponse.json({ error: 'فشل في تحميل بيانات القضية' }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireValetAccess()
  if (access instanceof NextResponse) return access
  const { workspaceId, user, lawyerName } = access

  try {
    const { id } = await params

    // Strict Zod whitelist — prevents mass assignment (the previous
    // implementation passed the raw body straight into Prisma update()).
    const parsed = valetCaseUpdateSchema.safeParse(await req.json())
    if (!parsed.success) {
      return NextResponse.json({ error: 'بيانات غير صالحة', details: parsed.error.flatten() }, { status: 400 })
    }
    const body = {
      ...parsed.data,
      poaDate: toDateOrNull(parsed.data.poaDate),
      nextHearingDate: toDateOrNull(parsed.data.nextHearingDate),
      legalDeadline: toDateOrNull(parsed.data.legalDeadline),
    }

    // Confirm ownership before mutating.
    const existing = await db.valetCase.findFirst({
      where: { id, workspaceId },
      select: { id: true, internalNumber: true },
    })
    if (!existing) {
      return NextResponse.json({ error: 'القضية غير موجودة' }, { status: 404 })
    }

    const updated = await db.valetCase.update({
      where: { id },
      data: body,
      include: { parties: true },
    })

    await db.valetAuditLog.create({
      data: {
        workspaceId,
        caseId: id,
        userId: user.id,
        userName: lawyerName,
        action: 'UPDATE_CASE',
        entity: 'CASE',
        entityId: id,
        details: JSON.stringify(Object.keys(body)),
      },
    })

    return NextResponse.json(updated)
  } catch (error) {
    console.error('Update case error:', error)
    return NextResponse.json({ error: 'فشل في تحديث القضية' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireValetAccess()
  if (access instanceof NextResponse) return access
  const { workspaceId, user, lawyerName } = access

  try {
    const { id } = await params

    const existing = await db.valetCase.findFirst({
      where: { id, workspaceId },
      select: { id: true, internalNumber: true },
    })
    if (!existing) {
      return NextResponse.json({ error: 'القضية غير موجودة' }, { status: 404 })
    }

    const archived = await db.valetCase.update({
      where: { id },
      data: { status: 'مؤرشفة' },
    })

    await db.valetAuditLog.create({
      data: {
        workspaceId,
        caseId: id,
        userId: user.id,
        userName: lawyerName,
        action: 'ARCHIVE_CASE',
        entity: 'CASE',
        entityId: id,
        details: JSON.stringify({ internalNumber: archived.internalNumber }),
      },
    })

    return NextResponse.json(archived)
  } catch (error) {
    console.error('Archive case error:', error)
    return NextResponse.json({ error: 'فشل في أرشفة القضية' }, { status: 500 })
  }
}
