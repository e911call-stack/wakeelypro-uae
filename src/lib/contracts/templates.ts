// Contract templates for the UAE Legal Forms Generator
// Each template defines: metadata, fields grouped by steps, risk level, and legal basis
// Templates are code-first (not DB) for version control and legal review tracking

export type FieldType =
  | "text"
  | "textarea"
  | "select"
  | "number"
  | "date"
  | "boolean"
  | "multiselect";

export type RiskLevel = "low" | "medium" | "high";

export interface FieldOption {
  value: string;
  labelAr: string;
  labelEn: string;
}

export interface ContractFieldDef {
  slug: string;
  labelAr: string;
  labelEn: string;
  helpTextAr?: string;
  helpTextEn?: string;
  fieldType: FieldType;
  options?: FieldOption[];
  isRequired?: boolean;
  defaultValue?: string;
  validationRule?: string;
  validationMsgAr?: string;
  validationMsgEn?: string;
  stepNumber: number;
  sortOrder: number;
  dependsOn?: string;
  dependsOnValue?: string;
  conditionalClauseAr?: string;
  conditionalClauseEn?: string;
}

export interface ContractTemplateDef {
  slug: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  category: string;
  riskLevel: RiskLevel;
  icon: string;
  version: string;
  legalBasisAr?: string;
  legalBasisEn?: string;
  fields: ContractFieldDef[];
}

