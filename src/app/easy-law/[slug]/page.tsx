import { notFound, permanentRedirect } from "next/navigation";
import { visualHref } from "@/lib/library";

// Each visual is now shown at the top of the guide on the same subject.
export default async function LegacyVisualPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const href = visualHref(slug);
  if (!href) notFound();
  permanentRedirect(href);
}
