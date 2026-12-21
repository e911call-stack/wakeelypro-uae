import {notFound} from "next/navigation";
import {getInfographicBySlug, INFOGRAPHICS} from "@/lib/infographics";
import {InfographicDetailClient} from "./detail-client";

export async function generateStaticParams() {
  return INFOGRAPHICS.map((item) => ({ slug: item.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const item = getInfographicBySlug(slug);
  if (!item) return { title: "Easy Law | WakeelyPro" };
  return {
    title: `${item.title.ar} | Easy Law | WakeelyPro`,
    description: item.description.ar,
    openGraph: {
      title: item.title.ar,
      description: item.description.ar,
      images: [{ url: item.image, width: 720, height: 1280 }],
      type: "article",
    },
  };
}

export default async function InfographicDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const item = getInfographicBySlug(slug);
  if (!item) notFound();

  return (
    <main className="container-page overflow-x-hidden py-6 sm:py-8 lg:max-w-6xl">
      <InfographicDetailClient item={item} />
    </main>
  );
}
