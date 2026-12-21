import { db } from '@/lib/db'
import { requireValetAccess } from '@/lib/valet-helpers'
import { NextResponse } from 'next/server'

/** Safely run a DB query — returns fallback on error instead of blowing up the whole response */
async function safe<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try { return await fn() }
  catch (e) { console.error('Dashboard query error:', e); return fallback }
}

export async function GET() {
  const access = await requireValetAccess()
  if (access instanceof NextResponse) return access
  const { workspaceId } = access

  try {
    const now = new Date()
    const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)
    const in14Days = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000)

    const [openCases, pendingReview, upcomingHearings, urgentDeadlines, highRiskCases, recentDocuments, recentExports, overdueTasks, totalDocuments] =
      await Promise.all([
        safe(() => db.valetCase.count({ where: { workspaceId, status: { notIn: ['مغلقة', 'مؤرشفة'] } } }), 0),
        safe(() => db.valetDocument.count({ where: { workspaceId, status: 'بانتظار مراجعة' } }), 0),
        safe(() => db.hearing.findMany({
          where: {
            date: { gte: now, lte: in30Days },
            status: 'مجدولة',
            case: { workspaceId },
          },
          include: { case: { select: { id: true, internalNumber: true, clientName: true, subject: true } } },
          orderBy: { date: 'asc' }, take: 10,
        }), []),
        safe(() => db.deadline.findMany({
          where: {
            isUrgent: true, completed: false, dueDate: { gte: now, lte: in14Days },
            case: { workspaceId },
          },
          include: { case: { select: { id: true, internalNumber: true, clientName: true } } },
          orderBy: { dueDate: 'asc' }, take: 10,
        }), []),
        safe(() => db.valetCase.findMany({
          where: {
            workspaceId,
            riskLevel: { in: ['عالية', 'عاجلة'] },
            status: { notIn: ['مغلقة', 'مؤرشفة'] },
          },
          select: { id: true, internalNumber: true, clientName: true, subject: true, riskLevel: true, status: true, caseType: true, nextHearingDate: true },
          orderBy: { updatedAt: 'desc' }, take: 10,
        }), []),
        safe(() => db.valetDocument.findMany({
          where: { workspaceId },
          orderBy: { updatedAt: 'desc' }, take: 5,
          include: {
            case: { select: { id: true, internalNumber: true, clientName: true } },
            template: { select: { name: true } },
          },
        }), []),
        safe(() => db.exportJob.findMany({
          where: { workspaceId, status: 'مكتمل' },
          orderBy: { createdAt: 'desc' }, take: 10,
        }), []),
        safe(() => db.valetTask.findMany({
          where: { completed: false, dueDate: { lt: now }, case: { workspaceId } },
          include: { case: { select: { id: true, internalNumber: true, clientName: true } } },
          orderBy: { dueDate: 'asc' }, take: 10,
        }), []),
        safe(() => db.valetDocument.count({ where: { workspaceId } }), 0),
      ])

    return NextResponse.json({
      openCases,
      pendingReview,
      upcomingHearings,
      urgentDeadlines,
      highRiskCases,
      recentDocuments,
      recentExports,
      overdueTasks,
      totalDocuments,
      lawyerName: access.lawyerName,
    })
  } catch (error) {
    console.error('Dashboard error:', error)
    // Return a valid empty dashboard instead of 500 so the UI always renders
    return NextResponse.json({
      openCases: 0, pendingReview: 0, upcomingHearings: [],
      urgentDeadlines: [], highRiskCases: [], recentDocuments: [],
      recentExports: [], overdueTasks: [], totalDocuments: 0,
      lawyerName: access.lawyerName,
    })
  }
}
