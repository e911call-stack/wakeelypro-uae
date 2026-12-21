// Contract HTML generation engine
// Converts template + answers into a complete Arabic legal document HTML
import { ContractTemplateDef, ContractFieldDef, assessRisk } from "./templates";
import type { RiskLevel } from "./templates";

export interface GeneratedContract {
  html: string;
  riskLevel: RiskLevel;
  riskFactors: string[];
  lawyerReviewRecommended: boolean;
}

function getOptionLabel(
  field: ContractFieldDef,
  value: string,
  locale: "ar" | "en",
): string {
  if (!field.options) return value;
  const opt = field.options.find((o) => o.value === value);
  if (!opt) return value;
  return locale === "ar" ? opt.labelAr : opt.labelEn;
}
function getMultiselectLabels(
  field: ContractFieldDef,
  values: string[],
  locale: "ar" | "en",
): string {
  if (!field.options) return values.join(", ");
  return values
    .map((v) => getOptionLabel(field, v, locale))
    .join(", ");
}
function formatDate(dateStr: string): string {
  if (!dateStr) return "___/___/______";
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString("ar-AE", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  } catch {
    return dateStr;
  }
}
function formatCurrency(amount: string): string {
  if (!amount) return "_______";
  const num = parseFloat(amount);
  if (isNaN(num)) return amount;
  return `${num.toLocaleString("ar-AE")} درهم`;
}
/**
 * HTML-escape a value before it is interpolated into the contract document.
 *
 * Every user-controlled value in this module flows through a() (or through
 * helpers that receive a()'s output), so escaping here is the single choke
 * point that makes server-generated contract HTML safe to render. Without
 * it, a value like `<img src=x onerror=alert(1)>` typed into a wizard field
 * would be stored verbatim and executed in the browser of anyone viewing
 * the saved contract (stored XSS).
 *
 * Escapes the five HTML-sensitive characters: & < > " '
 */
function esc(value: unknown): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
function a(answers: Record<string, string>, key: string): string {
  return esc(answers[key] || "___");
}

/**
 * Wrap a generated contract body into the full standalone print document
 * (doctype + embedded print stylesheet + legal disclaimer). Shared by the
 * public generate endpoint and the save endpoint so both produce identical
 * documents.
 *
 * `templateName` is interpolated escaped even though it is server data —
 * cheap defense-in-depth.
 */
