import { db } from '@/lib/db'
import { requireValetAccess } from '@/lib/valet-helpers'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(req: NextRequest) {
  const access = await requireValetAccess()
  if (access instanceof NextResponse) return access
  const { workspaceId } = access

  try {
    const url = req.nextUrl
    const q = url.searchParams.get('q') || ''
    const type = url.searchParams.get('type')
    const dateFrom = url.searchParams.get('date_from')
    const dateTo = url.searchParams.get('date_to')

    if (!q.trim()) {
      return NextResponse.json({ cases: [], documents: [], templates: [] })
    }

    const dateFilter: Record<string, unknown> = {}
    if (dateFrom) dateFilter.gte = new Date(dateFrom)
    if (dateTo) dateFilter.lte = new Date(dateTo)

    const results: Record<string, unknown> = {}

    if (!type || type === 'case') {
      const caseWhere: Record<string, unknown> = {
        workspaceId,
        OR: [
          { clientName: { contains: q } },
          { opponents: { contains: q } },
          { subject: { contains: q } },
          { internalNumber: { contains: q } },
          { courtCaseNumber: { contains: q } },
        ],
      }
      if (dateFrom || dateTo) caseWhere.createdAt = dateFilter
      results.cases = await db.valetCase.findMany({
        where: caseWhere,
        select: { id: true, internalNumber: true, clientName: true, subject: true, status: true, caseType: true, riskLevel: true, createdAt: true },
        take: 20,
        orderBy: { updatedAt: 'desc' },
      })
    }

    if (!type || type === 'document') {
      const docWhere: Record<string, unknown> = {
        workspaceId,
        OR: [{ title: { contains: q } }, { content: { contains: q } }],
      }
      if (dateFrom || dateTo) docWhere.createdAt = dateFilter
      results.documents = await db.valetDocument.findMany({
        where: docWhere,
        select: {
          id: true, title: true, status: true, riskLevel: true, createdAt: true,
          case: { select: { id: true, internalNumber: true, clientName: true } },
          template: { select: { name: true } },
        },
        take: 20,
        orderBy: { updatedAt: 'desc' },
      })
    }

    if (!type || type === 'template') {
      // Templates: visible if owned by this workspace OR shared (null workspace).
      results.templates = await db.valetLegalTemplate.findMany({
        where: {
          OR: [{ workspaceId }, { workspaceId: null }],
          AND: {
            OR: [{ name: { contains: q } }, { description: { contains: q } }, { category: { contains: q } }],
          },
          status: 'منشور',
        },
        select: { id: true, name: true, description: true, category: true, riskLevel: true, _count: { select: { fields: true } } },
        take: 20,
        orderBy: { name: 'asc' },
      })
    }

    return NextResponse.json(results)
  } catch (error) {
    console.error('Search error:', error)
    return NextResponse.json({ error: 'فشل في البحث' }, { status: 500 })
  }
}
