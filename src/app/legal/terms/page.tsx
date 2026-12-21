import type { Metadata } from "next";
import { cookies } from "next/headers";

export const metadata: Metadata = {
  title: "الشروط والأحكام",
  description:
    "شروط وأحكام استخدام منصة WakeelyPro للخدمات القانونية الذكية في الإمارات.",
  alternates: { canonical: "/legal/terms" },
};

async function getLocale(): Promise<string> {
  try {
    const c = await cookies();
    return c.get("NEXT_LOCALE")?.value ?? "ar";
  } catch {
    return "ar";
  }
}

export default async function TermsPage() {
  const locale = await getLocale();
  const t = (ar: string, en: string) => locale === "ar" ? ar : en;
  return (
    <div className="container-page max-w-3xl py-12">
      <h1 className="text-2xl font-extrabold text-ink-900 sm:text-3xl">{t("شروط الاستخدام", "Terms of Service")}</h1>
      <p className="mt-2 text-sm text-ink-500">{t("آخر تحديث: ديسمبر 2026", "Last updated: December 2026")}</p>
      <div className="mt-6 space-y-4 text-sm leading-8 text-ink-700">
        <p>
          {t("مرحباً بك في", "Welcome to")} <strong>{t("WakeelyPro", "WakeelyPro")}</strong>.{t("باستخدامك للمنصة، فإنك توافق على الشروط التالية.", "By using the platform, you agree to the following terms.")}
        </p>
        <h2 className="text-xl font-bold text-ink-900">{t("1. قبول الشروط", "1. Acceptance of Terms")}</h2>
        <p>
          {t("باستخدام المنصة، فإنك تقرّ بأنك قرأت هذه الشروط وفهمتها وتوافق على الالتزام بها. إذا كنت لا توافق، يُرجى عدم استخدام المنصة.", "By using the platform, you acknowledge that you have read, understood, and agree to be bound by these terms. If you do not agree, please do not use the platform.")}
        </p>
        <h2 className="text-xl font-bold text-ink-900">{t("2. وصف الخدمة", "2. Service Description")}</h2>
        <p>
          {t("تقدّم المنصة خدمة تحليل الوثائق القانونية باستخدام تقنيات الذكاء الاصطناعي، إلى جانب دليل للمحامين المرخّصين وخدمات استشارية مدفوعة. المنصة ليست مكتب محاماة ولا تقدّم استشارات قانونية رسمية.", "The platform provides legal document analysis using AI technology, along with a directory of licensed lawyers and paid consultation services. The platform is not a law firm and does not provide formal legal advice.")}
        </p>
        <h2 className="text-xl font-bold text-ink-900">{t("3. حساب المستخدم", "3. User Account")}</h2>
        <p>
          {t("أنت مسؤول عن الحفاظ على سرية بيانات حسابك وكلمة المرور وأي رمز تحقق يُرسَل إلى هاتفك. أي نشاط يتم من حسابك يعتبر بإذنك.", "You are responsible for maintaining the confidentiality of your account credentials and any verification codes sent to your phone. Any activity from your account is deemed authorized by you.")}
        </p>
        <h2 className="text-xl font-bold text-ink-900">{t("4. الاستخدام المقبول", "4. Acceptable Use")}</h2>
        <p>{t("يُمنع استخدام المنصة في:", "The platform may not be used for:")}</p>
        <ul className="list-disc ps-6">
          <li>{t("أي نشاط غير قانوني", "Any illegal activity")}</li>
          <li>{t("محاولة الوصول غير المصرّح به إلى أنظمتنا", "Attempting unauthorized access to our systems")}</li>
          <li>{t("رفع محتوى مسيء أو تشهيري أو ينتهك حقوق الآخرين", "Uploading abusive, defamatory, or infringing content")}</li>
          <li>{t("انتحال صفة محامٍ أو أي صفة مهنية أخرى", "Impersonating a lawyer or any other professional")}</li>
        </ul>
        <h2 className="text-xl font-bold text-ink-900">{t("5. الرسوم والمدفوعات", "5. Fees and Payments")}</h2>
        <p>
          {t("تُحدَّد رسوم الخدمات المدفوعة بوضوح قبل أي عملية شراء. جميع الرسوم غير قابلة للاسترداد إلا في الحالات المنصوص عليها قانونياً.", "Fees for paid services are clearly stated before any purchase. All fees are non-refundable except as required by law.")}
        </p>
        <h2 className="text-xl font-bold text-ink-900">{t("6. الملكية الفكرية", "6. Intellectual Property")}</h2>
        <p>
          {t("جميع المحتويات والتصاميم والشعارات ملك لمنصة WakeelyPro. يحق لك استخدام نتائج التحليل لأغراضك الشخصية.", "All content, designs, and logos are owned by WakeelyPro. You may use analysis results for your personal purposes.")}
        </p>
        <h2 className="text-xl font-bold text-ink-900">{t("7. التعديلات", "7. Modifications")}</h2>
        <p>
          {t("نحتفظ بالحق في تعديل هذه الشروط في أي وقت. سيتم إخطارك بأي تغييرات جوهرية.", "We reserve the right to modify these terms at any time. You will be notified of any material changes.")}
        </p>
        <h2 className="text-xl font-bold text-ink-900">{t("8. القانون الواجب التطبيق والاختصاص", "8. Governing Law and Jurisdiction")}</h2>
        <p>
          {t("تخضع هذه الشروط لقوانين دولة الإمارات العربية المتحدة الاتحادية، وتختص المحاكم المختصة في الإمارة المعنية بأي نزاع ينشأ عنها أو عن استخدامك للمنصة، وذلك دون الإخلال بأي قواعد اختصاص ملزمة تقررها القوانين النافذة. الخدمات القانونية المقدمة عبر المحامين المرخصين تخضع لأحكام التشريعات المنظمة للمهنة في الإمارات والجهات المختصة بها.", "These terms are governed by the federal laws of the United Arab Emirates, and the competent courts of the relevant emirate have jurisdiction over any dispute arising from them or from your use of the platform, without prejudice to any mandatory jurisdiction rules under applicable law. Legal services provided through licensed attorneys are subject to the legislation regulating the profession in the UAE and its competent authorities.")}
        </p>
      </div>
    </div>
  );
}