export function buildFullContractHtml(
  result: GeneratedContract,
  templateName: string,
  locale: "ar" | "en",
): string {
  const disclaimer = locale === "ar" ? DISCLAIMER_AR : DISCLAIMER_EN;
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <title>${esc(templateName)}</title>
  <style>${PRINT_STYLES}</style>
</head>
<body>
  ${result.html}
  <div class="disclaimer">
    <strong>تحذير مهم:</strong><br>
    ${disclaimer}
  </div>
</body>
</html>`;
}
function generateContractNumber(): string {
  const year = new Date().getFullYear();
  const rand = Math.floor(Math.random() * 9999)
    .toString()
    .padStart(4, "0");
  return `CT-${year}-${rand}`;
}
function clause(condition: boolean, text: string): string {
  return condition ? text : "";
}
// ==============================================================
// RENTAL CONTRACT GENERATOR
// ==============================================================
function generateRentalContract(
  template: ContractTemplateDef,
  answers: Record<string, string>,
): string {
  const propertyType = getOptionLabel(
    template.fields.find((f) => f.slug === "property_type")!,
    a(answers, "property_type"),
    "ar",
  );
  const propertyUse = getOptionLabel(
    template.fields.find((f) => f.slug === "property_use")!,
    a(answers, "property_use"),
    "ar",
  );
  const paymentMethod = getOptionLabel(
    template.fields.find((f) => f.slug === "payment_method")!,
    a(answers, "payment_method"),
    "ar",
  );
  const maintenanceType = getOptionLabel(
    template.fields.find((f) => f.slug === "maintenance_responsibility")!,
    a(answers, "maintenance_responsibility"),
    "ar",
  );
  const sublease = getOptionLabel(
    template.fields.find((f) => f.slug === "sublease_allowed")!,
    a(answers, "sublease_allowed"),
    "ar",
  );
  const mods = getOptionLabel(
    template.fields.find((f) => f.slug === "modifications_allowed")!,
    a(answers, "modifications_allowed"),
    "ar",
  );
  const endDate = new Date(a(answers, "start_date"));
  endDate.setMonth(endDate.getMonth() + parseInt(a(answers, "duration_months")) || 12);
  const startDateStr = formatDate(a(answers, "start_date"));
  const endDateStr = formatDate(endDate.toISOString());
  const today = formatDate(new Date().toISOString());
  return `
<div class="contract-page" dir="rtl" lang="ar">
  <div class="contract-header">
    <h1>عقد إيجار</h1>
    <p class="contract-number">رقم العقد: ${generateContractNumber()}</p>
    <p class="contract-date">تاريخ التوقيع: ${today}</p>
    <p class="contract-venue">دبي - دولة الإمارات العربية المتحدة</p>
  </div>

  <div class="contract-body">
    <div class="contract-section">
      <h2>المادة الأولى: تعريف العقد وأطرافه</h2>
      <p>
        تم الاتفاق بين كل من:
      </p>
      <p><strong>أولاً - المالك (الجهة المؤجرة):</strong> السيد/ة <strong>${a(answers, "landlord_name")}</strong>، حامل/ة هوية رقم <strong>${a(answers, "landlord_id")}</strong>، هاتف: <strong>${a(answers, "landlord_phone")}</strong>، ويسمى فيما بعد "المالك".
      </p>
      <p><strong>ثانياً - المستأجر:</strong> السيد/ة <strong>${a(answers, "tenant_name")}</strong>، حامل/ة هوية رقم <strong>${a(answers, "tenant_id")}</strong>، هاتف: <strong>${a(answers, "tenant_phone")}</strong>، ويسمى فيما بعد "المستأجر".
      </p>
      ${
        clause(
          a(answers, "has_guarantor") === "true",
          `<p><strong>ثالثاً - الكفيل:</strong> السيد/ة <strong>${a(answers, "guarantor_name")}</strong>، حامل/ة هوية رقم <strong>${a(answers, "guarantor_id")}</strong>، الذي يضمن التزامات المستأجر المالية تجاه المالك بموجب هذا العقد.</p>`,
        )
      }
    </div>

    <div class="contract-section">
      <h2>المادة الثانية: موضوع العقد</h2>
      <p>أجر المالك للمستأجر العقار التالي:</p>
      <ul>
        <li><strong>نوع العقار:</strong> ${propertyType}</li>
        <li><strong>استخدامه:</strong> ${propertyUse}</li>
        <li><strong>العنوان:</strong> ${a(answers, "property_address")}</li>
        <li><strong>الوصف:</strong> ${a(answers, "property_description")}</li>
      </ul>
      <p>يستخدم المستأجر العقار للغرض المذكور أعلاه فقط، ولا يجوز تغيير الغرض دون موافقة خطية من المالك.</p>
    </div>

    <div class="contract-section">
      <h2>المادة الثالثة: مدة العقد</h2>
      <p>تبدأ مدة هذا العقد بتاريخ <strong>${startDateStr}</strong> وتنتهي بتاريخ <strong>${endDateStr}</strong> (مدة ${a(answers, "duration_months")} شهراً).</p>
      ${
        a(answers, "auto_renew") === "true"
          ? "<p>يتجدد العقد تلقائياً لنفس المدة وبنفس الشروط ما لم يخطر أحد الطرفين الآخر برغبته في إنهاء العقد قبل موعد انتهائه بفترة لا تقل عن " + a(answers, "notice_period") + " شهراً.</p>"
          : "<p>لا يتجدد العقد تلقائياً. وفي حال رغبة أي من الطرفين في إنهائه، يُلزم بإخطار الطرف الآخر كتابة قبل موعد الانتهاء بفترة لا تقل عن " + a(answers, "notice_period") + " شهراً.</p>"
      }
    </div>

    <div class="contract-section">
      <h2>المادة الرابعة: الأجرة وشروط الدفع</h2>
      <ul>
        <li>الأجرة الشهرية: <strong>${formatCurrency(a(answers, "monthly_rent"))}</strong></li>
        <li>موعد الدفع: يوم <strong>${a(answers, "payment_day")}</strong> من كل شهر</li>
        <li>طريقة الدفع: <strong>${paymentMethod}</strong></li>
      </ul>
      ${
        a(answers, "deposit_amount")
          ? `<p>يُدفع المستأجر مبلغ تأمين قدره <strong>${formatCurrency(a(answers, "deposit_amount"))}</strong>، يُحتفظ به لدى المالك ويُرد للمستأجر خلال خمسة عشر (15) يوماً من تاريخ انتهاء العقد وإخلاء العقار، بعد خصم أي مستحقات أو أضرار إن وُجدت.</p>`
          : ""
      }
      <p>في حال تأخر المستأجر عن دفع الأجرة لمدة تتجاوز خمسة عشر (15) يوماً من موعد الاستحقاق، يحق للمالك مطالبة المستأجر بغرامة تأخير قدرها ${a(answers, "late_penalty") || "5"}% من الأجرة الشهرية المستحقة عن كل شهر تأخير، وذلك دون الإخلال بحق المالك في المطالبة بإنهاء العقد وفق القانون.</p>
    </div>

    <div class="contract-section">
      <h2>المادة الخامسة: الصيانة والإصلاحات</h2>
      <p>توزع مسؤولية الصيانة على النحو التالي: <strong>${maintenanceType}</strong>.</p>
      <p>يلتزم المستأجر بإبلاغ المالك فوراً عن أي عطل أو تلف يحتاج إلى إصلاح، ولا يجوز له إجراء إصلاحات جوهرية دون موافقة خطية من المالك.</p>
    </div>

    <div class="contract-section">
      <h2>المادة السادسة: استخدام العقار</h2>
      <ul>
        <li><strong>التأجير من الباطن:</strong> ${sublease}</li>
        <li><strong>التعديلات:</strong> ${mods}</li>
      </ul>
      ${
        a(answers, "furnished") === "true"
          ? "<p>يُعدّ العقار مفروشاً بموجب قائمة الموجودات المرفقة لهذا العقد، والتي تُعدّ جزءاً لا يتجزأ منه. يلتزم المستأجر بالإمارة على الموجودات وردها بحالة جيدة عند انتهاء العقد، مع مراعاة التلف الناتج عن الاستعمال العادي.</p>"
          : ""
      }
    </div>

    <div class="contract-section">
      <h2>المادة السابعة: إنهاء العقد</h2>
      <p>ينتهي هذا العقد في أي من الحالات الآتية:</p>
      <ol>
        <li>انتهاء المدة المحددة دون تجديد.</li>
        <li>اتفاق الطرفين على إنهائه كتابة.</li>
        <li>إخلال المستأجر بالتزاماته الجوهرية وعدم تصحيحه خلال المهلة المعقولة بعد الإخطار.</li>
        <li>وفقاً لأحكام قانون المعاملات المدنية الاتحادي وأنظمة تسجيل الإيجار المختصة في الإمارة.</li>
      </ol>
    </div>

    <div class="contract-section">
      <h2>المادة الثامنة: أحكام عامة</h2>
      <ol>
        <li>يخضع هذا العقد لأحكام قانون المعاملات المدنية الاتحادي (مرسوم بقانون 25/2025) في الإيجار، وأنظمة تسجيل الإيجار المختصة في الإمارة (إيجاري في دبي / توثيق في أبوظبي).</li>
        <li>أي تعديل على هذا العقد يجب أن يكون كتابياً وموقعاً من الطرفين.</li>
        <li>في حال النزاع، يلتزم الطرفان بالحل الودي أولاً، ثم اللجوء إلى المحاكم المختصة في دولة الإمارات العربية المتحدة.</li>
        <li>صُنع هذا العقد من نسختين متطابقتين، بيد كل طرف نسخة، وكلتاهما لهما حكم واحد.</li>
      </ol>
    </div>

    ${
      a(answers, "additional_terms")
        ? `<div class="contract-section"><h2>المادة التاسعة: شروط إضافية</h2><p>${a(answers, "additional_terms")}</p></div>`
        : ""
    }
  </div>

  <div class="contract-signatures">
    <div class="sig-block">
      <p><strong>المالك:</strong></p>
      <p>الاسم: ${a(answers, "landlord_name")}</p>
      <p>التوقيع: _______________</p>
      <p>التاريخ: ___/___/______</p>
    </div>
    <div class="sig-block">
      <p><strong>المستأجر:</strong></p>
      <p>الاسم: ${a(answers, "tenant_name")}</p>
      <p>التوقيع: _______________</p>
      <p>التاريخ: ___/___/______</p>
    </div>
    ${
      a(answers, "has_guarantor") === "true"
        ? `<div class="sig-block"><p><strong>الكفيل:</strong></p><p>الاسم: ${a(answers, "guarantor_name")}</p><p>التوقيع: _______________</p><p>التاريخ: ___/___/______</p></div>`
        : ""
    }
  </div>
</div>`;
}
// ==============================================================
// EMPLOYMENT CONTRACT GENERATOR
// ==============================================================
function generateEmploymentContract(
  template: ContractTemplateDef,
  answers: Record<string, string>,
): string {
  const contractType = getOptionLabel(
    template.fields.find((f) => f.slug === "contract_type")!,
    a(answers, "contract_type"),
    "ar",
  );
  const today = formatDate(new Date().toISOString());
  const allowancesField = template.fields.find((f) => f.slug === "allowances")!;
  const selectedAllowances = a(answers, "allowances")?.split(",") || [];
  const allowancesStr = selectedAllowances.length > 0
    ? getMultiselectLabels(allowancesField, selectedAllowances, "ar")
    : "لا يوجد";
  return `
<div class="contract-page" dir="rtl" lang="ar">
  <div class="contract-header">
    <h1>عقد عمل</h1>
    <p class="contract-number">رقم العقد: ${generateContractNumber()}</p>
    <p class="contract-date">تاريخ التوقيع: ${today}</p>
    <p class="contract-venue">دبي - دولة الإمارات العربية المتحدة</p>
  </div>

  <div class="contract-body">
    <div class="contract-section">
      <h2>المادة الأولى: أطراف العقد</h2>
      <p>تم الاتفاق بين كل من:</p>
      <p><strong>أولاً - صاحب العمل:</strong> ${a(answers, "employer_name")}، رقم التسجيل: <strong>${a(answers, "employer_registration")}</strong>، العنوان: ${a(answers, "employer_address")}.</p>
      <p><strong>ثانياً - العامل:</strong> ${a(answers, "employee_name")}، الجنسية: <strong>${a(answers, "employee_nationality")}</strong>، رقم الهوية/الإقامة: <strong>${a(answers, "employee_id")}</strong>، الهاتف: ${a(answers, "employee_phone")}.</p>
    </div>

    <div class="contract-section">
      <h2>المادة الثانية: العمل المطلوب</h2>
      <ul>
        <li><strong>المسمى الوظيفي:</strong> ${a(answers, "job_title")}</li>
        ${a(answers, "department") ? `<li><strong>القسم:</strong> ${a(answers, "department")}</li>` : ""}
        <li><strong>مكان العمل:</strong> ${a(answers, "work_location")}</li>
      </ul>
      <p><strong>وصف المهام:</strong> ${a(answers, "job_description")}</p>
    </div>

    <div class="contract-section">
      <h2>المادة الثالثة: مدة العقد ونوعه</h2>
      <p>نوع العقد: <strong>${contractType}</strong>.</p>
      <p>تاريخ بدء العمل: <strong>${formatDate(a(answers, "start_date"))}</strong>.</p>
      ${a(answers, "probation_months") && a(answers, "probation_months") !== "0" ? `<p>فترة التجربة: <strong>${a(answers, "probation_months")} شهراً</strong>، يحق لكل من الطرفين خلالها إنهاء العقد بإخطار سبعة (7) أيام.</p>` : ""}
    </div>

    <div class="contract-section">
      <h2>المادة الرابعة: الأجر والبدلات</h2>
      <ul>
        <li>الراتب الشهري الأساسي: <strong>${formatCurrency(a(answers, "monthly_salary"))}</strong></li>
        <li>البدلات: <strong>${allowancesStr}</strong></li>
        <li>موعد الصرف: يوم <strong>${a(answers, "pay_day")}</strong> من كل شهر</li>
      </ul>
    </div>

    <div class="contract-section">
      <h2>المادة الخامسة: ساعات العمل والإجازات</h2>
      <ul>
        <li>ساعات العمل اليومية: <strong>${a(answers, "daily_hours")} ساعات</strong></li>
        <li>الإجازة السنوية: <strong>${a(answers, "annual_leave")} يوماً</strong></li>
      </ul>
      <p>يحق للعامل الحصول على إجازات رسمية وأعياد وفق التشريعات الإماراتية النافذة.</p>
    </div>

    <div class="contract-section">
      <h2>المادة السادسة: الالتزامات</h2>
      <p>يلتزم العامل بما يلي:</p>
      <ol>
        <li>أداء العمل بما يتفق وأصول المهنة وعلى الوجه المتفق عليه.</li>
        <li>الالتزام بساعات العمل المحددة وسياسات صاحب العمل الداخلية.</li>
        <li>الإمارة على أسرار العمل وأصوله وممتلكاته.</li>
        <li>عدم العمل لدى جهة أخرى خلال مدة هذا العقد دون موافقة كتابية.</li>
      </ol>
      <p>يلتزم صاحب العمل بما يلي:</p>
      <ol>
        <li>دفع الأجر والبدلات في مواعيدها المحددة.</li>
        <li>توفير بيئة عمل آمنة وصحية.</li>
        <li>الالتزام بالحد الأدنى للأجور والإجازات وفق قانون العمل الإماراتي.</li>
        <li>تسجيل العامل لدى مؤسسة الضمان الاجتماعي.</li>
      </ol>
    </div>

    ${
      a(answers, "confidentiality") === "true"
        ? `<div class="contract-section"><h2>المادة السابعة: شرط السرية</h2><p>يلتزم العامل بالحفاظ على سرية جميع المعلومات والبيانات المتعلقة بعمل صاحب العمل التي يحصل عليها أثناء فترة عمله أو بعدها، ولا يجوز له إفشاؤها أو استخدامها لأغراض شخصية أو لمصلحة جهة أخرى. يبقى هذا الالتزام سارياً حتى بعد انتهاء العقد.</p></div>`
        : ""
    }

    ${
      a(answers, "non_compete") === "true"
        ? `<div class="contract-section"><h2>${a(answers, "confidentiality") === "true" ? "المادة الثامنة" : "المادة السابعة"}: شرط عدم المنافسة</h2><p>يلتزم العامل بعد انتهاء هذا العقد بألا يعمل لدى منافس مباشر لصاحب العمل في نفس المجال لنفس المنطقة الجغرافية لمدة <strong>${a(answers, "non_compete_months") || "6"} شهراً</strong>.</p></div>`
        : ""
    }

    <div class="contract-section">
      <h2>المادة ${a(answers, "confidentiality") === "true" ? (a(answers, "non_compete") === "true" ? "التاسعة" : "الثامنة") : "السابعة"}: إنهاء العقد</h2>
      <p>ينتهي هذا العقد في أي من الحالات التالية:</p>
      <ol>
        <li>انتهاء المدة المحددة (إن كان محدد المدة).</li>
        <li>استقالة العامل مع تقديم إخطار مسبق بمدة <strong>${a(answers, "notice_period_months")} شهراً</strong>.</li>
        <li>فصل العامل لأسباب مشروعة وفق قانون العمل الإماراتي مع إخطار مسبق.</li>
        <li>اتفاق الطرفين.</li>
      </ol>
      <p>في حال الفصل التعسفي، يحق للعامل التعويض وفق أحكام قانون تنظيم علاقات العمل الاتحادي (مرسوم بقانون 33/2021).</p>
    </div>

    <div class="contract-section">
      <h2>أحكام عامة</h2>
      <ol>
        <li>يخضع هذا العقد لأحكام قانون تنظيم علاقات العمل الاتحادي (مرسوم بقانون 33/2021).</li>
        <li>أي تعديل يجب أن يكون كتابياً وموقعاً.</li>
        <li>في حال النزاع، يُحال إلى محكمة العمل المختصة.</li>
        <li>صُنع العقد من نسختين، بيد كل طرف نسخة.</li>
      </ol>
    </div>
  </div>

  <div class="contract-signatures">
    <div class="sig-block">
      <p><strong>صاحب العمل:</strong></p>
      <p>الاسم: ${a(answers, "employer_name")}</p>
      <p>التوقيع: _______________</p>
      <p>التاريخ: ___/___/______</p>
    </div>
    <div class="sig-block">
      <p><strong>العامل:</strong></p>
      <p>الاسم: ${a(answers, "employee_name")}</p>
      <p>التوقيع: _______________</p>
      <p>التاريخ: ___/___/______</p>
    </div>
  </div>
</div>`;
}
// ==============================================================
// GENERIC CONTRACT GENERATOR (contracting, services, loan, NDA)
// ==============================================================
function generateGenericContract(
  template: ContractTemplateDef,
  answers: Record<string, string>,
): string {
  const today = formatDate(new Date().toISOString());
  const allFields = template.fields.sort((a, b) => {
    if (a.stepNumber !== b.stepNumber) return a.stepNumber - b.stepNumber;
    return a.sortOrder - b.sortOrder;
  });
  // Group fields by step for article numbering
  const steps: Map<number, ContractFieldDef[]> = new Map();
  for (const field of allFields) {
    if (!steps.has(field.stepNumber)) steps.set(field.stepNumber, []);
    steps.get(field.stepNumber)!.push(field);
  }
  let articlesHtml = "";
  let articleIndex = 1;
  for (const [stepNum, fields] of steps) {
    const stepLabels: Record<number, string> = {
      1: "أطراف الاتفاقية",
      2: "موضوع الاتفاقية ونطاقها",
      3: "الأحكام المالية",
      4: "شروط إضافية",
    };
    const articleTitle = stepLabels[stepNum] || `القسم ${stepNum}`;
    const articleNumber = toArabicNumeral(articleIndex);
    let content = `<h2>المادة ${articleNumber}: ${articleTitle}</h2>`;
    for (const field of fields) {
      if (field.fieldType === "boolean" && a(answers, field.slug) !== "true") continue;
      if (!a(answers, field.slug) && a(answers, field.slug) !== "false") continue;
      const label = field.labelAr;
      let value = a(answers, field.slug);
      if (field.options) {
        if (field.fieldType === "multiselect") {
          value = getMultiselectLabels(field, value.split(","), "ar");
        } else {
          value = getOptionLabel(field, value, "ar");
        }
      }
      if (field.fieldType === "number" && field.slug.includes("amount") || field.slug.includes("salary") || field.slug.includes("fees") || field.slug.includes("rent") || field.slug.includes("value")) {
        value = formatCurrency(value);
      }
      if (field.fieldType === "date") {
        value = formatDate(value);
      }
      if (field.fieldType === "boolean") {
        value = "نعم";
      }
      content += `<p><strong>${label}:</strong> ${value}</p>`;
      if (field.conditionalClauseAr && a(answers, field.slug) === "true") {
        content += `<p class="conditional-clause">${field.conditionalClauseAr.replace(/\{\{(\w+)\}\}/g, (_, key) => a(answers, key))}</p>`;
      }
    }
    if (content.includes("<p>")) {
      articlesHtml += `<div class="contract-section">${content}</div>\n`;
      articleIndex++;
    }
  }
  // Add general provisions
  articlesHtml += `
    <div class="contract-section">
      <h2>المادة ${toArabicNumeral(articleIndex)}: أحكام عامة</h2>
      <ol>
        <li>يخضع هذا العقد لأحكام القوانين الإماراتية النافذة${template.legalBasisAr ? `، وخاصة ${template.legalBasisAr}` : ""}.</li>
        <li>أي تعديل على هذا العقد يجب أن يكون كتابياً وموقعاً من الطرفين.</li>
        <li>في حال النزاع، يلتزم الطرفان بالحل الودي أولاً، ثم اللجوء إلى المحاكم المختصة في دولة الإمارات العربية المتحدة.</li>
        <li>صُنع هذا العقد من نسختين متطابقتين، بيد كل طرف نسخة.</li>
      </ol>
    </div>`;
  return `
<div class="contract-page" dir="rtl" lang="ar">
  <div class="contract-header">
    <h1>${template.nameAr}</h1>
    <p class="contract-number">رقم العقد: ${generateContractNumber()}</p>
    <p class="contract-date">تاريخ التوقيع: ${today}</p>
    <p class="contract-venue">دبي - دولة الإمارات العربية المتحدة</p>
  </div>
  <div class="contract-body">
    ${articlesHtml}
  </div>
  <div class="contract-signatures">
    <div class="sig-block">
      <p>الطرف الأول:</p>
      <p>الاسم: _______________</p>
      <p>التوقيع: _______________</p>
      <p>التاريخ: ___/___/______</p>
    </div>
    <div class="sig-block">
      <p>الطرف الثاني:</p>
      <p>الاسم: _______________</p>
      <p>التوقيع: _______________</p>
      <p>التاريخ: ___/___/______</p>
    </div>
  </div>
</div>`;
}
function toArabicNumeral(n: number): string {
  const numerals = ["الأولى", "الثانية", "الثالثة", "الرابعة", "الخامسة", "السادسة", "السابعة", "الثامنة", "التاسعة", "العاشرة"];
  return numerals[n - 1] || `${n}`;
}
// ==============================================================
// MAIN EXPORT
// ==============================================================
export function generateContract(
  template: ContractTemplateDef,
  answers: Record<string, string>,
): GeneratedContract {
  let html: string;
  switch (template.category) {
    case "rental":
      html = generateRentalContract(template, answers);
      break;
    case "employment":
      html = generateEmploymentContract(template, answers);
      break;
    default:
      html = generateGenericContract(template, answers);
  }
  // Assess risk
  const { level, factors } = assessRisk(template, answers);
  return {
    html,
    riskLevel: level,
    riskFactors: factors,
    lawyerReviewRecommended: level === "high",
  };
}
export const DISCLAIMER_AR = `
هذه الوثيقة مسودة مولدة بناءً على المعلومات التي أدخلتها. لا تضمن المنصة أن تكون الوثيقة مناسبة لكل واقعة أو قابلة للتنفيذ أو كافية لحماية مصالحك. لا تستخدمها للتوقيع أو التقديم إلى جهة رسمية قبل مراجعة جميع البيانات والشروط. نوصي بمراجعة محامٍ مرخص في الإمارات، خصوصًا إذا كان العقد مرتفع القيمة أو يتعلق بعقار أو قرض أو عمل أو شركة أو ضمان أو تحكيم أو نزاع قائم.`;
export const DISCLAIMER_EN = `
This document is a draft generated from the information you provided. The Platform does not guarantee that it is suitable for every situation, enforceable, or sufficient to protect your interests. Do not sign or submit it to an authority before reviewing all information and terms. We recommend review by a licensed UAE attorney, particularly for high-value contracts or matters involving real estate, loans, employment, companies, guarantees, arbitration, or existing disputes.`;
export const PRINT_STYLES = `
  @page {
    size: A4;
    margin: 2cm;
  }
  .contract-page {
    font-family: 'Noto Sans Arabic', 'Noto Sans SC', 'Segoe UI', Tahoma, sans-serif;
    font-size: 13pt;
    line-height: 1.8;
    color: #1a1a1a;
    max-width: 100%;
  }
  .contract-header {
    text-align: center;
    margin-bottom: 30px;
    padding-bottom: 15px;
    border-bottom: 2px solid #1a1a1a;
  }
  .contract-header h1 {
    font-size: 22pt;
    font-weight: 700;
    margin-bottom: 8px;
  }
  .contract-header p {
    font-size: 11pt;
    color: #555;
  }
  .contract-section {
    margin-bottom: 20px;
  }
  .contract-section h2 {
    font-size: 14pt;
    font-weight: 700;
    margin-bottom: 10px;
    color: #1a1a1a;
    border-bottom: 1px solid #ddd;
    padding-bottom: 4px;
  }
  .contract-section p {
    margin-bottom: 8px;
    text-align: justify;
  }
  .contract-section ul, .contract-section ol {
    margin-bottom: 10px;
    padding-inline-start: 25px;
  }
  .contract-section li {
    margin-bottom: 4px;
  }
  .contract-signatures {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 30px;
    margin-top: 40px;
    padding-top: 20px;
    border-top: 2px solid #1a1a1a;
  }
  .sig-block p {
    margin-bottom: 4px;
  }
  .disclaimer {
    margin-top: 40px;
    padding: 15px;
    border: 1px solid #d4a017;
    background: #fff9e6;
    font-size: 10pt;
    line-height: 1.6;
    color: #6b5900;
  }
  .no-print {
    display: none !important;
  }
`;
