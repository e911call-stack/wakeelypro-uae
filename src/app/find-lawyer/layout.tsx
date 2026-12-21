import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "دليل المحامين المرخصين",
  description: "دليل مجاني للمحامين المرخصين دون ترتيب أو تقييم أو توصية.",
  alternates: { canonical: "/lawyers" },
  robots: { index: false, follow: true },
};

export default function FindLawyerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
