import { db } from '@/lib/db'
import { requireValetAccess } from '@/lib/valet-helpers'
import { z } from 'zod'
import { NextRequest, NextResponse } from 'next/server'

// Sprint 4 (audit H4): Zod input validation — export format is enumerated
// (it previously flowed unvalidated into ExportJob.format).
const Schema = z.object({
  format: z.enum(['PDF', 'DOCX', 'HTML']).default('PDF'),
})

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireValetAccess()
  if (access instanceof NextResponse) return access
  const { workspaceId, user, lawyerName } = access

  try {
    const { id } = await params
    const parsed = Schema.safeParse(await req.json().catch(() => ({})))
    if (!parsed.success) {
      return NextResponse.json({ error: 'بيانات غير صالحة' }, { status: 400 })
    }
    const { format } = parsed.data

    const document = await db.valetDocument.findFirst({
      where: { id, workspaceId },
      include: {
        case: { select: { internalNumber: true, clientName: true, courtName: true, courtCaseNumber: true } },
        template: { select: { name: true, category: true, disclaimer: true } },
      },
    })
    if (!document) {
      return NextResponse.json({ error: 'المستند غير موجود' }, { status: 404 })
    }

    // Only allow export of approved or ready documents.
    if (!['معتمد داخلياً', 'جاهز للتصدير'].includes(document.status)) {
      return NextResponse.json({
        error: 'لا يمكن تصدير مستند غير معتمد',
        currentStatus: document.status,
      }, { status: 400 })
    }

    // Export is a composite action that may legally move the document from
    // either "معتمد داخلياً" or "جاهز للتصدير" straight to "تم تصديره".
    // We rely on the source-state allowlist above rather than the strict
    // ALLOWED_TRANSITIONS map, because export represents a publish-style
    // action and the manual workflow gate (جاهز للتصدير) is optional.
    const now = new Date()

    const exportJob = await db.exportJob.create({
      data: {
        documentId: id,
        caseId: document.caseId,
        workspaceId: document.workspaceId,
        format,
        status: 'مكتمل',
        createdById: user.id,
        completedAt: now,
        // Store content so client can generate the actual PDF
        options: JSON.stringify({
          pdfGenerated: true,
          content: document.content,
          title: document.title,
          templateName: document.template?.name,
          disclaimer: document.template?.disclaimer || document.draftDisclaimer,
          status: document.status,
        }),
      },
    })

    const updated = await db.valetDocument.update({
      where: { id },
      data: {
        status: 'تم تصديره',
        exportedAt: now,
        exportedFormat: format,
      },
      include: { case: { select: { internalNumber: true, clientName: true } } },
    })

    await db.valetAuditLog.create({
      data: {
        workspaceId,
        caseId: document.caseId,
        documentId: id,
        userId: user.id,
        userName: lawyerName,
        action: 'EXPORT_DOCUMENT',
        entity: 'DOCUMENT',
        entityId: id,
        details: JSON.stringify({
          title: document.title,
          format,
          exportJobId: exportJob.id,
          pdfGenerated: true,
        }),
      },
    })

    // Return the content and metadata so the client can generate the actual PDF
    return NextResponse.json({
      document: updated,
      exportJob,
      // PDF generation payload for client-side use
      pdfData: {
        content: document.content || '',
        title: document.title,
        templateName: document.template?.name,
        disclaimer: document.template?.disclaimer || document.draftDisclaimer,
        status: document.status,
        caseInfo: document.case ? {
          internalNumber: document.case.internalNumber,
          clientName: document.case.clientName,
          courtName: document.case.courtName,
          courtCaseNumber: document.case.courtCaseNumber,
        } : undefined,
        filename: `${document.title}.pdf`,
      },
    })
  } catch (error) {
    console.error('Export document error:', error)
    return NextResponse.json({ error: 'فشل في تصدير المستند' }, { status: 500 })
  }
}
