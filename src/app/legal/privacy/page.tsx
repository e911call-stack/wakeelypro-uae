import type { Metadata } from "next";
import { cookies } from "next/headers";

export const metadata: Metadata = {
  title: "سياسة الخصوصية",
  description:
    "كيف تجمع منصة WakeelyPro بياناتك وتحميها وفق أفضل الممارسات.",
  alternates: { canonical: "/legal/privacy" },
};

async function getLocale(): Promise<string> {
  try {
    const c = await cookies();
    return c.get("NEXT_LOCALE")?.value ?? "ar";
  } catch {
    return "ar";
  }
}

export default async function PrivacyPage() {
  const locale = await getLocale();
  const t = (ar: string, en: string) => locale === "ar" ? ar : en;
  return (
    <div className="container-page max-w-3xl py-12">
      <h1 className="text-2xl font-extrabold text-ink-900 sm:text-3xl">{t("سياسة الخصوصية", "Privacy Policy")}</h1>
      <p className="mt-2 text-sm text-ink-500">{t("آخر تحديث: تشرين الأول 2026", "Last updated: October 2026")}</p>
      <div className="mt-6 space-y-4 text-sm leading-8 text-ink-700">
        <p>
          {t("في", "At")} <strong>{t("WakeelyPro", "WakeelyPro")}</strong>،{t("نلتزم بحماية خصوصيتك وفق قانون حماية البيانات الشخصية الاتحادي (مرسوم بقانون 45/2021). توضح هذه السياسة كيف نجمع بياناتك ونستخدمها ونحميها.", "we are committed to protecting your privacy in line with the UAE Federal Personal Data Protection Law (Decree-Law 45/2021). This policy explains how we collect, use, and protect your data.")}
        </p>
        <h2 className="text-xl font-bold text-ink-900">{t("1. البيانات التي نجمعها", "1. Data We Collect")}</h2>
        <ul className="list-disc ps-6">
          <li><strong>{t("معلومات الحساب", "Account information")}</strong>: {t("رقم الهاتف، الاسم، البريد الإلكتروني (اختياري)", "Phone number, name, email (optional)")}</li>
          <li><strong>{t("الوثائق", "Documents")}</strong>: {t("الملفات التي ترفعها لتحليلها", "Files you upload for analysis")}</li>
          <li><strong>{t("بيانات الاستخدام", "Usage data")}</strong>: {t("كيفية استخدامك للمنصة، بما في ذلك عنوان IP وسجلات الطلبات لأغراض الأمان ومكافحة إساءة الاستخدام", "How you use the platform, including your IP address and request logs for security and abuse prevention")}</li>
          <li><strong>{t("بيانات الصوت (عند استخدام الميزات الصوتية)", "Voice data (when you use voice features)")}</strong>: {t("إذا استخدمت الإدخال الصوتي أو الردود المنطوقة، تتم معالجة الصوت أو النص المرتبط بتلك الطلبية", "If you use voice input or spoken replies, the audio or text associated with that request is processed")}</li>
        </ul>
        <h2 className="text-xl font-bold text-ink-900">{t("2. كيف نستخدم بياناتك", "2. How We Use Your Data")}</h2>
        <ul className="list-disc ps-6">
          <li>{t("لتقديم خدمة تحليل الوثائق", "To provide document analysis services")}</li>
          <li>{t("لتحسين دقة نماذج الذكاء الاصطناعي", "To improve AI model accuracy")}</li>
          <li>{t("للتواصل معك بخصوص حسابك وخدمتك", "To communicate with you about your account and service")}</li>
          <li>{t("لأغراض الأمان: التحقق من الهوية عبر رموز لمرة واحدة، وتحديد معدل الطلبات، ومكافحة إساءة الاستخدام", "For security purposes: identity verification via one-time codes, rate limiting, and abuse prevention")}</li>
          <li>{t("للامتثال لالتزاماتنا القانونية", "To comply with our legal obligations")}</li>
        </ul>
        <h2 className="text-xl font-bold text-ink-900">{t("3. التشفير والحماية", "3. Encryption and Security")}</h2>
        <p>
          {t(
            "نستخدم تشفير AES-256 للبيانات المخزّنة و TLS 1.3 للبيانات المنقولة، ونطبّق تحديد معدل الطلبات لحماية المنصة من الاستخدام المسيء.",
            "We use AES-256 encryption for stored data and TLS 1.3 for transmitted data, and we apply rate limiting to protect the platform against abuse.",
          )}
        </p>
        <h2 className="text-xl font-bold text-ink-900">{t("4. معالجات البيانات الخارجية (المعالجون الفرعيون)", "4. External Data Processors (Sub-processors)")}</h2>
        <p>
          {t(
            "لأداء خدمات المنصة، نعتمد على المعالجين الفرعيين التاليين:",
            "To deliver the platform's services, we rely on the following sub-processors:",
          )}
        </p>
        <ul className="list-disc ps-6">
          <li>
            <strong>Google Gemini</strong> ({t("الذكاء الاصطناعي", "AI")}):{" "}
            {t(
              "لا تتم معالجة وثيقتك بواسطة مزوّد الذكاء الاصطناعي إلا بموافقتك الصريحة، وتُسجَّل هذه الموافقة مع تاريخها ووقتها. عندما تطلب تحليلاً لوثيقة قانونية، يتم إرسال نص الوثيقة (بعد إزالة معلومات التعريف الشخصية تلقائياً مثل أرقام الهواتف والهويات الوطنية) إلى Google Gemini لتحليله. ووفقاً لشروط Google الخاصة بواجهة Gemini API، لا تُستخدم هذه البيانات لتدريب نماذجها. للاطلاع على سياسة Google AI Privacy، يرجى زيارة",
              "Your document is processed by the third-party AI provider only with your explicit consent, which is logged with a timestamp. When you request an analysis of a legal document, the document text (after automatic removal of personally identifiable information such as phone numbers and national IDs) is sent to Google Gemini for analysis. Under Google's Gemini API terms, this data is not used to train Google's models. For Google's AI Privacy policy, see",
            )}{" "}
            <a href="https://ai.google.dev/privacy" className="text-brand-700 hover:underline" target="_blank" rel="noopener noreferrer">ai.google.dev/privacy</a>.
          </li>
          <li>
            <strong>{t("قاعدة البيانات والتخزين", "Database & Storage")}</strong>:{" "}
            {t(
              "تُخزَّن بياناتك في قاعدة بيانات Neon Postgres (مشفّرة أثناء النقل والتخزين). ملفاتك القانونية تُحفظ في مستودع خاص (غير عام) على Vercel Blob ولا يمكن الوصول إليها إلا عبر روابط موقّعة قصيرة العمر تصدر عند الطلب بعد التحقق من ملكيتك.",
              "Your data is stored in a Neon Postgres database (encrypted in transit and at rest). Your legal files are kept in a private Vercel Blob store and can only be accessed via short-lived signed URLs issued on demand after verifying your ownership.",
            )}
          </li>
          <li>
            <strong>{t("الاستضافة", "Hosting")}</strong>:{" "}
            {t(
              "تُستضاف المنصة على Vercel.",
              "The platform is hosted on Vercel.",
            )}
          </li>
          <li>
            <strong>{t("إرسال البريد الإلكتروني", "Email delivery")}</strong>:{" "}
            {t(
              "تُرسل رموز الدخول لمرة واحدة عبر خدمة Resend.",
              "One-time login codes are delivered via the Resend service.",
            )}
          </li>
          <li>
            <strong>{t("تحديد المعدل", "Rate limiting")}</strong>:{" "}
            {t(
              "تُعالَج عناوين IP عبر Upstash Redis لحماية المنصة من إساءة الاستخدام.",
              "IP addresses are processed via Upstash Redis to protect the platform against abuse.",
            )}
          </li>
          <li>
            <strong>{t("مزودو الصوت (عند التفعيل)", "Voice providers (when enabled)")}</strong>:{" "}
            {t(
              "اعتماداً على إعداد المنصة، قد تتم معالجة الصوتيات أو النصوص المرتبطة بالميزات الصوتية عبر OpenAI أو Groq أو ElevenLabs أو Azure أو Gemini.",
              "Depending on the platform's configuration, audio or text associated with voice features may be processed by OpenAI, Groq, ElevenLabs, Azure, or Gemini.",
            )}
          </li>
          <li>
            <strong>{t("التحليلات", "Analytics")}</strong>:{" "}
            {t(
              "نستخدم PostHog لفهم استخدام المنصة وتحسينها.",
              "We use PostHog to understand and improve platform usage.",
            )}
          </li>
        </ul>
        <p className="mt-2">
          {t(
            "بالنقر على \"تحليل الوثيقة\" فإنك توافق على معالجة بياناتك بواسطة هؤلاء المعالجين الفرعيين لأغراض تقديم خدمة التحليل.",
            'By clicking "Analyze document" you consent to your data being processed by these sub-processors for the purpose of providing the analysis service.',
          )}
        </p>
        <h2 className="text-xl font-bold text-ink-900">{t("5. الاحتفاظ بالبيانات", "5. Data Retention")}</h2>
        <p>
          {t(
            "نحتفظ بوثائقك طوال فترة نشاط حسابك لتتمكن من الوصول إليها وتحليلها، ويمكنك في أي وقت حذف حسابك وبياناتك من صفحة الإعدادات أو بالتواصل معنا، وتُحذف الوثائق المرتبطة بذلك. تُحذف رموز الدخول لمرة واحدة تلقائياً بعد انتهاء صلاحيتها، وتُحذف سجلات الإشعارات الأقدم من 90 يوماً تلقائياً بشكل دوري.",
            "We retain your documents for as long as your account is active so you can access and analyze them. You can delete your account and data at any time from the settings page or by contacting us, and the associated documents are deleted with it. One-time login codes are deleted automatically after they expire, and notification records older than 90 days are purged automatically on a regular schedule.",
          )}
        </p>
        <h2 className="text-xl font-bold text-ink-900">{t("6. ملفات تعريف الارتباط", "6. Cookies")}</h2>
        <p>
          {t(
            "نستخدم ملفات تعريف الارتباط الضرورية لتشغيل المنصة (بما فيها جلسة تسجيل الدخول)، وملفات تحليلية (مثل PostHog) لفهم استخدام المنصة وتحسينها.",
            "We use necessary cookies to operate the platform (including your login session), and analytics cookies (such as PostHog) to understand and improve platform usage.",
          )}
        </p>
        <h2 className="text-xl font-bold text-ink-900">{t("7. حقوقك", "7. Your Rights")}</h2>
        <ul className="list-disc ps-6">
          <li>{t("الحق في الوصول إلى بياناتك", "Right to access your data")}</li>
          <li>{t("الحق في تصحيح بياناتك", "Right to correct your data")}</li>
          <li>{t("الحق في حذف بياناتك (الحق في النسيان)", "Right to delete your data (right to be forgotten)")}</li>
          <li>{t("الحق في نقل بياناتك", "Right to port your data")}</li>
        </ul>
        <h2 className="text-xl font-bold text-ink-900">{t("8. التواصل معنا", "8. Contact Us")}</h2>
        <p>
          {t("لأي استفسار حول الخصوصية، تواصل معنا على", "For any privacy inquiries, contact us at")}{" "}
          <a href="mailto:privacy@wakeelypro.ae" className="text-brand-700 hover:underline">
            privacy@wakeelypro.ae
          </a>
        </p>
      </div>
    </div>
  );
}
