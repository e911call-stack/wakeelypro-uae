import { redirect } from "next/navigation";
import { legacyListRedirect } from "@/lib/library";

// The library moved to /library (articles tab). Old links keep their filters.
export default async function LegacyLearnPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  redirect(legacyListRedirect("learn", await searchParams));
}
