/**
 * Concierge UI chrome strings (bilingual). All conversation content lives in
 * src/lib/concierge/engine.ts; this file is only the panel's own interface.
 */

import type { ConciergeLocale } from "@/lib/concierge/types";

export type BilingualPair = { ar: string; en: string };

export function t(pair: BilingualPair, locale: ConciergeLocale): string {
  return pair[locale];
}

export const UI = {
  launcher: {
    label: { ar: "المساعد القانوني", en: "Legal aid" },
    open: { ar: "افتح المساعد القانوني", en: "Open the legal aid concierge" },
  },
  panel: {
    label: { ar: "مساعد المساعدة القانونية", en: "Legal aid concierge" },
    title: { ar: "مساعد ويكيلي", en: "WakeelyPro concierge" },
    sub: { ar: "عربي / English — إرشاد وتنقّل قانوني", en: "Arabic / English — legal guidance & navigation" },
    close: { ar: "إغلاق", en: "Close" },
    theme: {
      toDark: { ar: "الوضع الليلي", en: "Dark mode" },
      toLight: { ar: "الوضع النهاري", en: "Light mode" },
    },
    voice: {
      on: { ar: "إيقاف القراءة الصوتية", en: "Disable spoken replies" },
      off: { ar: "تشغيل القراءة الصوتية", en: "Enable spoken replies" },
      picker: { ar: "صوت الردود", en: "Reply voice" },
      cloud: {
        ar: "صوت عصبي سحابي — نفس الجودة على كل الأجهزة.",
        en: "Cloud neural voice — same quality on every device.",
      },
      none: {
        ar: "لا يوجد صوت مناسب على جهازك — للصوت الأفضل جرّب Microsoft Edge أو أضف حزمة اللغة.",
        en: "No matching voice on this device — try Microsoft Edge or add the language pack for better speech.",
      },
    },
  },
  composer: {
    placeholder: { ar: "اكتب سؤالك القانوني…", en: "Type your legal question…" },
    listening: { ar: "أتحدث… تحدّث الآن", en: "Listening… speak now" },
    transcribing: { ar: "جارٍ تحويل كلامك إلى نص…", en: "Transcribing your speech…" },
    speak: { ar: "التحدث بالصوت", en: "Speak" },
    stopRecording: { ar: "إيقاف التسجيل", en: "Stop recording" },
    send: { ar: "إرسال", en: "Send" },
  },
  call: {
    start: { ar: "ابدأ مكالمة صوتية", en: "Start voice call" },
    end: { ar: "إنهاء المكالمة", en: "End call" },
    connecting: { ar: "جارٍ الاتصال…", en: "Connecting…" },
    listening: { ar: "أستمع إليك — تحدّث بحرية", en: "Listening — just talk" },
    speaking: { ar: "ويكيلي يتحدث… يمكنك مقاطعته", en: "Speaking… you can interrupt" },
    loginForLaw: {
      ar: "استخدمت عمليات البحث المجانية في مكتبة القوانين. سجّل الدخول لمتابعة البحث في القوانين الإماراتية.",
      en: "You've used your free lookups in the law library. Sign in to keep searching UAE law.",
    },
    errors: {
      unsupported: {
        ar: "متصفحك لا يدعم المكالمة الصوتية المباشرة — استخدم زر الميكروفون أو اكتب سؤالك.",
        en: "Your browser doesn't support live voice calls — use the mic button or type your question.",
      },
      mic: {
        ar: "تعذّر الوصول إلى الميكروفون. اضغط على أيقونة القفل بجانب عنوان الموقع، فعّل الميكروفون، ثم أعد المحاولة.",
        en: "Couldn't access the microphone. Click the lock icon next to the address bar, allow the microphone, then try again.",
      },
      rate: {
        ar: "عدد كبير من المكالمات خلال وقت قصير. انتظر قليلاً ثم حاول مرة أخرى.",
        en: "Too many calls in a short time. Wait a moment and try again.",
      },
      not_configured: {
        ar: "المكالمة الصوتية المباشرة غير مفعّلة بعد — يمكنك استخدام زر الميكروفون أو الكتابة.",
        en: "Live voice calls aren't enabled yet — you can use the mic button or type.",
      },
      generic: {
        ar: "تعذّر بدء المكالمة الصوتية الآن — يمكنك استخدام زر الميكروفون أو الكتابة.",
        en: "Couldn't start the voice call right now — you can use the mic button or type.",
      },
      ended: {
        ar: "انتهت المكالمة. اضغط «ابدأ مكالمة صوتية» للمتابعة.",
        en: "The call has ended. Tap “Start voice call” to continue.",
      },
    },
  },
  messages: {
    botLabel: { ar: "ويكيلي", en: "WakeelyPro" },
    youLabel: { ar: "أنت", en: "You" },
    listen: { ar: "استماع", en: "Listen" },
    noticeLabel: { ar: "تنبيه", en: "Notice" },
    aiLabel: { ar: "صياغة ذكية — ليست استشارة قانونية", en: "AI-drafted — not legal advice" },
  },
  disclaimerLink: { ar: "التفاصيل", en: "Details" },
} as const;
