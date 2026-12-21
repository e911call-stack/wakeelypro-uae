import { redirect } from "next/navigation";
import { legacyListRedirect } from "@/lib/library";

// The infographics moved to /library (understand tab). Old ?infographic= links keep working.
export default async function LegacyEasyLawPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  redirect(legacyListRedirect("easy-law", await searchParams));
}
