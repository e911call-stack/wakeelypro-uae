import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Inter, Tajawal } from "next/font/google";
import "./globals.css";
import { LocaleProvider } from "@/lib/locale-provider";
import { SessionProvider } from "@/lib/session-provider";
import { verifySession } from "@/lib/auth";
import { ConstructionBanner } from "@/components/construction-banner";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { LegalEntryGate } from "@/components/legal-entry-gate";
import { Concierge } from "@/components/concierge/concierge";
import { ToastViewport } from "@/components/ui/toast";
import { PostHogPageView } from "@/components/posthog-pageview";
import { SITE_URL, SITE_NAME } from "@/lib/site-url";
import { safeJsonForScript } from "@/lib/legal/qa";
import { Analytics } from "@vercel/analytics/next";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const tajawal = Tajawal({
  subsets: ["arabic"],
  variable: "--font-tajawal",
  display: "swap",
  weight: ["300", "400", "500", "700", "900"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "WakeelyPro | منصة توعية قانونية بالذكاء الاصطناعي في الإمارات + دليل المحامين المرخصين",
    template: "%s | WakeelyPro",
  },
  description:
    "منصة توعية قانونية بالذكاء الاصطناعي في الإمارات، مع دليل مجاني للمحامين المرخصين (تم التحقق من رقم العضوية في النقابة). ليست مكتب محاماة ولا تقدّم استشارات قانونية. الإجابات مولّدة بالذكاء الاصطناعي وقد تحتوي على أخطاء.",
  keywords: [
    "قانون",
    "محامي",
    "الإمارات",
    "تحليل عقد",
    "إيجار",
    "عمل",
    "مرور",
    "AI legal",
    "UAE lawyer",
    "legal document analysis",
  ],
  authors: [{ name: SITE_NAME }],
  openGraph: {
    type: "website",
    locale: "ar_AE",
    alternateLocale: "en_US",
    title: "WakeelyPro — منصة توعية قانونية بالذكاء الاصطناعي في الإمارات",
    description:
      "منصة توعية قانونية بالذكاء الاصطناعي في الإمارات + دليل المحامين المرخصين. ليست مكتب محاماة.",
    siteName: SITE_NAME,
    url: SITE_URL,
    images: [
      {
        url: "/og-image-ar.png",
        width: 1200,
        height: 630,
        alt: "WakeelyPro — منصة قانونية ذكية للأردن",
      },
      {
        url: "/og-image-en.png",
        width: 1200,
        height: 630,
        alt: "WakeelyPro — AI legal platform for UAE",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "WakeelyPro — منصة توعية قانونية بالذكاء الاصطناعي في الإمارات",
    description:
      "منصة توعية قانونية بالذكاء الاصطناعي في الإمارات + دليل المحامين المرخصين. ليست مكتب محاماة.",
    images: ["/og-image-ar.png"],
  },
  robots: {
    index: true,
    follow: true,
  },
  verification: {
    google: "RGFGOCIygJAl6VNbkMwK6BWbbEELO8Pk3IQdLv9GUEM",
  },
  icons: {
    icon: "/favicon.svg",
  },
  // Light-site declaration: stops Chrome Android "auto dark theme" (and
  // similar force-dark features) from re-coloring the page into unreadable
  // black-on-black text. Paired with `color-scheme: only light` in globals.css.
  other: {
    "color-scheme": "light",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#ffffff",
};

const organizationJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: SITE_URL,
      logo: `${SITE_URL}/logo.png`,
      description:
        "WakeelyPro is an AI legal education platform for UAE with a free directory of licensed lawyers (Bar membership number verified). WakeelyPro is NOT a law firm and does not provide legal advice or legal representation. Answers are AI-generated and may contain errors.",
      knowsAbout: [
        "AI legal document analysis",
        "Arabic legal knowledge",
        "Lawyer directory UAE",
        "Legal information",
      ],
      // Explicitly NOT a LegalService — WakeelyPro is a technology platform,
      // not a licensed law firm. Lawyers on the platform are independent
      // professionals, not employees.
      slogan: "منصة توعية قانونية بالذكاء الاصطناعي في الإمارات",
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: SITE_NAME,
      inLanguage: ["ar", "en"],
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Audit fix (§5.10): render lang/dir server-side from the NEXT_LOCALE
  // cookie (set by the locale provider) instead of hardcoding ar/rtl —
  // crawlers and no-JS clients previously always saw Arabic markup.
  let locale = "ar";
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") locale = raw;
  } catch {}
  const dir = locale === "ar" ? "rtl" : "ltr";
  // Concierge visibility (server side): only verified sessions get the
  // widget in SSR HTML — logged-out visitors never receive its markup, and
  // logged-in users don't wait for client sync. The component also guards
  // client-side via useSession for in-app login/logout transitions.
  let showConcierge = false;
  try {
    const session = await verifySession();
    showConcierge = session?.isVerified === true;
  } catch {}
  return (
    <html lang={locale} dir={dir} suppressHydrationWarning className={`${inter.variable} ${tajawal.variable}`}>
      <body className="min-h-screen bg-white text-ink-900 antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonForScript(organizationJsonLd) }}
        />
        <PostHogPageView />
        <LocaleProvider>
          <SessionProvider>
            <div className="flex min-h-screen flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">
              <ConstructionBanner />
              <SiteHeader />
              <main className="flex-1">{children}</main>
              <SiteFooter />
              {/* Legal aid concierge — bilingual voice+text assistant with
                  tool execution (successor of SiteAssistant, Phase 2). */}
              {showConcierge && <Concierge />}
              <ToastViewport />
              <LegalEntryGate />
            </div>
          </SessionProvider>
        </LocaleProvider>
        <Analytics />
      </body>
    </html>
  );
}
