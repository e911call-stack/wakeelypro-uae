import { db } from '@/lib/db'
import { requireValetAccess } from '@/lib/valet-helpers'
import { NextResponse } from 'next/server'

/**
 * Seed the default legal-template library for the current workspace.
 *
 * Security: only callable by an authenticated user, and only in development
 * mode OR by an ADMIN. Production lawyers should not be able to bulk-seed
 * templates into their workspace via this endpoint.
 */
export async function POST() {
  // ----- Auth gate -----
  const access = await requireValetAccess()
  if (access instanceof NextResponse) return access
  const { workspaceId, user } = access

  // ----- Authorization gate -----
  const isDev = process.env.NODE_ENV !== 'production'
  const isAdmin = user.role === 'ADMIN'
  if (!isDev && !isAdmin) {
    return NextResponse.json(
      { error: 'هذا الإجراء متاح فقط في بيئة التطوير أو للمشرفين' },
      { status: 403 },
    )
  }

  try {
    // Templates are workspace-scoped so each tenant gets their own copy.
    const existing = await db.valetLegalTemplate.count({
      where: { workspaceId },
    })
    if (existing > 0) {
      return NextResponse.json({ message: 'توجد نماذج بالفعل', count: existing })
    }

    const COURTS = JSON.stringify(['بداية','استئناف','تمييز'])
    const EMIRATES_7 = JSON.stringify(['أبوظبي','دبي','الشارقة','عجمان','الفجيرة','رأس الخيمة','أم القيوين'])

    // IMPORTANT: the `defaultValue` for `lawyer_name` is intentionally left
    // empty here — the document-creation API auto-populates {{lawyer_name}}
    // from the authenticated session, so we never hard-code a person's name
    // into a template that other users might inherit.
    const LAWYER_DEFAULT = ''

    const templates = [
      {
        name: 'لائحة دعوى حقوقية',
        nameEn: 'Civil Lawsuit Pleading',
        description: 'لائحة دعوى حقوقية شاملة تتضمن بيانات المدعي والمدعى عليه والمطالبات',
        category: 'المرافعات الحقوقية',
        riskLevel: 'متوسطة',
        status: 'منشور',
        headerTemplate: 'بسم الله الرحمن الرحيم\n{{court_name}}\n{{court_level}}\n{{emirate}}',
        bodyTemplate: 'الموضوع: {{subject}}\n\nأنا المحامي {{lawyer_name}} بموجب التوكيل رقم {{poa_number}} المؤرخ في {{poa_date}}، أقيم هذه الدعوى نيابة عن موكلي {{plaintiff_name}} بموجب هوية رقم {{plaintiff_id}}، ضد المدعى عليه {{defendant_name}}، وذلك بالمطالبة الآتية:\n\n{{claim_details}}\n\nالمبلغ المطالب به: {{claim_amount}} درهم\n\nأضع بين يدي المحكمة المستندات التالية:\n{{evidence_list}}',
        footerTemplate: 'المحامي: {{lawyer_name}}\nالتاريخ: {{date}}\nالتوقيع: ..................',
        disclaimer: 'هذا النموذج مرجعي فقط ويجب مراجعته من قبل محامي مختص قبل التقديم',
        fields: [
          { label: 'اسم المحكمة', labelEn: 'court_name', fieldType: 'court', placeholder: 'مثال: محكمة بداية حقوق دبي', isRequired: true, sortOrder: 1 },
          { label: 'درجة المحكمة', labelEn: 'court_level', fieldType: 'select', options: COURTS, placeholder: 'اختر درجة المحكمة', isRequired: true, sortOrder: 2 },
          { label: 'الإمارة', labelEn: 'emirate', fieldType: 'select', options: EMIRATES_7, isRequired: true, sortOrder: 3 },
          { label: 'اسم المدعي', labelEn: 'plaintiff_name', fieldType: 'party', placeholder: 'اختر المدعي', isRequired: true, sortOrder: 4 },
          { label: 'رقم هوية المدعي', labelEn: 'plaintiff_id', fieldType: 'text', placeholder: 'رقم الهوية الوطنية', isRequired: true, sortOrder: 5 },
          { label: 'اسم المدعى عليه', labelEn: 'defendant_name', fieldType: 'party', placeholder: 'اختر المدعى عليه', isRequired: true, sortOrder: 6 },
          { label: 'الموضوع', labelEn: 'subject', fieldType: 'textarea', placeholder: 'وصف موضوع الدعوى', isRequired: true, sortOrder: 7 },
          { label: 'تفاصيل المطالبة', labelEn: 'claim_details', fieldType: 'textarea', placeholder: 'شرح تفصيلي للمطالبة', isRequired: true, sortOrder: 8 },
          { label: 'المبلغ المطالب به', labelEn: 'claim_amount', fieldType: 'currency', placeholder: '0.00', isRequired: true, sortOrder: 9 },
          { label: 'رقم التوكيل', labelEn: 'poa_number', fieldType: 'text', placeholder: 'رقم التوكيل', isRequired: false, sortOrder: 10 },
          { label: 'تاريخ التوكيل', labelEn: 'poa_date', fieldType: 'date', isRequired: false, sortOrder: 11 },
          { label: 'اسم المحامي', labelEn: 'lawyer_name', fieldType: 'lawyer', placeholder: 'د. ..................', isRequired: true, sortOrder: 12, defaultValue: LAWYER_DEFAULT },
          { label: 'التاريخ', labelEn: 'date', fieldType: 'date', isRequired: true, sortOrder: 13 },
          { label: 'البينات', labelEn: 'evidence_list', fieldType: 'evidence_list', placeholder: 'أدخل البينات', isRequired: false, sortOrder: 14 },
        ],
      },
      {
        name: 'طلب قضائي - تقديم بينات',
        nameEn: 'Motion to Submit Evidence',
        description: 'طلب لتقديم بينات ومستندات داعمة للدعوى',
        category: 'الطلبات القضائية',
        riskLevel: 'منخفضة',
        status: 'منشور',
        headerTemplate: 'بسم الله الرحمن الرحيم\n{{court_name}}\nرقم الدعوى: {{case_number}}\n{{emirate}}',
        bodyTemplate: 'الموضوع: طلب تقديم بينات\n\nأنا المحامي {{lawyer_name}} نيابة عن موكلي {{client_name}}، أقدم هذا الطلب الكريم لتقديم البينات التالية:\n\n{{evidence_list}}\n\nأرجو من المحكمة الموقرة قبول هذا الطلب والتأذن بتقديم البينات المذكورة أعلاه.',
        footerTemplate: 'المحامي: {{lawyer_name}}\nالتاريخ: {{date}}',
        fields: [
          { label: 'اسم المحكمة', labelEn: 'court_name', fieldType: 'court', placeholder: 'مثال: محكمة بداية حقوق دبي', isRequired: true, sortOrder: 1 },
          { label: 'رقم الدعوى', labelEn: 'case_number', fieldType: 'text', placeholder: 'رقم الدعوى', isRequired: true, sortOrder: 2 },
          { label: 'الإمارة', labelEn: 'emirate', fieldType: 'select', options: EMIRATES_7, isRequired: false, sortOrder: 3 },
          { label: 'اسم الموكل', labelEn: 'client_name', fieldType: 'text', placeholder: 'اسم الموكل', isRequired: true, sortOrder: 4 },
          { label: 'اسم المحامي', labelEn: 'lawyer_name', fieldType: 'lawyer', placeholder: 'اسم المحامي', isRequired: true, sortOrder: 5, defaultValue: LAWYER_DEFAULT },
          { label: 'التاريخ', labelEn: 'date', fieldType: 'date', isRequired: true, sortOrder: 6 },
          { label: 'البينات', labelEn: 'evidence_list', fieldType: 'evidence_list', placeholder: 'أدخل البينات المقدمة', isRequired: true, sortOrder: 7 },
        ],
      },
      {
        name: 'عقد تجاري - اتفاقية خدمات',
        nameEn: 'Commercial Service Agreement',
        description: 'عقد اتفاقية خدمات بين طرفين مع تحديد شروط الخدمة والمدفوعات',
        category: 'العقود التجارية',
        riskLevel: 'عالية',
        status: 'منشور',
        headerTemplate: 'عقد اتفاقية خدمات\nرقم العقد: {{contract_number}}\nالتاريخ: {{date}}',
        bodyTemplate: 'تم إبرام هذا العقد في يوم {{date}} بين:\n\nالطرف الأول (مقدم الخدمة): {{party1_name}}\nرقم الهوية: {{party1_id}}\nالعنوان: {{party1_address}}\n\nوالطرف الثاني (مستلم الخدمة): {{party2_name}}\nرقم الهوية: {{party2_id}}\nالعنوان: {{party2_address}}\n\nالمادة 1: موضوع العقد\n{{service_description}}\n\nالمادة 2: مدة العقد\nيبدأ هذا العقد في تاريخ {{start_date}} وينتهي في تاريخ {{end_date}}\n\nالمادة 3: المقابل المالي\n{{payment_terms}}\n\nالمادة 4: شروط عامة\n- يلتزم الطرف الأول بتقديم الخدمات بكفاءة وأمانة\n- يلتزم الطرف الثاني بسداد المقابل المالي في المواعيد المحددة\n- في حالة النزاع يتم اللجوء إلى القانون الإماراتي والمحاكم المختصة\n{{additional_terms}}',
        footerTemplate: 'الطرف الأول: ..................\nالطرف الثاني: ..................\nالشاهد: ..................\nالتاريخ: {{date}}',
        disclaimer: 'هذا العقد ذو خطورة عالية. يجب مراجعته بعناية من قبل محامي مختص ويُنصح بتسجيله لدى الجهات الرسمية',
        fields: [
          { label: 'رقم العقد', labelEn: 'contract_number', fieldType: 'text', placeholder: 'رقم العقد', isRequired: true, sortOrder: 1 },
          { label: 'اسم الطرف الأول', labelEn: 'party1_name', fieldType: 'text', placeholder: 'مقدم الخدمة', isRequired: true, sortOrder: 2 },
          { label: 'رقم هوية الطرف الأول', labelEn: 'party1_id', fieldType: 'text', placeholder: 'رقم الهوية', isRequired: true, sortOrder: 3 },
          { label: 'عنوان الطرف الأول', labelEn: 'party1_address', fieldType: 'text', placeholder: 'العنوان', isRequired: false, sortOrder: 4 },
          { label: 'اسم الطرف الثاني', labelEn: 'party2_name', fieldType: 'text', placeholder: 'مستلم الخدمة', isRequired: true, sortOrder: 5 },
          { label: 'رقم هوية الطرف الثاني', labelEn: 'party2_id', fieldType: 'text', placeholder: 'رقم الهوية', isRequired: true, sortOrder: 6 },
          { label: 'عنوان الطرف الثاني', labelEn: 'party2_address', fieldType: 'text', placeholder: 'العنوان', isRequired: false, sortOrder: 7 },
          { label: 'وصف الخدمة', labelEn: 'service_description', fieldType: 'textarea', placeholder: 'وصف تفصيلي للخدمات المطلوبة', isRequired: true, sortOrder: 8 },
          { label: 'شروط الدفع', labelEn: 'payment_terms', fieldType: 'textarea', placeholder: 'تفاصيل المبلغ والمواعيد', isRequired: true, sortOrder: 9 },
          { label: 'تاريخ البداية', labelEn: 'start_date', fieldType: 'date', isRequired: true, sortOrder: 10 },
          { label: 'تاريخ النهاية', labelEn: 'end_date', fieldType: 'date', isRequired: true, sortOrder: 11 },
          { label: 'شروط إضافية', labelEn: 'additional_terms', fieldType: 'textarea', placeholder: 'أي شروط إضافية', isRequired: false, sortOrder: 12 },
          { label: 'التاريخ', labelEn: 'date', fieldType: 'date', isRequired: true, sortOrder: 13 },
        ],
      },
      {
        name: 'إنذار قانوني',
        nameEn: 'Legal Warning Notice',
        description: 'إنذار قانوني لطرف قبل اتخاذ إجراءات قانونية',
        category: 'الشكاوى والإنذارات',
        riskLevel: 'منخفضة',
        status: 'منشور',
        headerTemplate: 'إنذار قانوني\nالتاريخ: {{date}}\nإلى السيد/ة: {{recipient_name}}\nالعنوان: {{recipient_address}}',
        bodyTemplate: 'الموضوع: {{subject}}\n\nتحية طيبة وبعد،\n\نفيدكم بأن موكلنا {{client_name}} قد كلّفنا بمخاطبتكم حول الموضوع المذكور أعلاه. حيث أنكم قمتم بـ {{violation_description}} مما يُشكل مخالفة لـ {{legal_basis}}.\n\nنُنذركم بالآتي:\n1. التوقف فوراً عن المخالفة المذكورة\n2. إزالة الآثار الناجمة عن المخالفة خلال مدة لا تتجاوز {{deadline_days}} أيام من تاريخ هذا الإنذار\n3. التعهد بعدم تكرار المخالفة\n\nوإلا فسنتخذ الإجراءات القانونية اللازمة بما في ذلك رفع دعوى أمام القضاء المختص، مع تحميلكم كافة المصاريف والأتعاب والمطالبات.',
        footerTemplate: 'مكتب المحاماة\n{{lawyer_name}}\nالتوقيع: ..................',
        fields: [
          { label: 'اسم المُنذَر', labelEn: 'recipient_name', fieldType: 'text', placeholder: 'اسم الشخص المُنذَر', isRequired: true, sortOrder: 1 },
          { label: 'عنوان المُنذَر', labelEn: 'recipient_address', fieldType: 'text', placeholder: 'العنوان', isRequired: false, sortOrder: 2 },
          { label: 'الموضوع', labelEn: 'subject', fieldType: 'text', placeholder: 'موضوع الإنذار', isRequired: true, sortOrder: 3 },
          { label: 'اسم الموكل', labelEn: 'client_name', fieldType: 'text', placeholder: 'اسم الموكل', isRequired: true, sortOrder: 4 },
          { label: 'وصف المخالفة', labelEn: 'violation_description', fieldType: 'textarea', placeholder: 'وصف المخالفة المرتكبة', isRequired: true, sortOrder: 5 },
          { label: 'الأساس القانوني', labelEn: 'legal_basis', fieldType: 'text', placeholder: 'مثال: المادة 333 من القانون المدني', isRequired: true, sortOrder: 6 },
          { label: 'مدة المهلة (أيام)', labelEn: 'deadline_days', fieldType: 'number', placeholder: '14', isRequired: true, sortOrder: 7, defaultValue: '14' },
          { label: 'اسم المحامي', labelEn: 'lawyer_name', fieldType: 'lawyer', placeholder: 'اسم المحامي', isRequired: true, sortOrder: 8, defaultValue: LAWYER_DEFAULT },
          { label: 'التاريخ', labelEn: 'date', fieldType: 'date', isRequired: true, sortOrder: 9 },
        ],
      },
      {
        name: 'طلب تنفيذ حكم',
        nameEn: 'Judgment Execution Request',
        description: 'طلب تنفيذ حكم قضائي صادر عن محكمة مختصة',
        category: 'التنفيذ',
        riskLevel: 'متوسطة',
        status: 'منشور',
        headerTemplate: 'بسم الله الرحمن الرحيم\n{{execution_court}}\nدائرة التنفيذ\n{{emirate}}',
        bodyTemplate: 'الموضوع: طلب تنفيذ حكم\n\nأنا المحامي {{lawyer_name}} نيابة عن موكلي {{creditor_name}}، أقدم هذا الطلب لتنفيذ الحكم الصادر عن {{issuing_court}} في الدعوى رقم {{case_number}} بتاريخ {{judgment_date}} والمتضمن:\n\n{{judgment_summary}}\n\nحيث أن المحكوم عليه {{debtor_name}} لم يقم بتنفيذ الحكم رغم انقضاء المهلة القانونية، لذلك أطلب من دائرة التنفيذ الموقرة:\n1. إصدار قرار بالتنفيذ الجبري\n2. حجز الأموال المنقولة وغير المنقولة للمحكوم عليه\n3. اتخاذ كافة الإجراءات اللازمة لتنفيذ الحكم',
        footerTemplate: 'المحامي: {{lawyer_name}}\nالتاريخ: {{date}}\nالمرفقات: صورة عن الحكم',
        fields: [
          { label: 'محكمة التنفيذ', labelEn: 'execution_court', fieldType: 'court', placeholder: 'مثال: محكمة بداية تنفيذ دبي', isRequired: true, sortOrder: 1 },
          { label: 'الإمارة', labelEn: 'emirate', fieldType: 'select', options: EMIRATES_7, isRequired: true, sortOrder: 2 },
          { label: 'اسم الدائن', labelEn: 'creditor_name', fieldType: 'text', placeholder: 'اسم المحكوم له', isRequired: true, sortOrder: 3 },
          { label: 'اسم المحكمة المصدرة للحكم', labelEn: 'issuing_court', fieldType: 'court', placeholder: 'المحكمة التي أصدرت الحكم', isRequired: true, sortOrder: 4 },
          { label: 'رقم الدعوى', labelEn: 'case_number', fieldType: 'text', placeholder: 'رقم الدعوى الأصلية', isRequired: true, sortOrder: 5 },
          { label: 'تاريخ الحكم', labelEn: 'judgment_date', fieldType: 'date', isRequired: true, sortOrder: 6 },
          { label: 'ملخص الحكم', labelEn: 'judgment_summary', fieldType: 'textarea', placeholder: 'ملخص مضمون الحكم', isRequired: true, sortOrder: 7 },
          { label: 'اسم المدين', labelEn: 'debtor_name', fieldType: 'text', placeholder: 'اسم المحكوم عليه', isRequired: true, sortOrder: 8 },
          { label: 'اسم المحامي', labelEn: 'lawyer_name', fieldType: 'lawyer', placeholder: 'اسم المحامي', isRequired: true, sortOrder: 9, defaultValue: LAWYER_DEFAULT },
          { label: 'التاريخ', labelEn: 'date', fieldType: 'date', isRequired: true, sortOrder: 10 },
        ],
      },
    ]

    const created = []
    for (const t of templates) {
      const { fields, ...templateData } = t
      const template = await db.valetLegalTemplate.create({
        data: { ...templateData, workspaceId },
      })
      await db.templateField.createMany({
        data: fields.map(f => ({ ...f, templateId: template.id })),
      })
      created.push(template.id)
    }

    return NextResponse.json({ message: 'تم إنشاء النماذج بنجاح', count: created.length, ids: created })
  } catch (error) {
    console.error('Seed error:', error)
    return NextResponse.json({ error: 'فشل في إنشاء النماذج' }, { status: 500 })
  }
}