export const contractTemplates: ContractTemplateDef[] = [
  // ==================================================================
  // 1. RENTAL AGREEMENT (عقد الإيجار)
  // ==================================================================
  {
    slug: "rental-agreement",
    nameAr: "عقد إيجار",
    nameEn: "Rental Agreement",
    descriptionAr:
      "عقد إيجار مخصص حسب نوع العقار واستخدامه، مع شروط الصيانة والإنهاء المناسبة لوضعك وفق القانون الإماراتي.",
    descriptionEn:
      "A customized lease agreement based on property type and use, with maintenance and termination clauses per UAE law.",
    category: "rental",
    riskLevel: "medium",
    icon: "Home",
    version: "1.0",
    legalBasisAr: "قانون المعاملات المدنية الاتحادي (مرسوم بقانون 25/2025) — المادة 685 (الإيجار)، مع التسجيل المحلي (إيجاري/توثيق)",
    legalBasisEn: "Federal Civil Transactions Law (Decree-Law 25/2025) — Article 685 (lease), plus local registration (Ejari/Tawtheeq)",
    fields: [
      // Step 1: Property Info
      {
        slug: "property_type",
        labelAr: "نوع العقار",
        labelEn: "Property Type",
        helpTextAr:
          "لماذا نسأل؟ لأن شروط العقد تختلف بين العقار السكني والتجاري من حيث الصيانة والالتزامات.",
        helpTextEn:
          "Why we ask: Contract terms differ between residential and commercial properties regarding maintenance and obligations.",
        fieldType: "select",
        options: [
          { value: "apartment", labelAr: "شقة سكنية", labelEn: "Residential Apartment" },
          { value: "house", labelAr: "منزل", labelEn: "House" },
          { value: "office", labelAr: "مكتب تجاري", labelEn: "Commercial Office" },
          { value: "shop", labelAr: "محل تجاري", labelEn: "Retail Shop" },
          { value: "warehouse", labelAr: "مستودع", labelEn: "Warehouse" },
          { value: "land", labelAr: "أرض", labelEn: "Land" },
        ],
        isRequired: true,
        stepNumber: 1,
        sortOrder: 0,
      },
      {
        slug: "property_use",
        labelAr: "استخدام العقار",
        labelEn: "Property Use",
        helpTextAr:
          "لماذا نسأل؟ لأن عقد الإيجار السكني يختلف عن التجاري أو المهني من حيث الاستخدام والصيانة والالتزامات.",
        helpTextEn:
          "Why we ask: Residential, commercial, and professional leases have different rights and obligations.",
        fieldType: "select",
        options: [
          { value: "residential", labelAr: "سكني", labelEn: "Residential" },
          { value: "commercial", labelAr: "تجاري", labelEn: "Commercial" },
          { value: "professional", labelAr: "مهني (عيادة/مكتب هندسي)", labelEn: "Professional (Clinic/Engineering Office)" },
          { value: "industrial", labelAr: "صناعي", labelEn: "Industrial" },
        ],
        isRequired: true,
        stepNumber: 1,
        sortOrder: 1,
      },
      {
        slug: "property_address",
        labelAr: "عنوان العقار بالتفصيل",
        labelEn: "Full Property Address",
        fieldType: "textarea",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 2,
      },
      {
        slug: "property_description",
        labelAr: "وصف العقار (عدد الغرف، المساحة، الطابق)",
        labelEn: "Property Description (rooms, area, floor)",
        fieldType: "textarea",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 3,
      },
      // Step 2: Parties
      {
        slug: "landlord_name",
        labelAr: "اسم المالك (الجهة المؤجرة)",
        labelEn: "Landlord Name",
        fieldType: "text",
        isRequired: true,
        stepNumber: 2,
        sortOrder: 0,
      },
      {
        slug: "landlord_id",
        labelAr: "رقم الهوية الوطنية للمالك",
        labelEn: "Landlord National ID Number",
        fieldType: "text",
        isRequired: true,
        stepNumber: 2,
        sortOrder: 1,
      },
      {
        slug: "landlord_phone",
        labelAr: "رقم هاتف المالك",
        labelEn: "Landlord Phone",
        fieldType: "text",
        isRequired: true,
        stepNumber: 2,
        sortOrder: 2,
      },
      {
        slug: "tenant_name",
        labelAr: "اسم المستأجر",
        labelEn: "Tenant Name",
        fieldType: "text",
        isRequired: true,
        stepNumber: 2,
        sortOrder: 3,
      },
      {
        slug: "tenant_id",
        labelAr: "رقم الهوية الوطنية للمستأجر",
        labelEn: "Tenant National ID Number",
        fieldType: "text",
        isRequired: true,
        stepNumber: 2,
        sortOrder: 4,
      },
      {
        slug: "tenant_phone",
        labelAr: "رقم هاتف المستأجر",
        labelEn: "Tenant Phone",
        fieldType: "text",
        isRequired: true,
        stepNumber: 2,
        sortOrder: 5,
      },
      {
        slug: "has_guarantor",
        labelAr: "هل يوجد كفيل؟",
        labelEn: "Is there a guarantor?",
        fieldType: "boolean",
        stepNumber: 2,
        sortOrder: 6,
        conditionalClauseAr:
          "يضمن الكفيل السيد/ة {{guarantor_name}} التزامات المستأجر المالية تجاه المالك بموجب هذا العقد.",
        conditionalClauseEn:
          "The guarantor Mr./Ms. {{guarantor_name}} guarantees the tenant's financial obligations to the landlord under this contract.",
      },
      {
        slug: "guarantor_name",
        labelAr: "اسم الكفيل",
        labelEn: "Guarantor Name",
        fieldType: "text",
        isRequired: false,
        stepNumber: 2,
        sortOrder: 7,
        dependsOn: "has_guarantor",
        dependsOnValue: "true",
      },
      {
        slug: "guarantor_id",
        labelAr: "رقم هوية الكفيل",
        labelEn: "Guarantor ID Number",
        fieldType: "text",
        isRequired: false,
        stepNumber: 2,
        sortOrder: 8,
        dependsOn: "has_guarantor",
        dependsOnValue: "true",
      },
      // Step 3: Financial Terms
      {
        slug: "monthly_rent",
        labelAr: "الأجرة الشهرية (درهم)",
        labelEn: "Monthly Rent (AED)",
        fieldType: "number",
        isRequired: true,
        validationRule: "positive_number",
        validationMsgAr: "يجب أن يكون المبلغ رقماً موجباً",
        validationMsgEn: "Amount must be a positive number",
        stepNumber: 3,
        sortOrder: 0,
      },
      {
        slug: "payment_day",
        labelAr: "موعد الدفع من كل شهر",
        labelEn: "Payment Day of Month",
        fieldType: "number",
        isRequired: true,
        defaultValue: "1",
        validationRule: "positive_number",
        validationMsgAr: "يجب أن يكون رقماً بين 1 و 28",
        validationMsgEn: "Must be a number between 1 and 28",
        stepNumber: 3,
        sortOrder: 1,
      },
      {
        slug: "payment_method",
        labelAr: "طريقة الدفع",
        labelEn: "Payment Method",
        fieldType: "select",
        options: [
          { value: "cash", labelAr: "نقدي", labelEn: "Cash" },
          { value: "bank_transfer", labelAr: "تحويل بنكي", labelEn: "Bank Transfer" },
          { value: "cheque", labelAr: "شيك", labelEn: "Cheque" },
          { value: "payment", labelAr: "دفع إلكتروني (بوابة محلية)", labelEn: "Electronic payment (local gateway)" },
        ],
        isRequired: true,
        stepNumber: 3,
        sortOrder: 2,
      },
      {
        slug: "deposit_amount",
        labelAr: "مبلغ التأمين (درهم)",
        labelEn: "Security Deposit (AED)",
        fieldType: "number",
        isRequired: false,
        validationRule: "positive_number",
        helpTextAr: "مبلغ يحتفظ به المالك ويُرد عند انتهاء العقد إذا لم يكن هناك أضرار",
        helpTextEn:
          "Amount held by the landlord, returned at end of lease if no damages",
        stepNumber: 3,
        sortOrder: 3,
      },
      // Step 4: Duration & Termination
      {
        slug: "start_date",
        labelAr: "تاريخ بدء الإيجار",
        labelEn: "Lease Start Date",
        fieldType: "date",
        isRequired: true,
        stepNumber: 4,
        sortOrder: 0,
      },
      {
        slug: "duration_months",
        labelAr: "مدة العقد (بالأشهر)",
        labelEn: "Lease Duration (months)",
        fieldType: "select",
        options: [
          { value: "3", labelAr: "3 أشهر", labelEn: "3 months" },
          { value: "6", labelAr: "6 أشهر", labelEn: "6 months" },
          { value: "12", labelAr: "سنة واحدة", labelEn: "1 year" },
          { value: "24", labelAr: "سنتان", labelEn: "2 years" },
          { value: "36", labelAr: "3 سنوات", labelEn: "3 years" },
          { value: "60", labelAr: "5 سنوات", labelEn: "5 years" },
        ],
        isRequired: true,
        stepNumber: 4,
        sortOrder: 1,
      },
      {
        slug: "auto_renew",
        labelAr: "تجديد تلقائي عند انتهاء المدة؟",
        labelEn: "Auto-renew at end of term?",
        fieldType: "boolean",
        isRequired: false,
        defaultValue: "false",
        stepNumber: 4,
        sortOrder: 2,
      },
      {
        slug: "notice_period",
        labelAr: "فترة الإخطار للإنهاء (بالأشهر)",
        labelEn: "Notice Period for Termination (months)",
        fieldType: "select",
        options: [
          { value: "1", labelAr: "شهر واحد", labelEn: "1 month" },
          { value: "2", labelAr: "شهران", labelEn: "2 months" },
          { value: "3", labelAr: "3 أشهر", labelEn: "3 months" },
        ],
        isRequired: true,
        defaultValue: "1",
        stepNumber: 4,
        sortOrder: 3,
      },
      {
        slug: "late_penalty",
        labelAr: "غرامة التأخير عن الدفع (نسبة من الأجرة الشهرية %)",
        labelEn: "Late Payment Penalty (% of monthly rent)",
        fieldType: "number",
        isRequired: false,
        defaultValue: "5",
        helpTextAr:
          "النسبة المئوية التي تُحتسب على الأجرة المتأخرة. يُنصح بعدم تجاوز 10%",
        helpTextEn:
          "Percentage calculated on overdue rent. Recommended not to exceed 10%",
        stepNumber: 4,
        sortOrder: 4,
      },
      // Step 5: Additional Terms
      {
        slug: "maintenance_responsibility",
        labelAr: "مسؤولية الصيانة",
        labelEn: "Maintenance Responsibility",
        fieldType: "select",
        options: [
          {
            value: "landlord_major",
            labelAr: "المالك: صيانة كبرى، المستأجر: صيانة يومية",
            labelEn: "Landlord: major, Tenant: daily",
          },
          {
            value: "tenant_all",
            labelAr: "المستأجر يتولى كل الصيانة",
            labelEn: "Tenant handles all maintenance",
          },
          {
            value: "landlord_all",
            labelAr: "المالك يتولى كل الصيانة",
            labelEn: "Landlord handles all maintenance",
          },
        ],
        isRequired: true,
        stepNumber: 5,
        sortOrder: 0,
      },
      {
        slug: "sublease_allowed",
        labelAr: "يسمح بالتأجير من الباطن؟",
        labelEn: "Subleasing allowed?",
        fieldType: "select",
        options: [
          { value: "no", labelAr: "لا", labelEn: "No" },
          { value: "with_consent", labelAr: "بموافقة خطية من المالك", labelEn: "With landlord's written consent" },
          { value: "yes", labelAr: "نعم", labelEn: "Yes" },
        ],
        isRequired: true,
        defaultValue: "no",
        stepNumber: 5,
        sortOrder: 1,
      },
      {
        slug: "modifications_allowed",
        labelAr: "يسمح بإجراء تعديلات على العقار؟",
        labelEn: "Modifications to property allowed?",
        fieldType: "select",
        options: [
          { value: "no", labelAr: "لا", labelEn: "No" },
          { value: "minor_with_consent", labelAr: "تعديلات طفيفة بموافقة المالك", labelEn: "Minor with consent" },
          { value: "yes", labelAr: "نعم", labelEn: "Yes" },
        ],
        isRequired: true,
        defaultValue: "no",
        stepNumber: 5,
        sortOrder: 2,
      },
      {
        slug: "furnished",
        labelAr: "العقار مفروش؟",
        labelEn: "Is the property furnished?",
        fieldType: "boolean",
        isRequired: false,
        stepNumber: 5,
        sortOrder: 3,
        conditionalClauseAr:
          "يُعدّ العقار مفروشاً بموجب قائمة الموجودات المرفقة لهذا العقد، والتي تُعدّ جزءاً لا يتجزأ منه.",
        conditionalClauseEn:
          "The property is considered furnished per the inventory list attached to this contract, which forms an integral part thereof.",
      },
      {
        slug: "additional_terms",
        labelAr: "شروط إضافية (اختياري)",
        labelEn: "Additional Terms (optional)",
        fieldType: "textarea",
        isRequired: false,
        stepNumber: 5,
        sortOrder: 4,
      },
    ],
  },

  // ==================================================================
  // 2. EMPLOYMENT CONTRACT (عقد عمل)
  // ==================================================================
  {
    slug: "employment-contract",
    nameAr: "عقد عمل",
    nameEn: "Employment Contract",
    descriptionAr:
      "عقد عمل وفق قانون العمل الإماراتي النافذ، يشمل الأجر والبدلات وساعات العمل والإنهاء مع حماية حقوق الطرفين.",
    descriptionEn:
      "An employment contract per the UAE Labor Law, covering wages, allowances, working hours, and termination.",
    category: "employment",
    riskLevel: "medium",
    icon: "Briefcase",
    version: "1.0",
    legalBasisAr: "قانون تنظيم علاقات العمل الاتحادي (مرسوم بقانون 33/2021)",
    legalBasisEn: "Federal Labour Relations Law (Decree-Law 33/2021)",
    fields: [
      // Step 1: Employer Info
      {
        slug: "employer_name",
        labelAr: "اسم صاحب العمل / الشركة",
        labelEn: "Employer / Company Name",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 0,
      },
      {
        slug: "employer_registration",
        labelAr: "رقم التسجيل / السجل التجاري",
        labelEn: "Registration / Commercial Registry Number",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 1,
      },
      {
        slug: "employer_address",
        labelAr: "عنوان مكان العمل",
        labelEn: "Workplace Address",
        fieldType: "textarea",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 2,
      },
      // Step 2: Employee Info
      {
        slug: "employee_name",
        labelAr: "اسم العامل",
        labelEn: "Employee Name",
        fieldType: "text",
        isRequired: true,
        stepNumber: 2,
        sortOrder: 0,
      },
      {
        slug: "employee_nationality",
        labelAr: "جنسية العامل",
        labelEn: "Employee Nationality",
        fieldType: "text",
        isRequired: true,
        defaultValue: "إماراتي",
        stepNumber: 2,
        sortOrder: 1,
      },
      {
        slug: "employee_id",
        labelAr: "رقم الهوية / رقم الإقامة",
        labelEn: "National ID / Residence Permit Number",
        fieldType: "text",
        isRequired: true,
        stepNumber: 2,
        sortOrder: 2,
      },
      {
        slug: "employee_phone",
        labelAr: "رقم هاتف العامل",
        labelEn: "Employee Phone",
        fieldType: "text",
        isRequired: true,
        stepNumber: 2,
        sortOrder: 3,
      },
      // Step 3: Job Details
      {
        slug: "job_title",
        labelAr: "المسمى الوظيفي",
        labelEn: "Job Title",
        fieldType: "text",
        isRequired: true,
        stepNumber: 3,
        sortOrder: 0,
      },
      {
        slug: "job_description",
        labelAr: "وصف المهام والواجبات",
        labelEn: "Job Description & Duties",
        fieldType: "textarea",
        isRequired: true,
        stepNumber: 3,
        sortOrder: 1,
      },
      {
        slug: "department",
        labelAr: "القسم / الإدارة",
        labelEn: "Department",
        fieldType: "text",
        isRequired: false,
        stepNumber: 3,
        sortOrder: 2,
      },
      {
        slug: "work_location",
        labelAr: "مكان العمل",
        labelEn: "Work Location",
        fieldType: "text",
        isRequired: true,
        stepNumber: 3,
        sortOrder: 3,
      },
      {
        slug: "remote_work",
        labelAr: "هل يتضمن العمل عن بُعد؟",
        labelEn: "Does it include remote work?",
        fieldType: "select",
        options: [
          { value: "no", labelAr: "لا، حضور كامل", labelEn: "No, on-site" },
          { value: "hybrid", labelAr: "هجين (جزء من الوقت)", labelEn: "Hybrid (part-time remote)" },
          { value: "full_remote", labelAr: "عمل عن بُعد بالكامل", labelEn: "Fully remote" },
        ],
        isRequired: true,
        defaultValue: "no",
        stepNumber: 3,
        sortOrder: 4,
        conditionalClauseAr:
          "يُسمح للعامل بالعمل عن بُعد وفقاً لسياسات الشركة الداخلية المتعلقة بالعمل عن بُعد، مع الالتزام بالتواصل والتوفر خلال ساعات العمل المحددة.",
        conditionalClauseEn:
          "The employee is permitted to work remotely per the company's internal remote work policy, with commitment to communication and availability during specified working hours.",
      },
      // Step 4: Financial Terms
      {
        slug: "monthly_salary",
        labelAr: "الراتب الشهري (درهم)",
        labelEn: "Monthly Salary (AED)",
        fieldType: "number",
        isRequired: true,
        validationRule: "positive_number",
        validationMsgAr: "يجب أن يكون الراتب رقماً موجباً",
        validationMsgEn: "Salary must be a positive number",
        stepNumber: 4,
        sortOrder: 0,
      },
      {
        slug: "allowances",
        labelAr: "البدلات (اختر ما ينطبق)",
        labelEn: "Allowances (select applicable)",
        fieldType: "multiselect",
        options: [
          { value: "transport", labelAr: "بدل مواصلات", labelEn: "Transport Allowance" },
          { value: "housing", labelAr: "بدل سكن", labelEn: "Housing Allowance" },
          { value: "food", labelAr: "بدل طعام", labelEn: "Food Allowance" },
          { value: "phone", labelAr: "بدل هاتف", labelEn: "Phone Allowance" },
          { value: "medical", labelAr: "تأمين طبي", labelEn: "Medical Insurance" },
        ],
        isRequired: false,
        stepNumber: 4,
        sortOrder: 1,
      },
      {
        slug: "pay_day",
        labelAr: "موعد صرف الراتب من كل شهر",
        labelEn: "Payday of each month",
        fieldType: "number",
        isRequired: true,
        defaultValue: "1",
        stepNumber: 4,
        sortOrder: 2,
      },
      // Step 5: Working Conditions
      {
        slug: "start_date",
        labelAr: "تاريخ بدء العمل",
        labelEn: "Employment Start Date",
        fieldType: "date",
        isRequired: true,
        stepNumber: 5,
        sortOrder: 0,
      },
      {
        slug: "contract_type",
        labelAr: "نوع العقد",
        labelEn: "Contract Type",
        fieldType: "select",
        options: [
          { value: "indefinite", labelAr: "غير محدد المدة", labelEn: "Indefinite" },
          { value: "fixed_1year", labelAr: "محدد المدة - سنة واحدة", labelEn: "Fixed - 1 year" },
          { value: "fixed_2year", labelAr: "محدد المدة - سنتان", labelEn: "Fixed - 2 years" },
          { value: "fixed_3year", labelAr: "محدد المدة - 3 سنوات", labelEn: "Fixed - 3 years" },
          { value: "probation", labelAr: "فترة تجربة", labelEn: "Probation" },
          {
            value: "task_based",
            labelAr: "عمل محدد (مهمة أو مشروع)",
            labelEn: "Task-based (specific task/project)",
          },
        ],
        isRequired: true,
        stepNumber: 5,
        sortOrder: 1,
      },
      {
        slug: "probation_months",
        labelAr: "فترة التجربة (بالأشهر)",
        labelEn: "Probation Period (months)",
        fieldType: "select",
        options: [
          { value: "0", labelAr: "بدون فترة تجربة", labelEn: "No probation" },
          { value: "1", labelAr: "شهر واحد", labelEn: "1 month" },
          { value: "2", labelAr: "شهران", labelEn: "2 months" },
          { value: "3", labelAr: "3 أشهر", labelEn: "3 months" },
          { value: "6", labelAr: "6 أشهر (للمديرين)", labelEn: "6 months (for managers)" },
        ],
        isRequired: true,
        defaultValue: "3",
        stepNumber: 5,
        sortOrder: 2,
      },
      {
        slug: "daily_hours",
        labelAr: "عدد ساعات العمل اليومية",
        labelEn: "Daily Working Hours",
        fieldType: "select",
        options: [
          { value: "6", labelAr: "6 ساعات", labelEn: "6 hours" },
          { value: "7", labelAr: "7 ساعات", labelEn: "7 hours" },
          { value: "8", labelAr: "8 ساعات", labelEn: "8 hours" },
        ],
        isRequired: true,
        defaultValue: "8",
        stepNumber: 5,
        sortOrder: 3,
      },
      {
        slug: "annual_leave",
        labelAr: "الإجازة السنوية (بالأيام)",
        labelEn: "Annual Leave (days)",
        fieldType: "select",
        options: [
          { value: "14", labelAr: "14 يوماً", labelEn: "14 days" },
          { value: "21", labelAr: "21 يوماً", labelEn: "21 days" },
          { value: "30", labelAr: "30 يوماً", labelEn: "30 days" },
        ],
        isRequired: true,
        defaultValue: "14",
        stepNumber: 5,
        sortOrder: 4,
      },
      {
        slug: "confidentiality",
        labelAr: "هل يتضمن العقد شرط سرية؟",
        labelEn: "Does the contract include a confidentiality clause?",
        fieldType: "boolean",
        isRequired: false,
        defaultValue: "true",
        stepNumber: 5,
        sortOrder: 5,
        conditionalClauseAr:
          "يلتزم العامل بالحفاظ على سرية جميع المعلومات والبيانات المتعلقة بعمل صاحب العمل التي يحصل عليها أثناء فترة عمله أو بعدها، ولا يجوز له إفشاؤها أو استخدامها لأغراض شخصية أو لمصلحة جهة أخرى.",
        conditionalClauseEn:
          "The employee commits to maintaining the confidentiality of all information and data related to the employer's business obtained during or after employment, and may not disclose or use it for personal purposes or for the benefit of another party.",
      },
      {
        slug: "non_compete",
        labelAr: "هل يتضمن شرط عدم المنافسة؟",
        labelEn: "Does it include a non-compete clause?",
        fieldType: "boolean",
        isRequired: false,
        defaultValue: "false",
        stepNumber: 5,
        sortOrder: 6,
      },
      {
        slug: "non_compete_months",
        labelAr: "مدة شرط عدم المنافسة (بالأشهر)",
        labelEn: "Non-compete duration (months)",
        fieldType: "number",
        isRequired: false,
        defaultValue: "6",
        stepNumber: 5,
        sortOrder: 7,
        dependsOn: "non_compete",
        dependsOnValue: "true",
      },
      {
        slug: "notice_period_months",
        labelAr: "فترة الإخطار للإنهاء (بالأشهر)",
        labelEn: "Notice Period for Termination (months)",
        fieldType: "select",
        options: [
          { value: "1", labelAr: "شهر واحد", labelEn: "1 month" },
          { value: "2", labelAr: "شهران", labelEn: "2 months" },
          { value: "3", labelAr: "3 أشهر", labelEn: "3 months" },
        ],
        isRequired: true,
        defaultValue: "1",
        stepNumber: 5,
        sortOrder: 8,
      },
    ],
  },

  // ==================================================================
  // 3. CONTRACTING AGREEMENT (عقد مقاولة)
  // ==================================================================
  {
    slug: "contracting-agreement",
    nameAr: "عقد مقاولة",
    nameEn: "Contracting Agreement",
    descriptionAr:
      "عقد مقاولة وإنشاءات يحدد نطاق الأعمال والمواصفات والدفعات والضمان، مع شروط التأخير والتعويضات وفق القانون المدني الإماراتي.",
    descriptionEn:
      "A construction/contracting agreement defining scope, specs, payments, and warranty per the UAE Civil Code.",
    category: "contracting",
    riskLevel: "high",
    icon: "HardHat",
    version: "1.0",
    legalBasisAr: "قانون المعاملات المدنية الاتحادي (مرسوم بقانون 25/2025) — أحكام العقود والمقاولة",
    legalBasisEn:
      "Federal Civil Transactions Law (Decree-Law 25/2025) — contract provisions",
    fields: [
      // Step 1: Parties
      {
        slug: "owner_name",
        labelAr: "اسم رب العمل (صاحب المشروع)",
        labelEn: "Project Owner Name",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 0,
      },
      {
        slug: "owner_id",
        labelAr: "رقم هوية رب العمل",
        labelEn: "Owner ID Number",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 1,
      },
      {
        slug: "contractor_name",
        labelAr: "اسم المقاول",
        labelEn: "Contractor Name",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 2,
      },
      {
        slug: "contractor_license",
        labelAr: "رقم ترخيص المقاول",
        labelEn: "Contractor License Number",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 3,
      },
      {
        slug: "contractor_phone",
        labelAr: "رقم هاتف المقاول",
        labelEn: "Contractor Phone",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 4,
      },
      // Step 2: Project Details
      {
        slug: "project_description",
        labelAr: "وصف الأعمال المطلوبة",
        labelEn: "Description of Required Works",
        fieldType: "textarea",
        isRequired: true,
        stepNumber: 2,
        sortOrder: 0,
      },
      {
        slug: "project_location",
        labelAr: "موقع المشروع",
        labelEn: "Project Location",
        fieldType: "textarea",
        isRequired: true,
        stepNumber: 2,
        sortOrder: 1,
      },
      {
        slug: "has_plans",
        labelAr: "هل توجد مخططات ومواصفات معتمدة؟",
        labelEn: "Are there approved plans and specifications?",
        fieldType: "boolean",
        isRequired: true,
        stepNumber: 2,
        sortOrder: 2,
      },
      {
        slug: "plans_reference",
        labelAr: "رقم المرجع للمخططات",
        labelEn: "Plans Reference Number",
        fieldType: "text",
        isRequired: false,
        stepNumber: 2,
        sortOrder: 3,
        dependsOn: "has_plans",
        dependsOnValue: "true",
      },
      // Step 3: Financial
      {
        slug: "total_value",
        labelAr: "القيمة الإجمالية للعقد (درهم)",
        labelEn: "Total Contract Value (AED)",
        fieldType: "number",
        isRequired: true,
        validationRule: "positive_number",
        stepNumber: 3,
        sortOrder: 0,
      },
      {
        slug: "payment_schedule",
        labelAr: "جدول الدفعات",
        labelEn: "Payment Schedule",
        fieldType: "select",
        options: [
          {
            value: "milestone",
            labelAr: "دفعات مرحلية حسب إنجاز الأعمال",
            labelEn: "Milestone-based payments",
          },
          { value: "monthly", labelAr: "دفعات شهرية", labelEn: "Monthly payments" },
          { value: "progress", labelAr: "حسب نسبة الإنجاز", labelEn: "By completion percentage" },
          {
            value: "lump_sum",
            labelAr: "مبلغ مقطوع عند الانتهاء",
            labelEn: "Lump sum upon completion",
          },
        ],
        isRequired: true,
        stepNumber: 3,
        sortOrder: 1,
      },
      {
        slug: "retention_percentage",
        labelAr: "نسبة الاحتجاز %",
        labelEn: "Retention Percentage %",
        fieldType: "number",
        isRequired: false,
        defaultValue: "5",
        helpTextAr: "النسبة التي يحتجزها رب العمل من كل دفعة، تُرد بعد فترة الضمان",
        helpTextEn:
          "Percentage withheld by owner from each payment, released after warranty period",
        stepNumber: 3,
        sortOrder: 2,
      },
      // Step 4: Timeline & Penalties
      {
        slug: "start_date",
        labelAr: "تاريخ بدء الأعمال",
        labelEn: "Works Start Date",
        fieldType: "date",
        isRequired: true,
        stepNumber: 4,
        sortOrder: 0,
      },
      {
        slug: "end_date",
        labelAr: "تاريخ الانتهاء المتفق عليه",
        labelEn: "Agreed Completion Date",
        fieldType: "date",
        isRequired: true,
        stepNumber: 4,
        sortOrder: 1,
      },
      {
        slug: "delay_penalty_daily",
        labelAr: "غرامة التأخير اليومية (درهم)",
        labelEn: "Daily Delay Penalty (AED)",
        fieldType: "number",
        isRequired: false,
        stepNumber: 4,
        sortOrder: 2,
        helpTextAr: "مبلغ الغرامة اليومية في حال تأخر المقاول عن تسليم الأعمال",
        helpTextEn:
          "Daily penalty amount if contractor delays delivery of works",
      },
      {
        slug: "warranty_months",
        labelAr: "مدة الضمان (بالأشهر)",
        labelEn: "Warranty Period (months)",
        fieldType: "select",
        options: [
          { value: "6", labelAr: "6 أشهر", labelEn: "6 months" },
          { value: "12", labelAr: "سنة واحدة", labelEn: "1 year" },
          { value: "24", labelAr: "سنتان", labelEn: "2 years" },
          { value: "60", labelAr: "5 سنوات", labelEn: "5 years" },
          { value: "120", labelAr: "10 سنوات (إنشائي)", labelEn: "10 years (structural)" },
        ],
        isRequired: true,
        defaultValue: "12",
        stepNumber: 4,
        sortOrder: 3,
      },
      {
        slug: "subcontracting_allowed",
        labelAr: "يسمح بتوريد المقاولين من الباطن؟",
        labelEn: "Subcontracting allowed?",
        fieldType: "select",
        options: [
          { value: "no", labelAr: "لا", labelEn: "No" },
          { value: "with_consent", labelAr: "بموافقة كتابية من رب العمل", labelEn: "With written owner consent" },
          { value: "yes", labelAr: "نعم", labelEn: "Yes" },
        ],
        isRequired: true,
        defaultValue: "with_consent",
        stepNumber: 4,
        sortOrder: 4,
      },
    ],
  },

  // ==================================================================
  // 4. SERVICE AGREEMENT (عقد تقديم خدمات)
  // ==================================================================
  {
    slug: "service-agreement",
    nameAr: "عقد تقديم خدمات",
    nameEn: "Service Agreement",
    descriptionAr:
      "عقد تقديم خدمات مناسب للمستقلين والمستشارين وشركات التقنية ومقدمي الخدمات المهنية، مع نطاق عمل محدد وملكية فكرية وسرية.",
    descriptionEn:
      "A service agreement for freelancers, consultants, tech companies, and professional service providers.",
    category: "services",
    riskLevel: "medium",
    icon: "Handshake",
    version: "1.0",
    legalBasisAr: "قانون المعاملات المدنية الاتحادي (مرسوم بقانون 25/2025) — أحكام العقود",
    legalBasisEn:
      "Federal Civil Transactions Law (Decree-Law 25/2025) — contract provisions",
    fields: [
      // Step 1: Parties
      {
        slug: "client_name",
        labelAr: "اسم العميل",
        labelEn: "Client Name",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 0,
      },
      {
        slug: "client_id",
        labelAr: "رقم هوية العميل",
        labelEn: "Client ID Number",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 1,
      },
      {
        slug: "provider_name",
        labelAr: "اسم مقدم الخدمة / الشركة",
        labelEn: "Service Provider Name / Company",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 2,
      },
      {
        slug: "provider_registration",
        labelAr: "رقم تسجيل مقدم الخدمة",
        labelEn: "Provider Registration Number",
        fieldType: "text",
        isRequired: false,
        stepNumber: 1,
        sortOrder: 3,
      },
      // Step 2: Scope
      {
        slug: "service_description",
        labelAr: "وصف الخدمات المطلوبة",
        labelEn: "Description of Required Services",
        fieldType: "textarea",
        isRequired: true,
        stepNumber: 2,
        sortOrder: 0,
      },
      {
        slug: "deliverables",
        labelAr: "المخرجات المتوقعة",
        labelEn: "Expected Deliverables",
        fieldType: "textarea",
        isRequired: true,
        stepNumber: 2,
        sortOrder: 1,
      },
      {
        slug: "timeline",
        labelAr: "الجدول الزمني للتنفيذ",
        labelEn: "Implementation Timeline",
        fieldType: "textarea",
        isRequired: true,
        stepNumber: 2,
        sortOrder: 2,
      },
      // Step 3: Financial
      {
        slug: "total_fees",
        labelAr: "إجمالي الأتعاب (درهم)",
        labelEn: "Total Fees (AED)",
        fieldType: "number",
        isRequired: true,
        validationRule: "positive_number",
        stepNumber: 3,
        sortOrder: 0,
      },
      {
        slug: "payment_terms",
        labelAr: "شروط الدفع",
        labelEn: "Payment Terms",
        fieldType: "select",
        options: [
          { value: "upfront", labelAr: "دفع كامل مقدماً", labelEn: "Full upfront" },
          { value: "half_half", labelAr: "نصف مقدماً ونصف عند الانتهاء", labelEn: "50/50" },
          { value: "milestone", labelAr: "حسب المراحل", labelEn: "Milestone-based" },
          { value: "monthly", labelAr: "شهرياً", labelEn: "Monthly" },
        ],
        isRequired: true,
        stepNumber: 3,
        sortOrder: 1,
      },
      {
        slug: "expenses_included",
        labelAr: "هل تشمل الأتعاب المصاريف؟",
        labelEn: "Do fees include expenses?",
        fieldType: "boolean",
        isRequired: false,
        defaultValue: "false",
        stepNumber: 3,
        sortOrder: 2,
      },
      // Step 4: IP & Terms
      {
        slug: "ip_ownership",
        labelAr: "ملكية المخرجات والملكية الفكرية",
        labelEn: "Ownership of Deliverables & IP",
        fieldType: "select",
        options: [
          { value: "client", labelAr: "تنتقل للعميل عند الدفع", labelEn: "Transfers to client upon payment" },
          { value: "provider", labelAr: "تبقى لمقدم الخدمة", labelEn: "Remains with provider" },
          {
            value: "shared",
            labelAr: "مشتركة (يُفصّل في العقد)",
            labelEn: "Shared (detailed in contract)",
          },
        ],
        isRequired: true,
        defaultValue: "client",
        stepNumber: 4,
        sortOrder: 0,
      },
      {
        slug: "confidentiality",
        labelAr: "شرط السرية",
        labelEn: "Confidentiality Clause",
        fieldType: "select",
        options: [
          { value: "mutual", labelAr: "سرية متبادلة", labelEn: "Mutual NDA" },
          { value: "provider_only", labelAr: "مقدم الخدمة فقط", labelEn: "Provider only" },
          { value: "none", labelAr: "بدون شرط سرية", labelEn: "No NDA" },
        ],
        isRequired: true,
        defaultValue: "mutual",
        stepNumber: 4,
        sortOrder: 1,
      },
      {
        slug: "start_date",
        labelAr: "تاريخ بدء تقديم الخدمة",
        labelEn: "Service Start Date",
        fieldType: "date",
        isRequired: true,
        stepNumber: 4,
        sortOrder: 2,
      },
      {
        slug: "end_date",
        labelAr: "تاريخ انتهاء الخدمة",
        labelEn: "Service End Date",
        fieldType: "date",
        isRequired: false,
        stepNumber: 4,
        sortOrder: 3,
      },
      {
        slug: "termination_notice",
        labelAr: "فترة الإخطار للإنهاء (بالأيام)",
        labelEn: "Termination Notice Period (days)",
        fieldType: "select",
        options: [
          { value: "7", labelAr: "7 أيام", labelEn: "7 days" },
          { value: "14", labelAr: "14 يوماً", labelEn: "14 days" },
          { value: "30", labelAr: "30 يوماً", labelEn: "30 days" },
          { value: "60", labelAr: "60 يوماً", labelEn: "60 days" },
        ],
        isRequired: true,
        defaultValue: "30",
        stepNumber: 4,
        sortOrder: 4,
      },
      {
        slug: "liability_cap",
        labelAr: "سقف المسؤولية (نسبة من قيمة العقد %)",
        labelEn: "Liability Cap (% of contract value)",
        fieldType: "number",
        isRequired: false,
        defaultValue: "100",
        stepNumber: 4,
        sortOrder: 5,
      },
    ],
  },

  // ==================================================================
  // 5. LOAN AGREEMENT (اتفاقية قرض)
  // ==================================================================
  {
    slug: "loan-agreement",
    nameAr: "اتفاقية قرض / إقراض",
    nameEn: "Loan / Lending Agreement",
    descriptionAr:
      "اتفاقية قرض أو إقراض مع شروط السداد والضمانات. تحذير: القروض التجارية أو المضمونة برهن قد تحتاج صياغة وتوثيق متخصص.",
    descriptionEn:
      "A loan/lending agreement with repayment terms and guarantees. Warning: commercial or secured loans may need specialized drafting.",
    category: "loan",
    riskLevel: "high",
    icon: "Banknote",
    version: "1.0",
    legalBasisAr: "قانون المعاملات المدنية الاتحادي (مرسوم بقانون 25/2025) — أحكام الالتزامات والعقود",
    legalBasisEn: "Federal Civil Transactions Law (Decree-Law 25/2025) — obligations and contracts",
    fields: [
      // Step 1: Parties
      {
        slug: "lender_name",
        labelAr: "اسم المقرض",
        labelEn: "Lender Name",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 0,
      },
      {
        slug: "lender_id",
        labelAr: "رقم هوية المقرض",
        labelEn: "Lender ID Number",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 1,
      },
      {
        slug: "borrower_name",
        labelAr: "اسم المقترض",
        labelEn: "Borrower Name",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 2,
      },
      {
        slug: "borrower_id",
        labelAr: "رقم هوية المقترض",
        labelEn: "Borrower ID Number",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 3,
      },
      {
        slug: "has_guarantor",
        labelAr: "هل يوجد كفيل للقرض؟",
        labelEn: "Is there a loan guarantor?",
        fieldType: "boolean",
        isRequired: false,
        stepNumber: 1,
        sortOrder: 4,
      },
      {
        slug: "guarantor_name",
        labelAr: "اسم الكفيل",
        labelEn: "Guarantor Name",
        fieldType: "text",
        isRequired: false,
        stepNumber: 1,
        sortOrder: 5,
        dependsOn: "has_guarantor",
        dependsOnValue: "true",
      },
      {
        slug: "guarantor_id",
        labelAr: "رقم هوية الكفيل",
        labelEn: "Guarantor ID Number",
        fieldType: "text",
        isRequired: false,
        stepNumber: 1,
        sortOrder: 6,
        dependsOn: "has_guarantor",
        dependsOnValue: "true",
      },
      // Step 2: Loan Details
      {
        slug: "loan_amount",
        labelAr: "مبلغ القرض (درهم)",
        labelEn: "Loan Amount (AED)",
        fieldType: "number",
        isRequired: true,
        validationRule: "positive_number",
        stepNumber: 2,
        sortOrder: 0,
      },
      {
        slug: "loan_purpose",
        labelAr: "غرض القرض",
        labelEn: "Loan Purpose",
        fieldType: "textarea",
        isRequired: true,
        helpTextAr: "يُنصح بتحديد الغرض بوضوح لأنه يؤثر في القانون الواجب التطبيق",
        helpTextEn:
          "It is recommended to clearly specify the purpose as it affects applicable law",
        stepNumber: 2,
        sortOrder: 1,
      },
      {
        slug: "delivery_method",
        labelAr: "طريقة تسليم القرض",
        labelEn: "Loan Delivery Method",
        fieldType: "select",
        options: [
          { value: "cash", labelAr: "نقدي", labelEn: "Cash" },
          { value: "bank_transfer", labelAr: "تحويل بنكي", labelEn: "Bank Transfer" },
          { value: "cheque", labelAr: "شيك", labelEn: "Cheque" },
        ],
        isRequired: true,
        stepNumber: 2,
        sortOrder: 2,
      },
      // Step 3: Repayment
      {
        slug: "repayment_schedule",
        labelAr: "جدول السداد",
        labelEn: "Repayment Schedule",
        fieldType: "select",
        options: [
          { value: "lump_sum", labelAr: "دفعة واحدة", labelEn: "Lump sum" },
          { value: "monthly", labelAr: "أقساط شهرية", labelEn: "Monthly installments" },
          { value: "quarterly", labelAr: "أقساط فصلية", labelEn: "Quarterly installments" },
          { value: "custom", labelAr: "جدول مخصص", labelEn: "Custom schedule" },
        ],
        isRequired: true,
        stepNumber: 3,
        sortOrder: 0,
      },
      {
        slug: "repayment_start",
        labelAr: "تاريخ بدء السداد",
        labelEn: "Repayment Start Date",
        fieldType: "date",
        isRequired: true,
        stepNumber: 3,
        sortOrder: 1,
      },
      {
        slug: "repayment_end",
        labelAr: "تاريخ انتهاء السداد",
        labelEn: "Repayment End Date",
        fieldType: "date",
        isRequired: true,
        stepNumber: 3,
        sortOrder: 2,
      },
      {
        slug: "has_interest",
        labelAr: "هل يتضمن القرض فائدة أو عائداً؟",
        labelEn: "Does the loan include interest or return?",
        fieldType: "boolean",
        isRequired: false,
        stepNumber: 3,
        sortOrder: 3,
        helpTextAr:
          "تحذير: في بعض الحالات، قد تكون الفائدة غير قابلة للتنفيذ وفق القانون الإماراتي. يُنصح بمراجعة محامٍ.",
        helpTextEn:
          "Warning: In some cases, interest may not be enforceable under UAE law. Lawyer review recommended.",
      },
      {
        slug: "interest_rate",
        labelAr: "نسبة الفائدة السنوية %",
        labelEn: "Annual Interest Rate %",
        fieldType: "number",
        isRequired: false,
        stepNumber: 3,
        sortOrder: 4,
        dependsOn: "has_interest",
        dependsOnValue: "true",
      },
      {
        slug: "early_payment_penalty",
        labelAr: "هل يوجد غرامة على السداد المبكر؟",
        labelEn: "Is there a prepayment penalty?",
        fieldType: "boolean",
        isRequired: false,
        defaultValue: "false",
        stepNumber: 3,
        sortOrder: 5,
      },
      {
        slug: "late_payment_penalty",
        labelAr: "غرامة التأخير (نسبة من القسط المتأخر %)",
        labelEn: "Late Payment Penalty (% of overdue installment)",
        fieldType: "number",
        isRequired: false,
        defaultValue: "3",
        stepNumber: 3,
        sortOrder: 6,
      },
      // Step 4: Collateral & Security
      {
        slug: "has_collateral",
        labelAr: "هل يوجد ضمان عيني (رهن/حجز)؟",
        labelEn: "Is there collateral (mortgage/lien)?",
        fieldType: "boolean",
        isRequired: false,
        stepNumber: 4,
        sortOrder: 0,
      },
      {
        slug: "collateral_description",
        labelAr: "وصف الضمان العيني",
        labelEn: "Collateral Description",
        fieldType: "textarea",
        isRequired: false,
        stepNumber: 4,
        sortOrder: 1,
        dependsOn: "has_collateral",
        dependsOnValue: "true",
      },
      {
        slug: "grace_period_days",
        labelAr: "فترة السماح للتأخير (بالأيام)",
        labelEn: "Grace Period for Late Payment (days)",
        fieldType: "number",
        isRequired: false,
        defaultValue: "15",
        stepNumber: 4,
        sortOrder: 2,
      },
    ],
  },

  // ==================================================================
  // 6. NON-DISCLOSURE AGREEMENT (اتفاقية عدم الإفصاح)
  // ==================================================================
  {
    slug: "non-disclosure-agreement",
    nameAr: "اتفاقية عدم الإفصاح",
    nameEn: "Non-Disclosure Agreement (NDA)",
    descriptionAr:
      "اتفاقية عدم إفصاح (سرية) لحماية المعلومات الحساسة بين الأطراف. مناسبة كبداية منخفضة المخاطر.",
    descriptionEn:
      "A non-disclosure agreement to protect sensitive information between parties. Low-risk starting point.",
    category: "nda",
    riskLevel: "low",
    icon: "ShieldCheck",
    version: "1.0",
    legalBasisAr: "قانون المعاملات المدنية الاتحادي (مرسوم بقانون 25/2025) — حسن النية وانعقاد العقد (المادتان 121 و125)",
    legalBasisEn: "Federal Civil Transactions Law (Decree-Law 25/2025) — good faith and contract formation (Articles 121 & 125)",
    fields: [
      // Step 1: Parties
      {
        slug: "disclosing_party_name",
        labelAr: "اسم الطرف المفصِح (صاحب المعلومات)",
        labelEn: "Disclosing Party Name",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 0,
      },
      {
        slug: "disclosing_party_id",
        labelAr: "رقم هوية الطرف المفصِح",
        labelEn: "Disclosing Party ID",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 1,
      },
      {
        slug: "receiving_party_name",
        labelAr: "اسم الطرف المتلقي",
        labelEn: "Receiving Party Name",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 2,
      },
      {
        slug: "receiving_party_id",
        labelAr: "رقم هوية الطرف المتلقي",
        labelEn: "Receiving Party ID",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 3,
      },
      // Step 2: Purpose & Scope
      {
        slug: "purpose",
        labelAr: "الغرض من الإفصاح عن المعلومات",
        labelEn: "Purpose of Information Disclosure",
        fieldType: "textarea",
        isRequired: true,
        helpTextAr:
          "حدد الغرض بوضوح لتحديد نطاق الاتفاقية",
        helpTextEn: "Clearly specify the purpose to define the scope of the agreement",
        stepNumber: 2,
        sortOrder: 0,
      },
      {
        slug: "confidential_info_description",
        labelAr: "وصف المعلومات السرية",
        labelEn: "Description of Confidential Information",
        fieldType: "textarea",
        isRequired: true,
        stepNumber: 2,
        sortOrder: 1,
      },
      {
        slug: "info_type",
        labelAr: "نوع المعلومات",
        labelEn: "Type of Information",
        fieldType: "multiselect",
        options: [
          { value: "technical", labelAr: "تقنية / برمجيات", labelEn: "Technical / Software" },
          { value: "financial", labelAr: "مالية", labelEn: "Financial" },
          { value: "business", labelAr: "تجارية / استراتيجية", labelEn: "Business / Strategic" },
          { value: "customer", labelAr: "بيانات عملاء", labelEn: "Customer Data" },
          { value: "trade_secrets", labelAr: "أسرار تجارية", labelEn: "Trade Secrets" },
          { value: "personal", labelAr: "بيانات شخصية", labelEn: "Personal Data" },
        ],
        isRequired: true,
        stepNumber: 2,
        sortOrder: 2,
      },
      // Step 3: Duration & Terms
      {
        slug: "confidentiality_period",
        labelAr: "مدة السرية",
        labelEn: "Confidentiality Period",
        fieldType: "select",
        options: [
          { value: "1", labelAr: "سنة واحدة", labelEn: "1 year" },
          { value: "2", labelAr: "سنتان", labelEn: "2 years" },
          { value: "3", labelAr: "3 سنوات", labelEn: "3 years" },
          { value: "5", labelAr: "5 سنوات", labelEn: "5 years" },
          { value: "indefinite", labelAr: "غير محددة", labelEn: "Indefinite" },
        ],
        isRequired: true,
        defaultValue: "2",
        stepNumber: 3,
        sortOrder: 0,
      },
      {
        slug: "return_or_destroy",
        labelAr: "الالتزام بإعادة أو حذف المعلومات عند انتهاء الاتفاقية",
        labelEn: "Obligation to return or destroy information at end of agreement",
        fieldType: "select",
        options: [
          { value: "return", labelAr: "إعادة المعلومات", labelEn: "Return information" },
          { value: "destroy", labelAr: "حذف وتدمير المعلومات", labelEn: "Destroy information" },
          { value: "return_and_destroy", labelAr: "إعادة النسخ الورقية وحذف الإلكترونية", labelEn: "Return paper, destroy electronic" },
        ],
        isRequired: true,
        defaultValue: "return_and_destroy",
        stepNumber: 3,
        sortOrder: 1,
      },
      {
        slug: "penalty_for_breach",
        labelAr: "التعويض عن الإخلال (درهم)",
        labelEn: "Breach Penalty (AED)",
        fieldType: "number",
        isRequired: false,
        stepNumber: 3,
        sortOrder: 2,
        helpTextAr: "مبلغ التعويض الاتفاقي في حال الإخلال بالاتفاقية. يُنصح بتحديد مبلغ معقول",
        helpTextEn:
          "Agreed penalty amount in case of breach. A reasonable amount is recommended",
      },
      {
        slug: "jurisdiction",
        labelAr: "الاختصاص القضائي",
        labelEn: "Jurisdiction",
        fieldType: "select",
        options: [
          { value: "dubai", labelAr: "محكمة دبي", labelEn: "Dubai Court" },
          { value: "zarqa", labelAr: "محكمة الشارقة", labelEn: "Sharjah Court" },
          { value: "irbid", labelAr: "محكمة العين", labelEn: "Al Ain Court" },
          { value: "agreed", labelAr: "يُتفق عليه لاحقاً", labelEn: "To be agreed" },
        ],
        isRequired: true,
        defaultValue: "dubai",
        stepNumber: 3,
        sortOrder: 3,
      },
    ],
  },

  // ==================================================================
  // 7. PAYMENT RECEIPT (إيصال استلام)
  // ==================================================================
  {
    slug: "receipt",
    nameAr: "إيصال استلام",
    nameEn: "Payment Receipt",
    descriptionAr:
      "إيصال يثبت استلام مبلغ مالي من طرف لآخر، ويُستخدم كإثبات على الدفع.",
    descriptionEn:
      "A receipt proving the receipt of a monetary amount from one party to another, used as proof of payment.",
    category: "receipt",
    riskLevel: "low",
    icon: "Banknote",
    version: "1.0",
    legalBasisAr: "قانون الإثبات في المعاملات المدنية والتجارية الاتحادي (35/2022) — الأدلة والمحررات",
    legalBasisEn: "Federal Evidence Law in Civil and Commercial Transactions (35/2022) — evidence and instruments",
    fields: [
      // Step 1: Payment Details
      {
        slug: "payer_name",
        labelAr: "اسم الدافع",
        labelEn: "Payer Name",
        helpTextAr: "الشخص أو الجهة التي دفعت المبلغ",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 0,
      },
      {
        slug: "payer_id",
        labelAr: "رقم هوية الدافع",
        labelEn: "Payer ID",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 1,
      },
      {
        slug: "receiver_name",
        labelAr: "اسم المستلم",
        labelEn: "Receiver Name",
        helpTextAr: "الشخص أو الجهة التي استلمت المبلغ",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 2,
      },
      {
        slug: "receiver_id",
        labelAr: "رقم هوية المستلم",
        labelEn: "Receiver ID",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 3,
      },
      {
        slug: "amount",
        labelAr: "المبلغ",
        labelEn: "Amount",
        helpTextAr: "المبلغ المدفوع بالدرهم الإماراتي",
        fieldType: "number",
        validationRule: "positive_number",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 4,
      },
      {
        slug: "purpose",
        labelAr: "الغرض من الدفع",
        labelEn: "Purpose of Payment",
        helpTextAr: "سبب الدفع أو وصف المعاملة",
        fieldType: "textarea",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 5,
      },
      {
        slug: "payment_method",
        labelAr: "طريقة الدفع",
        labelEn: "Payment Method",
        fieldType: "select",
        options: [
          { value: "cash", labelAr: "نقداً", labelEn: "Cash" },
          { value: "bank_transfer", labelAr: "تحويل بنكي", labelEn: "Bank Transfer" },
          { value: "cheque", labelAr: "شيك", labelEn: "Cheque" },
          { value: "payment", labelAr: "محفظة إلكترونية / بوابة دفع", labelEn: "E-wallet / payment gateway" },
        ],
        isRequired: true,
        stepNumber: 1,
        sortOrder: 6,
      },
      {
        slug: "payment_date",
        labelAr: "تاريخ الدفع",
        labelEn: "Payment Date",
        fieldType: "date",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 7,
      },
      // Step 2: Additional Details
      {
        slug: "reference_number",
        labelAr: "رقم المرجع",
        labelEn: "Reference Number",
        helpTextAr: "رقم الشيك أو تحويل بنكي أو أي مرجع آخر",
        fieldType: "text",
        isRequired: false,
        stepNumber: 2,
        sortOrder: 0,
      },
      {
        slug: "additional_notes",
        labelAr: "ملاحظات إضافية",
        labelEn: "Additional Notes",
        fieldType: "textarea",
        isRequired: false,
        stepNumber: 2,
        sortOrder: 1,
      },
    ],
  },

  // ==================================================================
  // 8. LATE PAYMENT NOTICE (إشعار تأخر)
  // ==================================================================
  {
    slug: "late-payment-notice",
    nameAr: "إشعار تأخر عن الدفع",
    nameEn: "Late Payment Notice",
    descriptionAr:
      "إشعار رسمي يُرسل للطرف المتأخر عن الدفع، يحدد المبلغ المستحق ومدة التأخير والفائدة/الغرامة المترتبة.",
    descriptionEn:
      "An official notice sent to a party with overdue payment, specifying the amount due, delay period, and applicable interest/penalty.",
    category: "notice",
    riskLevel: "medium",
    icon: "AlertTriangle",
    version: "1.0",
    legalBasisAr: "قانون المعاملات المدنية الاتحادي (مرسوم بقانون 25/2025) — أحكام الالتزامات والتعويض",
    legalBasisEn: "Federal Civil Transactions Law (Decree-Law 25/2025) — obligations and compensation",
    fields: [
      // Step 1: Creditor Info
      {
        slug: "creditor_name",
        labelAr: "اسم صاحب الحق",
        labelEn: "Creditor Name",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 0,
      },
      {
        slug: "creditor_id",
        labelAr: "رقم هوية صاحب الحق",
        labelEn: "Creditor ID",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 1,
      },
      {
        slug: "creditor_address",
        labelAr: "عنوان صاحب الحق",
        labelEn: "Creditor Address",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 2,
      },
      {
        slug: "debtor_name",
        labelAr: "اسم المدين",
        labelEn: "Debtor Name",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 3,
      },
      {
        slug: "debtor_id",
        labelAr: "رقم هوية المدين",
        labelEn: "Debtor ID",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 4,
      },
      {
        slug: "debtor_address",
        labelAr: "عنوان المدين",
        labelEn: "Debtor Address",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 5,
      },
      // Step 2: Debt Details
      {
        slug: "original_amount",
        labelAr: "المبلغ الأصلي المستحق",
        labelEn: "Original Amount Due",
        fieldType: "number",
        validationRule: "positive_number",
        isRequired: true,
        stepNumber: 2,
        sortOrder: 0,
      },
      {
        slug: "currency",
        labelAr: "العملة",
        labelEn: "Currency",
        fieldType: "select",
        options: [
          { value: "aed", labelAr: "درهم إماراتي", labelEn: "AED" },
          { value: "usd", labelAr: "دولار أمريكي", labelEn: "USD" },
          { value: "eur", labelAr: "يورو", labelEn: "EUR" },
        ],
        isRequired: true,
        stepNumber: 2,
        sortOrder: 1,
      },
      {
        slug: "due_date",
        labelAr: "تاريخ الاستحقاق الأصلي",
        labelEn: "Original Due Date",
        fieldType: "date",
        isRequired: true,
        stepNumber: 2,
        sortOrder: 2,
      },
      {
        slug: "days_late",
        labelAr: "عدد أيام التأخير",
        labelEn: "Days Late",
        helpTextAr: "عدد الأيام المنقضية منذ تاريخ الاستحقاق",
        fieldType: "number",
        validationRule: "positive_number",
        isRequired: true,
        stepNumber: 2,
        sortOrder: 3,
      },
      {
        slug: "late_penalty_percent",
        labelAr: "نسبة الغرامة التأخيرية %",
        labelEn: "Late Penalty %",
        helpTextAr:
          "نسبة الفائدة/الغرامة التأخيرية المتفق عليها. إذا لم يُتفق، تُطبق الفائدة القانونية (9%)",
        fieldType: "number",
        isRequired: false,
        stepNumber: 2,
        sortOrder: 4,
      },
      {
        slug: "total_due",
        labelAr: "الإجمالي المستحق",
        labelEn: "Total Amount Due",
        helpTextAr: "المبلغ الأصلي مضافاً إليه الغرامة التأخيرية",
        fieldType: "number",
        validationRule: "positive_number",
        isRequired: true,
        stepNumber: 2,
        sortOrder: 5,
      },
      {
        slug: "subject_matter",
        labelAr: "موضوع الدين",
        labelEn: "Subject Matter",
        helpTextAr: "سبب الدين (عقد إيجار، قرض، خدمات، إلخ)",
        fieldType: "textarea",
        isRequired: true,
        stepNumber: 2,
        sortOrder: 6,
      },
      // Step 3: Required Actions
      {
        slug: "demand_action",
        labelAr: "الإجراء المطلوب",
        labelEn: "Required Action",
        fieldType: "select",
        options: [
          { value: "immediate_payment", labelAr: "الدفع الفوري خلال 7 أيام", labelEn: "Immediate payment within 7 days" },
          { value: "installment", labelAr: "طلب تقسيط المبلغ", labelEn: "Request installment plan" },
          { value: "legal_action", labelAr: "نوى اللجوء للقضاء", labelEn: "Intend to take legal action" },
          { value: "negotiate", labelAr: "فتح باب التفاوض", labelEn: "Open negotiation" },
        ],
        isRequired: true,
        stepNumber: 3,
        sortOrder: 0,
      },
      {
        slug: "response_deadline",
        labelAr: "مهلة الرد",
        labelEn: "Response Deadline",
        helpTextAr: "الموعد النهائي للمدين للرد أو الدفع قبل اتخاذ إجراءات إضافية",
        fieldType: "date",
        isRequired: true,
        stepNumber: 3,
        sortOrder: 1,
      },
      {
        slug: "additional_notes",
        labelAr: "ملاحظات إضافية",
        labelEn: "Additional Notes",
        fieldType: "textarea",
        isRequired: false,
        stepNumber: 3,
        sortOrder: 2,
      },
    ],
  },

  // ==================================================================
  // 9. CONTRACT AMENDMENT (ملحق تعديل عقد)
  // ==================================================================
  {
    slug: "contract-amendment",
    nameAr: "ملحق تعديل عقد",
    nameEn: "Contract Amendment",
    descriptionAr:
      "ملحق لتعديل بند أو أكثر من عقد سابق مبرم بين طرفين، مع الاحتفاظ بباقي شروط العقد الأصلي.",
    descriptionEn:
      "An addendum to amend one or more clauses of a prior contract between two parties, keeping all other terms of the original contract intact.",
    category: "amendment",
    riskLevel: "medium",
    icon: "FileText",
    version: "1.0",
    legalBasisAr: "قانون المعاملات المدنية الاتحادي (مرسوم بقانون 25/2025) — انعقاد العقد وتعديله بالتراضي (المادة 125)",
    legalBasisEn: "Federal Civil Transactions Law (Decree-Law 25/2025) — conclusion and amendment by agreement (Article 125)",
    fields: [
      // Step 1: Original Contract Info
      {
        slug: "original_contract_number",
        labelAr: "رقم العقد الأصلي",
        labelEn: "Original Contract Number",
        helpTextAr: "رقم العقد الموجود لديك الذي تريد تعديله",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 0,
      },
      {
        slug: "original_contract_date",
        labelAr: "تاريخ العقد الأصلي",
        labelEn: "Original Contract Date",
        fieldType: "date",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 1,
      },
      {
        slug: "party1_name",
        labelAr: "الطرف الأول",
        labelEn: "Party 1 Name",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 2,
      },
      {
        slug: "party1_id",
        labelAr: "رقم هوية الطرف الأول",
        labelEn: "Party 1 ID",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 3,
      },
      {
        slug: "party2_name",
        labelAr: "الطرف الثاني",
        labelEn: "Party 2 Name",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 4,
      },
      {
        slug: "party2_id",
        labelAr: "رقم هوية الطرف الثاني",
        labelEn: "Party 2 ID",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 5,
      },
      // Step 2: Amendments
      {
        slug: "amendment_description",
        labelAr: "وصف التعديل",
        labelEn: "Amendment Description",
        helpTextAr: "اشرح بوضوح ما الذي يتم تعديله ولماذا",
        fieldType: "textarea",
        isRequired: true,
        stepNumber: 2,
        sortOrder: 0,
      },
      {
        slug: "amended_clause",
        labelAr: "البند المُعدَّل",
        labelEn: "Clause Being Amended",
        helpTextAr: "رقم أو عنوان البند في العقد الأصلي",
        fieldType: "text",
        isRequired: true,
        stepNumber: 2,
        sortOrder: 1,
      },
      {
        slug: "old_text",
        labelAr: "النص القديم",
        labelEn: "Old Text",
        helpTextAr: "انسخ النص الحالي للبند كما هو في العقد الأصلي",
        fieldType: "textarea",
        isRequired: true,
        stepNumber: 2,
        sortOrder: 2,
      },
      {
        slug: "new_text",
        labelAr: "النص الجديد",
        labelEn: "New Text",
        helpTextAr: "أدخل النص الجديد المطلوب",
        fieldType: "textarea",
        isRequired: true,
        stepNumber: 2,
        sortOrder: 3,
      },
      {
        slug: "effective_date",
        labelAr: "تاريخ نفاذ التعديل",
        labelEn: "Amendment Effective Date",
        fieldType: "date",
        isRequired: true,
        stepNumber: 2,
        sortOrder: 4,
      },
      // Step 3: Confirmations
      {
        slug: "other_clauses_unchanged",
        labelAr: "باقي الشروط تبقى كما هي",
        labelEn: "All other clauses remain unchanged",
        helpTextAr: "تأكيد أن باقي بنود العقد الأصلي سارية",
        fieldType: "boolean",
        defaultValue: "true",
        isRequired: true,
        stepNumber: 3,
        sortOrder: 0,
      },
      {
        slug: "amendment_count",
        labelAr: "رقم هذا الملحق",
        labelEn: "Amendment Number",
        helpTextAr: "إذا كان هناك ملاحق سابقة، أدخل رقم هذا الملحق (مثلاً: 2)",
        fieldType: "number",
        isRequired: false,
        stepNumber: 3,
        sortOrder: 1,
      },
      {
        slug: "additional_notes",
        labelAr: "شروط إضافية",
        labelEn: "Additional Terms",
        fieldType: "textarea",
        isRequired: false,
        stepNumber: 3,
        sortOrder: 2,
      },
    ],
  },

  // ==================================================================
  // 10. CONTRACT TERMINATION NOTICE (إشعار إنهاء عقد)
  // ==================================================================
  {
    slug: "contract-termination",
    nameAr: "إشعار إنهاء عقد",
    nameEn: "Contract Termination Notice",
    descriptionAr:
      "إشعار رسمي بإنهاء عقد قائم بين طرفين، مع تحديد الأسباب والمهلة والتزامات ما بعد الإنهاء.",
    descriptionEn:
      "An official notice terminating an existing contract between two parties, specifying reasons, notice period, and post-termination obligations.",
    category: "termination",
    riskLevel: "medium",
    icon: "AlertCircle",
    version: "1.0",
    legalBasisAr: "قانون المعاملات المدنية الاتحادي (مرسوم بقانون 25/2025) — أحكام العقود والالتزامات",
    legalBasisEn: "Federal Civil Transactions Law (Decree-Law 25/2025) — contracts and obligations",
    fields: [
      // Step 1: Contract Info
      {
        slug: "original_contract_number",
        labelAr: "رقم العقد",
        labelEn: "Contract Number",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 0,
      },
      {
        slug: "original_contract_date",
        labelAr: "تاريخ العقد",
        labelEn: "Contract Date",
        fieldType: "date",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 1,
      },
      {
        slug: "terminating_party_name",
        labelAr: "اسم الطرف المنهي",
        labelEn: "Terminating Party Name",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 2,
      },
      {
        slug: "terminating_party_id",
        labelAr: "رقم هوية الطرف المنهي",
        labelEn: "Terminating Party ID",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 3,
      },
      {
        slug: "other_party_name",
        labelAr: "اسم الطرف الآخر",
        labelEn: "Other Party Name",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 4,
      },
      {
        slug: "other_party_id",
        labelAr: "رقم هوية الطرف الآخر",
        labelEn: "Other Party ID",
        fieldType: "text",
        isRequired: true,
        stepNumber: 1,
        sortOrder: 5,
      },
      // Step 2: Termination Details
      {
        slug: "termination_reason",
        labelAr: "سبب الإنهاء",
        labelEn: "Termination Reason",
        fieldType: "select",
        options: [
          { value: "expiry", labelAr: "انتهاء المدة", labelEn: "Contract expiry" },
          { value: "breach", labelAr: "إخلال بالالتزامات", labelEn: "Breach of obligations" },
          { value: "mutual", labelAr: "اتفاق الطرفين", labelEn: "Mutual agreement" },
          { value: "force_majeure", labelAr: "قوة قاهرة", labelEn: "Force majeure" },
          { value: "unilateral", labelAr: "إنهاء طرف واحد", labelEn: "Unilateral termination" },
        ],
        isRequired: true,
        stepNumber: 2,
        sortOrder: 0,
      },
      {
        slug: "termination_date",
        labelAr: "تاريخ نفاذ الإنهاء",
        labelEn: "Termination Effective Date",
        helpTextAr: "التاريخ الذي يبدأ فيه الإنهاء سارياً. يجب مراعاة مهلة الإخطار المتفق عليها في العقد.",
        fieldType: "date",
        isRequired: true,
        stepNumber: 2,
        sortOrder: 1,
      },
      {
        slug: "reason_details",
        labelAr: "تفاصيل السبب",
        labelEn: "Reason Details",
        helpTextAr: "اشرح سبب الإنهاء بالتفصيل",
        fieldType: "textarea",
        isRequired: true,
        stepNumber: 2,
        sortOrder: 2,
      },
      {
        slug: "outstanding_obligations",
        labelAr: "الالتزامات المعلقة",
        labelEn: "Outstanding Obligations",
        helpTextAr: "اذكر أي التزامات مالية أو عينية لم تُنفذ بعد (مبالغ مستحقة، أعمال لم تُنجز، إلخ)",
        fieldType: "textarea",
        isRequired: true,
        stepNumber: 2,
        sortOrder: 3,
      },
      // Step 3: Post-Termination
      {
        slug: "final_settlement",
        labelAr: "المبلغ المطلوب تسويته",
        labelEn: "Final Settlement Amount",
        helpTextAr: "إذا كان هناك مبلغ مستحق يجب تسويته",
        fieldType: "number",
        validationRule: "positive_number",
        isRequired: false,
        stepNumber: 3,
        sortOrder: 0,
      },
      {
        slug: "handover_date",
        labelAr: "تاريخ تسليم المعاملة / البضاعة",
        labelEn: "Handover Date",
        helpTextAr: "تاريخ تسليم أي مستندات أو بضاعة أو ممتلكات",
        fieldType: "date",
        isRequired: false,
        stepNumber: 3,
        sortOrder: 1,
      },
      {
        slug: "confidentiality_continues",
        labelAr: "استمرار التزام السرية",
        labelEn: "Confidentiality continues",
        fieldType: "boolean",
        defaultValue: "true",
        isRequired: true,
        stepNumber: 3,
        sortOrder: 2,
      },
      {
        slug: "dispute_resolution",
        labelAr: "آلية حل النزاعات",
        labelEn: "Dispute Resolution",
        fieldType: "select",
        options: [
          { value: "amicable", labelAr: "حل ودّي", labelEn: "Amicable settlement" },
          { value: "court", labelAr: "اللجوء للمحاكم", labelEn: "Court litigation" },
          { value: "arbitration", labelAr: "تحكيم", labelEn: "Arbitration" },
          { value: "none", labelAr: "لا يوجد نزاع متوقع", labelEn: "No dispute expected" },
        ],
        isRequired: true,
        stepNumber: 3,
        sortOrder: 3,
      },
      {
        slug: "additional_notes",
        labelAr: "ملاحظات إضافية",
        labelEn: "Additional Notes",
        fieldType: "textarea",
        isRequired: false,
        stepNumber: 3,
        sortOrder: 4,
      },
    ],
  },
];

