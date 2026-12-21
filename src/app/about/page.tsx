import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";

export const metadata: Metadata = {
  title: "عن WakeelyPro — منصة توعية قانونية بالذكاء الاصطناعي في الإمارات",
  description:
    "WakeelyPro منصة توعية قانونية بالذكاء الاصطناعي في الإمارات مع دليل مجاني للمحامين المرخصين. ليست مكتب محاماة ولا تقدّم استشارات قانونية.",
  alternates: { canonical: "/about" },
};

async function getLocale(): Promise<string> {
  try {
    return (await cookies()).get("NEXT_LOCALE")?.value ?? "ar";
  } catch {
    return "ar";
  }
}

export default async function AboutPage() {
  const locale = await getLocale();
  const t = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const blocks = [
    {
      title: t("ما هي WakeelyPro؟", "What is WakeelyPro?"),
      text: t(
        "منصة توعية قانونية عامة في الإمارات، تتضمن مساعداً بالذكاء الاصطناعي ومكتبة قانونية.",
        "A public legal-education platform in UAE with an AI assistant and a legal library.",
      ),
    },
    {
      title: t("ليست مكتب محاماة", "Not a law firm"),
      text: t(
        "WakeelyPro ليست مكتب محاماة ولا تقدّم استشارات قانونية أو تمثيلاً قانونياً.",
        "WakeelyPro is not a law firm and does not provide legal advice or legal representation.",
      ),
    },
    {
      title: t("الإجابات مولّدة بالذكاء الاصطناعي", "Answers are AI-generated"),
      text: t(
        "هذه الإجابة مولّدة بالذكاء الاصطناعي لأغراض التوعية القانونية العامة، وليست استشارة قانونية ولا تُغني عن محامٍ مرخّص. قد تحتوي على أخطاء.",
        "This answer is AI-generated for general legal education. It is not legal advice, is not reviewed by a lawyer, and may contain errors.",
      ),
    },
    {
      title: t("دليل المحامين المرخصين (تم التحقق من رقم العضوية في النقابة)", "Directory of licensed lawyers (Bar membership number verified)"),
      text: t(
        "الدليل مجاني للمحامين ويعرض المحامين دون ترتيب أو تقييم أو توصية. لا تُوصي المنصة بأي محامٍ ولا تتبنّاه، والاختيار والتواصل مسؤولية المستخدم.",
        "The directory is free for lawyers and lists them without ranking, rating or recommendation. WakeelyPro does not recommend or endorse any lawyer. You choose whom to contact.",
      ),
    },
  ];

  return (
    <div className="container-page max-w-3xl py-12">
      <h1 className="text-2xl font-extrabold text-ink-900 sm:text-3xl">{t("عن WakeelyPro", "About WakeelyPro")}</h1>
      <div className="mt-8 space-y-6">
        {blocks.map((b) => (
          <section key={b.title}>
            <h2 className="text-lg font-bold text-ink-900">{b.title}</h2>
            <p className="mt-2 text-sm leading-7 text-ink-700">{b.text}</p>
          </section>
        ))}
      </div>
      <p className="mt-8 text-sm">
        <Link href="/lawyers" className="font-semibold text-brand-700 hover:text-brand-800">
          {t("تصفّح دليل المحامين المرخصين", "Browse the directory of licensed lawyers")}
        </Link>
      </p>
    </div>
  );
}
