import { cookies } from "next/headers";
import { requireLawyer } from "@/lib/session-server";
import { AttorneySidebar } from "@/components/attorney/attorney-sidebar";
import { LocaleProvider } from "@/lib/locale-provider";

/**
 * Server-side auth gate for the entire /attorney/* tree.
 * requireLawyer() re-reads User.role from the DB + resolves LawyerProfile.id.
 */
export default async function AttorneyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { session } = await requireLawyer();

  let locale: "ar" | "en" = "ar";
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") locale = raw;
  } catch {}

  const dir = locale === "ar" ? "rtl" : "ltr";

  return (
    <LocaleProvider>
      <div dir={dir} className="flex min-h-screen bg-ink-50">
        <AttorneySidebar user={{ name: session.name, email: session.email ?? "" }} />
        <main className="flex-1 overflow-x-hidden">{children}</main>
      </div>
    </LocaleProvider>
  );
}