// Helper to get a template by slug
export function getTemplateBySlug(slug: string): ContractTemplateDef | undefined {
  return contractTemplates.find((t) => t.slug === slug);
}

// Helper to get fields grouped by step number
export function getFieldsByStep(
  template: ContractTemplateDef,
  stepNumber: number,
  answers?: Record<string, string>,
): ContractFieldDef[] {
  return template.fields
    .filter((f) => {
      if (f.stepNumber !== stepNumber) return false;
      if (f.dependsOn) {
        const parentValue = answers?.[f.dependsOn];
        if (parentValue !== f.dependsOnValue) return false;
      }
      return true;
    })
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

// Get the total number of steps for a template
export function getTemplateSteps(template: ContractTemplateDef): number {
  return Math.max(...template.fields.map((f) => f.stepNumber));
}

// Get step labels for a template
export function getStepLabels(
  template: ContractTemplateDef,
  locale: "ar" | "en",
): Record<number, string> {
  const category = template.category;
  const steps: Record<string, Record<string, Record<number, string>>> = {
    rental: {
      ar: { 1: "بيانات العقار", 2: "بيانات الأطراف", 3: "الأجرة والدفع", 4: "المدة والإنهاء", 5: "شروط إضافية" },
      en: { 1: "Property Info", 2: "Parties", 3: "Rent & Payment", 4: "Duration & Termination", 5: "Additional Terms" },
    },
    employment: {
      ar: { 1: "بيانات صاحب العمل", 2: "بيانات العامل", 3: "الوظيفة", 4: "الأجر والبدلات", 5: "شروط العمل" },
      en: { 1: "Employer Info", 2: "Employee Info", 3: "Job Details", 4: "Salary & Allowances", 5: "Working Conditions" },
    },
    contracting: {
      ar: { 1: "بيانات الأطراف", 2: "تفاصيل المشروع", 3: "القيمة والدفع", 4: "المدة والغرامات" },
      en: { 1: "Parties", 2: "Project Details", 3: "Value & Payment", 4: "Timeline & Penalties" },
    },
    services: {
      ar: { 1: "بيانات الأطراف", 2: "نطاق الخدمة", 3: "الأتعاب", 4: "شروط العقد" },
      en: { 1: "Parties", 2: "Service Scope", 3: "Fees", 4: "Contract Terms" },
    },
    loan: {
      ar: { 1: "بيانات الأطراف", 2: "تفاصيل القرض", 3: "السداد", 4: "الضمانات" },
      en: { 1: "Parties", 2: "Loan Details", 3: "Repayment", 4: "Collateral" },
    },
    nda: {
      ar: { 1: "بيانات الأطراف", 2: "الغرض والنطاق", 3: "المدة والشروط" },
      en: { 1: "Parties", 2: "Purpose & Scope", 3: "Duration & Terms" },
    },
    receipt: {
      ar: { 1: "بيانات المبلغ", 2: "تفاصيل إضافية" },
      en: { 1: "Payment Details", 2: "Additional Details" },
    },
    notice: {
      ar: { 1: "بيانات صاحب الحق", 2: "تفاصيل الدين", 3: "الإجراءات المطلوبة" },
      en: { 1: "Creditor Info", 2: "Debt Details", 3: "Required Actions" },
    },
    amendment: {
      ar: { 1: "بيانات العقد الأصلي", 2: "التعديلات المطلوبة", 3: "تأكيدات" },
      en: { 1: "Original Contract Info", 2: "Amendments", 3: "Confirmations" },
    },
    termination: {
      ar: { 1: "بيانات العقد", 2: "أسباب الإنهاء", 3: "التزامات ما بعد الإنهاء" },
      en: { 1: "Contract Info", 2: "Termination Details", 3: "Post-Termination" },
    },
  };
  return steps[category]?.[locale] ?? {};
}

// Risk assessment for a template
export function assessRisk(
  template: ContractTemplateDef,
  answers: Record<string, string>,
): { level: RiskLevel; factors: string[] } {
  const factors: string[] = [];
  let level = template.riskLevel;

  // Category-specific risk escalation
  if (template.category === "rental") {
    if (answers.property_type === "shop" || answers.property_type === "warehouse") {
      factors.push("عقار تجاري - قد يحتاج توثيق خاص");
      level = "high";
    }
    if (answers.duration_months && parseInt(answers.duration_months) >= 36) {
      factors.push("مدة إيجار طويلة (3+ سنوات)");
      if (level === "low") level = "medium";
    }
    if (answers.monthly_rent && parseInt(answers.monthly_rent) >= 2000) {
      factors.push("أجرة شهرية مرتفعة");
      if (level === "low") level = "medium";
    }
  }

  if (template.category === "employment") {
    if (answers.contract_type === "task_based") {
      factors.push("عقد عمل محدد بمهمة - يحتاج توضيح نطاق واضح");
    }
    if (answers.annual_leave === "14") {
      factors.push("إجازة سنوية 14 يوماً - الحد الأدنى القانوني. تحقق من ملاءمته لطبيعة العمل");
    }
  }

  if (template.category === "contracting") {
    if (answers.total_value && parseInt(answers.total_value) >= 50000) {
      factors.push("قيمة عقد عالية - يُنصح بشدة بمراجعة محامٍ ومهندس");
      level = "high";
    }
    if (answers.has_plans === "false") {
      factors.push("لا توجد مخططات معتمدة - خطر نزاع على نطاق الأعمال");
    }
  }

  if (template.category === "loan") {
    if (answers.has_interest === "true") {
      factors.push("القرض يتضمن فائدة - قد تكون محدودة القابلية للتنفيذ");
      level = "high";
    }
    if (answers.has_collateral === "true") {
      factors.push("يوجد ضمان عيني - يحتاج صياغة وتوثيق متخصص");
      level = "high";
    }
    if (answers.loan_amount && parseInt(answers.loan_amount) >= 10000) {
      factors.push("مبلغ قرض مرتفع");
      if (level === "medium") level = "high";
    }
  }

  if (template.category === "receipt") {
    // Payment receipts are always low risk
    level = "low";
  }

  if (template.category === "notice") {
    if (answers.demand_action === "legal_action") {
      factors.push("نية اللجوء للقضاء - يُنصح باستشارة محامٍ");
      level = "high";
    } else if (answers.days_late && parseInt(answers.days_late) > 90) {
      factors.push("تأخير أكثر من 90 يوماً - قد يستوجب إجراءات قانونية");
      level = "medium";
    }
    if (answers.total_due && parseFloat(answers.total_due) > 5000) {
      if (level === "low") level = "medium";
      if (!factors.includes("مبلغ مستحق مرتفع")) {
        factors.push("مبلغ مستحق مرتفع");
      }
    }
  }

  if (template.category === "amendment") {
    if (answers.amendment_count && parseInt(answers.amendment_count) >= 3) {
      factors.push("عدد ملاحق تعديل كثير (3+) - قد يشير إلى عدم استقرار العقد");
      level = "high";
    } else {
      level = "medium";
    }
  }

  if (template.category === "termination") {
    if (answers.termination_reason === "breach") {
      factors.push("إنهاء بسبب الإخلال - احتمال نزاع قانوني");
      level = "high";
    } else if (
      answers.dispute_resolution === "court" ||
      answers.dispute_resolution === "arbitration"
    ) {
      factors.push("آلية حل نزاع رسمية (محاكم/تحكيم) - يُنصح باستشارة محامٍ");
      level = "high";
    } else {
      level = "medium";
    }
  }

  return { level, factors };
}
