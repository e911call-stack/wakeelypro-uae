import { redirect } from "next/navigation";
import { legacyListRedirect } from "@/lib/library";

// The guides list moved to /library (guides tab). Guide pages keep their addresses.
export default async function LegacyGuidesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  redirect(legacyListRedirect("guides", await searchParams));
}
