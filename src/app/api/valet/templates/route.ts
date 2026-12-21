import { db } from '@/lib/db'
import { requireValetAccess } from '@/lib/valet-helpers'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(req: NextRequest) {
  const access = await requireValetAccess()
  if (access instanceof NextResponse) return access
  const { workspaceId } = access

  try {
    const url = req.nextUrl
    const category = url.searchParams.get('category')
    const riskLevel = url.searchParams.get('riskLevel')

    // A template is visible to a workspace if it is owned by that workspace
    // OR if it is a system/shared template (workspaceId IS NULL).
    const workspaceClause = { OR: [{ workspaceId }, { workspaceId: null }] }

    const where: Record<string, unknown> = {
      status: 'منشور',
      ...workspaceClause,
    }
    if (category && category !== 'الكل') where.category = category
    if (riskLevel) where.riskLevel = riskLevel

    const templates = await db.valetLegalTemplate.findMany({
      where,
      include: {
        _count: { select: { fields: true, documents: true } },
      },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    })

    return NextResponse.json(templates)
  } catch (error) {
    console.error('Templates list error:', error)
    return NextResponse.json({ error: 'فشل في تحميل النماذج' }, { status: 500 })
  }
}
