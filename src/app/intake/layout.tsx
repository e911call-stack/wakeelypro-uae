import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "حلّل حالتك — توعية قانونية بالذكاء الاصطناعي",
  description:
    "اشرح حالتك واحصل على معلومات قانونية عامة مولّدة بالذكاء الاصطناعي لأغراض التوعية. ليست استشارة قانونية ولا تُغني عن محامٍ مرخّص.",
  alternates: { canonical: "/intake" },
};

export default function IntakeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
