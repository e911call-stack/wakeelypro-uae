import { db } from '@/lib/db'
import { requireValetAccess } from '@/lib/valet-helpers'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireValetAccess()
  if (access instanceof NextResponse) return access
  const { workspaceId } = access

  try {
    const { id } = await params
    // Template must be visible to this workspace (owned OR shared/null).
    const template = await db.valetLegalTemplate.findFirst({
      where: {
        id,
        OR: [{ workspaceId }, { workspaceId: null }],
      },
      include: {
        fields: { orderBy: { sortOrder: 'asc' } },
        _count: { select: { documents: true } },
      },
    })

    if (!template) {
      return NextResponse.json({ error: 'النموذج غير موجود' }, { status: 404 })
    }

    return NextResponse.json(template)
  } catch (error) {
    console.error('Template detail error:', error)
    return NextResponse.json({ error: 'فشل في تحميل النموذج' }, { status: 500 })
  }
}
