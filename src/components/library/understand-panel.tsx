import { InfographicExplorer } from "@/components/infographic-explorer";

// Keep backward-compat redirect for old ?infographic=<slug> deep links
type SearchParams = { infographic?: string | string[] };

export async function UnderstandPanel({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await searchParams;
  const initialSlug = Array.isArray(sp.infographic) ? sp.infographic[0] : sp.infographic;

  return (
    <main className="container-page overflow-x-hidden py-8 sm:py-10">
      <InfographicExplorer initialSlug={initialSlug} />
      <p className="mx-auto mt-8 max-w-3xl text-center text-xs leading-6 text-ink-500">
        هذه الشروحات للتوعية العامة ولا تغني عن مراجعة النص القانوني النافذ أو استشارة محامٍ مرخّص، خصوصاً في المواعيد والإجراءات والوقائع الخاصة.
      </p>
    </main>
  );
}
