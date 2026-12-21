import { db } from '@/lib/db'
import { requireValetAccess } from '@/lib/valet-helpers'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(req: NextRequest) {
  const access = await requireValetAccess()
  if (access instanceof NextResponse) return access
  const { workspaceId } = access

  try {
    const url = req.nextUrl
    const page = parseInt(url.searchParams.get('page') || '1')
    const limit = parseInt(url.searchParams.get('limit') || '30')
    const action = url.searchParams.get('action')
    const entity = url.searchParams.get('entity')
    const caseId = url.searchParams.get('caseId')

    const where: Record<string, unknown> = { workspaceId }
    if (action) where.action = action
    if (entity) where.entity = entity
    if (caseId) where.caseId = caseId

    const [logs, total] = await Promise.all([
      db.valetAuditLog.findMany({
        where,
        include: {
          case: { select: { id: true, internalNumber: true, clientName: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      db.valetAuditLog.count({ where }),
    ])

    return NextResponse.json({ logs, total, page, limit, totalPages: Math.ceil(total / limit) })
  } catch (error) {
    console.error('Audit logs error:', error)
    return NextResponse.json({ error: 'فشل في تحميل سجل التدقيق' }, { status: 500 })
  }
}
