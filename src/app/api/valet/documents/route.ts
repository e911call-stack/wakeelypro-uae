import { db } from '@/lib/db'
import { requireValetAccess } from '@/lib/valet-helpers'
import { z } from 'zod'
import { NextRequest, NextResponse } from 'next/server'

// Sprint 4 (audit H4): Zod input validation — title/content/docType are
// newly bounded (previously unbounded into the ValetDocument row).
const CreateSchema = z.object({
  templateId: z.string().max(100).optional(),
  caseId: z.string().max(100).optional(),
  fieldValues: z
    .record(
      z.string(),
      z.union([
        z.string().max(10000),
        z.array(z.string().max(10000)).max(20),
        z.number(),
        z.boolean(),
      ]),
    )
    .optional(),
  title: z.string().max(300).optional(),
  content: z.string().max(200000).optional(),
  docType: z.string().max(100).optional(),
})

export async function GET(req: NextRequest) {
  const access = await requireValetAccess()
  if (access instanceof NextResponse) return access
  const { workspaceId } = access

  try {
    const url = req.nextUrl
    const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1)
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit') || '20', 10) || 20))
    const status = url.searchParams.get('status')
    const caseId = url.searchParams.get('caseId')
    const riskLevel = url.searchParams.get('riskLevel')

    const where: Record<string, unknown> = { workspaceId }
    if (status) where.status = status
    if (caseId) where.caseId = caseId
    if (riskLevel) where.riskLevel = riskLevel

    const [documents, total] = await Promise.all([
      db.valetDocument.findMany({
        where,
        include: {
          case: { select: { id: true, internalNumber: true, clientName: true } },
          template: { select: { id: true, name: true, category: true } },
          _count: { select: { versions: true, comments: true, approvals: true } },
        },
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      db.valetDocument.count({ where }),
    ])

    return NextResponse.json({ documents, total, page, limit, totalPages: Math.ceil(total / limit) })
  } catch (error) {
    console.error('Documents list error:', error)
    return NextResponse.json({ error: 'فشل في تحميل المستندات' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const access = await requireValetAccess()
  if (access instanceof NextResponse) return access
  const { workspaceId, user, lawyerName } = access

  try {
    const parsed = CreateSchema.safeParse(await req.json().catch(() => ({})))
    if (!parsed.success) {
      return NextResponse.json({ error: 'بيانات غير صالحة', details: parsed.error.flatten() }, { status: 400 })
    }
    const { templateId, caseId, fieldValues, title, content: rawContent, docType: rawDocType } = parsed.data

    // Tenant check: a document may only be attached to a case in the caller's
    // own workspace. Without this, a caseId from another workspace would be
    // written and its client details returned in the response.
    if (caseId) {
      const ownCase = await db.valetCase.findFirst({
        where: { id: caseId, workspaceId },
        select: { id: true },
      })
      if (!ownCase) {
        return NextResponse.json({ error: 'القضية غير موجودة' }, { status: 404 })
      }
    }

    // ===== SERVER-SIDE VALIDATION =====
    const errors: string[] = []

    if (templateId) {
      // Template must be visible to this workspace (either workspace-owned or
      // workspaceId IS NULL i.e. a system/shared template).
      const template = await db.valetLegalTemplate.findFirst({
        where: {
          id: templateId,
          OR: [{ workspaceId }, { workspaceId: null }],
        },
        include: { fields: true },
      })
      if (!template) {
        return NextResponse.json({ error: 'النموذج غير موجود' }, { status: 404 })
      }

      // Validate required fields.
      if (template.fields) {
        for (const field of template.fields) {
          if (!field.isRequired) continue
          const val = fieldValues?.[field.id]
          const isEmpty = !val || (typeof val === 'string' && !val.trim()) ||
            (Array.isArray(val) && val.every((x: string) => !x.trim()))
          if (isEmpty) {
            errors.push(`الحقل "${field.label}" مطلوب`)
          }
        }
      }

      if (errors.length > 0) {
        return NextResponse.json({ error: 'بيانات ناقصة', validationErrors: errors }, { status: 400 })
      }

      // ===== Field substitution =====
      //
      // Templates store placeholders as `{{field_key}}` where field_key is the
      // TemplateField's `labelEn` (e.g. `plaintiff_name`), NOT the Arabic
      // label. The frontend may submit values keyed by either field.id OR by
      // field.labelEn — accept both so the form schema is resilient.
      const fieldKeyById = new Map<string, string>()
      const fieldLabelByKey = new Map<string, string>()
      if (template.fields) {
        for (const f of template.fields) {
          fieldKeyById.set(f.id, f.labelEn || f.label)
          fieldLabelByKey.set(f.labelEn || f.label, f.labelEn || f.label)
        }
      }

      // Normalise submitted values into a {key: value} record keyed by
      // the placeholder name (labelEn).
      const resolvedValues: Record<string, string> = {}
      if (fieldValues && typeof fieldValues === 'object') {
        for (const [rawKey, rawVal] of Object.entries(fieldValues)) {
          // Resolve key: either the field id → labelEn, or assume already key.
          const key = fieldKeyById.get(rawKey) ?? rawKey
          const value = Array.isArray(rawVal)
            ? rawVal.join('\n')
            : String(rawVal ?? '')
          resolvedValues[key] = value
        }
      }

      // Always inject the lawyer name into `lawyer_name` placeholders so
      // templates that include {{lawyer_name}} auto-populate without the
      // user typing it.
      if (!resolvedValues['lawyer_name']) {
        resolvedValues['lawyer_name'] = lawyerName
      }

      const replaceFields = (text: string, vals: Record<string, string>) => {
        let result = text
        for (const [key, val] of Object.entries(vals || {})) {
          const value = Array.isArray(val) ? val.join('\n') : String(val || '')
          result = result.replaceAll(`{{${key}}}`, value)
        }
        return result
      }

      const parts: string[] = []
      if (template.headerTemplate) parts.push(replaceFields(template.headerTemplate, resolvedValues))
      parts.push(replaceFields(template.bodyTemplate, resolvedValues))
      if (template.footerTemplate) parts.push(replaceFields(template.footerTemplate, resolvedValues))
      const content = parts.join('\n\n')

      const docType = template.category || rawDocType || 'مستند عام'
      const riskLevel = template.riskLevel

      await db.valetLegalTemplate.update({
        where: { id: templateId },
        data: { usageCount: { increment: 1 }, lastUsedAt: new Date() },
      })

      const document = await db.valetDocument.create({
        data: {
          caseId: caseId || null,
          templateId: templateId || null,
          workspaceId,
          title: title || 'مستند جديد',
          docType,
          content,
          riskLevel,
          status: 'مسودة',
          // IMPORTANT: copy the template's disclaimer into the document so the
          // generated PDF / printed copy carries the correct legal notice even
          // if the template is later edited or deleted. Falls back to the
          // document's default draft disclaimer.
          draftDisclaimer:
            template.disclaimer ||
            'مسودة للمراجعة القانونية – لا تصلح للتقديم قبل اعتماد المحامي',
          versions: {
            create: {
              version: 1,
              content,
              createdById: user.id,
              templateId: templateId || null,
            },
          },
        },
        include: {
          case: { select: { id: true, internalNumber: true, clientName: true } },
          template: { select: { name: true, category: true } },
        },
      })

      await db.valetAuditLog.create({
        data: {
          workspaceId,
          caseId: caseId || null,
          documentId: document.id,
          userId: user.id,
          userName: lawyerName,
          action: 'CREATE_DOCUMENT',
          entity: 'DOCUMENT',
          entityId: document.id,
          details: JSON.stringify({ title: document.title, templateId }),
        },
      })

      return NextResponse.json(document, { status: 201 })
    }

    // Non-template document (blank)
    const document = await db.valetDocument.create({
      data: {
        caseId: caseId || null,
        templateId: null,
        workspaceId,
        title: title || 'مستند جديد',
        docType: rawDocType || 'مستند عام',
        content: rawContent || '',
        riskLevel: 'منخفضة',
        status: 'مسودة',
        versions: {
          create: {
            version: 1,
            content: rawContent || '',
            createdById: user.id,
          },
        },
      },
      include: {
        case: { select: { id: true, internalNumber: true, clientName: true } },
        template: { select: { name: true, category: true } },
      },
    })

    await db.valetAuditLog.create({
      data: {
        workspaceId,
        caseId: caseId || null,
        documentId: document.id,
        userId: user.id,
        userName: lawyerName,
        action: 'CREATE_DOCUMENT',
        entity: 'DOCUMENT',
        entityId: document.id,
        details: JSON.stringify({ title: document.title, blank: true }),
      },
    })

    return NextResponse.json(document, { status: 201 })
  } catch (error) {
    console.error('Create document error:', error)
    return NextResponse.json({ error: 'فشل في إنشاء المستند' }, { status: 500 })
  }
}
