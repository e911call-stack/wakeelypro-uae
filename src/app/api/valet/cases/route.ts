import { db } from '@/lib/db'
import { requireValetAccess } from '@/lib/valet-helpers'
import { enforceRateLimit } from '@/lib/rate-limit'
import { valetCaseCreateSchema, toDateOrNull } from '@/lib/valet-validation'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(req: NextRequest) {
  const access = await requireValetAccess()
  if (access instanceof NextResponse) return access
  const { workspaceId } = access

  try {
    const url = req.nextUrl
    const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1)
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit') || '20', 10) || 20))
    const status = url.searchParams.get('status')
    const caseType = url.searchParams.get('caseType')
    const riskLevel = url.searchParams.get('riskLevel')
    const q = url.searchParams.get('q')

    const where: Record<string, unknown> = { workspaceId }

    if (status) where.status = status
    if (caseType) where.caseType = caseType
    if (riskLevel) where.riskLevel = riskLevel
    if (q) {
      where.OR = [
        { clientName: { contains: q } },
        { opponents: { contains: q } },
        { subject: { contains: q } },
        { internalNumber: { contains: q } },
        { courtCaseNumber: { contains: q } },
      ]
    }

    const [cases, total] = await Promise.all([
      db.valetCase.findMany({
        where,
        include: {
          parties: { select: { id: true, name: true, role: true, type: true } },
          _count: { select: { documents: true, hearings: true, tasks: true, deadlines: true } },
        },
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      db.valetCase.count({ where }),
    ])

    return NextResponse.json({ cases, total, page, limit, totalPages: Math.ceil(total / limit) })
  } catch (error) {
    console.error('Cases list error:', error)
    return NextResponse.json({ error: 'فشل في تحميل القضايا' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const access = await requireValetAccess()
  if (access instanceof NextResponse) return access
  const { workspaceId, user, lawyerName } = access

  try {
    // Rate limit + strict Zod whitelist — prevents mass assignment
    // (a crafted body could previously set arbitrary columns).
    const denied = await enforceRateLimit(req, { bucket: 'valet-case-create', identity: user.id, perMinute: 20, perHour: 100 })
    if (denied) return denied

    const parsed = valetCaseCreateSchema.safeParse(await req.json())
    if (!parsed.success) {
      return NextResponse.json({ error: 'بيانات غير صالحة', details: parsed.error.flatten() }, { status: 400 })
    }
    const data = parsed.data
    const { parties, ...caseData } = data

    const newCase = await db.valetCase.create({
      data: {
        ...caseData,
        poaDate: toDateOrNull(caseData.poaDate),
        nextHearingDate: toDateOrNull(caseData.nextHearingDate),
        legalDeadline: toDateOrNull(caseData.legalDeadline),
        workspaceId,
        parties: parties
          ? {
              create: parties.map((p) => ({
                name: p.name,
                role: p.role,
                type: p.type || null,
                idNumber: p.idNumber || null,
                contact: p.contact || null,
                notes: p.notes || null,
              })),
            }
          : undefined,
      },
      include: { parties: true },
    })

    await db.valetAuditLog.create({
      data: {
        workspaceId,
        caseId: newCase.id,
        userId: user.id,
        userName: lawyerName,
        action: 'CREATE_CASE',
        entity: 'CASE',
        entityId: newCase.id,
        details: JSON.stringify({ internalNumber: newCase.internalNumber, clientName: newCase.clientName }),
      },
    })

    return NextResponse.json(newCase, { status: 201 })
  } catch (error) {
    console.error('Create case error:', error)
    return NextResponse.json({ error: 'فشل في إنشاء القضية' }, { status: 500 })
  }
}
