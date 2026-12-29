import { permanentRedirect } from "next/navigation";
import { visualHref } from "@/lib/library";

// The three old lists are now one page. Shared ?infographic= links still work.
export default async function LegacyListPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const value = (await searchParams).infographic;
  permanentRedirect(visualHref(Array.isArray(value) ? value[0] : value) ?? "/library");
}
