"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useLocale } from "@/lib/locale-provider";
import { useSession } from "@/lib/session-provider";
import { cn } from "@/lib/utils";
import {
  Menu,
  X,
  Languages,
  User as UserIcon,
  LogOut,
  LayoutDashboard,
  GavelIcon,
  ShieldCheck,
  ClipboardCheck,
  MessageSquare,
  Bell,
  HelpCircle,
  Sparkles,
  ChevronDown,
  Home,
  BookOpen,
  FileText,
  Plane,
} from "lucide-react";

function isActivePath(href: string, pathname: string | null) {
  if (href === "/") return pathname === "/";
  return pathname?.startsWith(href) ?? false;
}

export function SiteHeader() {
  const { t, locale, setLocale, dir } = useLocale();
  const { user, signOut } = useSession();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const [moreMenu, setMoreMenu] = useState(false);
  const [mounted, setMounted] = useState(false);

  // Portal target must be available only on client
  useEffect(() => {
    setMounted(true);
  }, []);

  // Lock body scroll while the mobile menu is open, and close it on route change
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  useEffect(() => {
    setOpen(false);
    setMoreMenu(false);
  }, [pathname]);

  // Mega menu: Escape closes (keyboard parity with click/hover).
  useEffect(() => {
    if (!moreMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMoreMenu(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [moreMenu]);

  // Full list — used as-is for the mobile menu, where vertical space isn't tight.
  const navItems = [
    { href: "/expats", label: t.nav.expats },
    { href: "/library", label: t.nav.learn },
    { href: "/contracts", label: t.nav.contracts },
    { href: "/intake", label: locale === "ar" ? "حلّل حالتك" : "Analyze" },
    { href: "/lawyers", label: t.nav.lawyers },
    { href: "/find-lawyer", label: t.nav.findLawyer },
    { href: "/questions", label: t.nav.qa },
    { href: "/pricing", label: t.nav.pricing },
  ];

  // Expats is promoted to the top of the menu (it used to be buried inside
  // "More"). Chrome shapes Arabic text slightly wider than the other engines,
  // which made a 5-item desktop row overflow into the language / login
  // controls (the "المزيد" button ended up underneath the EN button).
  // The desktop row is therefore capped at 3 primary items + "More" so the
  // row fits every desktop width from 1024px up in every browser.
  const moreHrefs: string[] = [
    "/contracts",
    "/lawyers",
    "/find-lawyer",
    "/questions",
    "/pricing",
  ];
  // مولّد العقود is a money page — on wide desktops (xl+) there is comfortable
  // room for it in the primary row (verified in Chromium: ≈60-170px of slack
  // from 1280 to 1920px), so it graduates out of "More" there via CSS-only
  // classes: hidden in the primary row below xl, hidden in More at xl+.
  const xlPrimaryHrefs = ["/contracts"];
  const primaryNavItems = navItems.filter(
    (item) => !moreHrefs.includes(item.href) || xlPrimaryHrefs.includes(item.href),
  );
  const moreNavItems = navItems.filter((item) => moreHrefs.includes(item.href));
  const isMoreActive = moreNavItems.some((item) => isActivePath(item.href, pathname));

  // Desktop mega menu columns (rendered inside the "More" panel).
  // Featured CTA card is last in DOM → physically left in RTL.
  const megaColumns: Array<{ title: string; links: Array<{ href: string; label: string; desc: string }> }> = [
    {
      title: locale === "ar" ? "الخدمات القانونية" : "Legal services",
      links: [
        { href: "/contracts", label: t.nav.contracts, desc: locale === "ar" ? "صياغة ومراجعة العقود" : "Draft & review contracts" },
        { href: "/intake", label: locale === "ar" ? "حلّل حالتك" : "Analyze your case", desc: locale === "ar" ? "تحليل ذكي لقضيتك" : "AI case analysis" },
        { href: "/pricing", label: t.nav.pricing, desc: locale === "ar" ? "خطط وأسعار واضحة" : "Plans & pricing" },
      ],
    },
    {
      title: locale === "ar" ? "المعرفة والتعلم" : "Learn",
      links: [
        { href: "/library", label: t.nav.learn, desc: locale === "ar" ? "كل ما يشرح القانون في مكان واحد" : "Everything that explains the law, in one place" },
        { href: "/library?tab=guides", label: t.nav.guides, desc: locale === "ar" ? "أدلة عملية خطوة بخطوة" : "Step-by-step practical guides" },
        { href: "/library?tab=understand", label: t.nav.easyLaw, desc: locale === "ar" ? "القانون ببساطة" : "Law made simple" },
        { href: "/expats", label: t.nav.expats, desc: locale === "ar" ? "للمغتربين والأجانب" : "For expats & foreigners" },
      ],
    },
    {
      title: locale === "ar" ? "المجتمع والمحامون" : "Community & lawyers",
      links: [
        { href: "/questions", label: t.nav.qa, desc: locale === "ar" ? "أسئلة وإجابات موثّقة" : "Questions & verified answers" },
        { href: "/lawyers", label: t.nav.lawyers, desc: locale === "ar" ? "تصفّح المحامين الموثّقين" : "Browse verified lawyers" },
        { href: "/find-lawyer", label: t.nav.findLawyer, desc: locale === "ar" ? "اعثر على محامٍ مناسب" : "Find the right lawyer" },
      ],
    },
  ];

  const isActive = (href: string) => isActivePath(href, pathname);
  const isExpats = (href: string) => href === "/expats";

  // Bottom tab bar: quick access to the handful of things people reach for
  // most on mobile. The last tab opens the full slide-in drawer.
  const bottomNavItems: Array<
    | { type: "link"; href: string; label: string; icon: typeof Home }
    | { type: "menu"; label: string; icon: typeof Home }
  > = [
    { type: "link", href: "/", label: t.nav.home, icon: Home },
    { type: "link", href: "/expats", label: locale === "ar" ? "المغتربون" : "Expats", icon: Plane },
    { type: "link", href: "/library", label: locale === "ar" ? "المكتبة" : "Library", icon: BookOpen },
    { type: "link", href: "/intake", label: locale === "ar" ? "حلّل" : "Analyze", icon: Sparkles },
    { type: "menu", label: locale === "ar" ? "القائمة" : "Menu", icon: Menu },
  ];

  const dashboardHref =
    user?.role === "LAWYER"
      ? "/attorney"
      : user?.role === "ADMIN"
        ? "/admin"
        : "/app";

  // Drawer sections — a flat 10-item list reads as clutter on a phone, so the
  // drawer groups the pages: four "start here" entries, then every service.
  const quickDrawerHrefs = ["/expats", "/library", "/intake"];
  const quickDrawerItems = [
    { href: "/", label: t.nav.home },
    ...navItems.filter((item) => quickDrawerHrefs.includes(item.href)),
  ];
  const serviceDrawerItems = navItems.filter((item) => !quickDrawerHrefs.includes(item.href));
  const drawerSectionLabel = (ar: string, en: string) => (
    <div className="px-3 pb-1 pt-4 text-[11px] font-bold text-ink-400 first:pt-1">
      {locale === "ar" ? ar : en}
    </div>
  );
  const renderDrawerLink = (item: { href: string; label: string }) => (
    <Link
      key={item.href}
      href={item.href}
      onClick={() => setOpen(false)}
      className={cn(
        "flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium",
        isExpats(item.href)
          ? "bg-accent-50 font-semibold text-accent-700 ring-1 ring-accent-200"
          : isActive(item.href)
            ? "bg-brand-50 text-brand-700"
            : "text-ink-700 hover:bg-ink-50",
      )}
    >
      {isExpats(item.href) && <Plane className="h-4 w-4" />}
      {item.label}
      {isExpats(item.href) && (
        <span className="ms-auto rounded-full bg-accent-600 px-1.5 py-0.5 text-[9px] font-bold leading-none text-white">
          {locale === "ar" ? "جديد" : "NEW"}
        </span>
      )}
    </Link>
  );

  // Mobile drawer — rendered via portal to avoid being constrained by the header's stacking context
  const drawer = (
    <>
      {/* Backdrop */}
      <div
        className={cn(
          "fixed inset-0 z-[60] bg-ink-900/50 backdrop-blur-[1px] transition-opacity duration-300 lg:hidden",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={() => setOpen(false)}
        aria-hidden="true"
      />

      {/* Drawer panel — slides in from the trailing edge (right in LTR, left in RTL) */}
      <div
        className={cn(
          "fixed inset-y-0 end-0 z-[70] flex w-[82%] max-w-xs flex-col bg-white shadow-2xl transition-transform duration-300 ease-out lg:hidden",
          open
            ? "translate-x-0"
            : dir === "rtl"
              ? "-translate-x-full"
              : "translate-x-full",
        )}
        role="dialog"
        aria-modal="true"
        aria-label={locale === "ar" ? "قائمة التنقل" : "Navigation menu"}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-ink-100 px-4">
          <Link href="/" onClick={() => setOpen(false)} className="flex shrink-0 items-center">
            <Image
              src="/logo.png"
              alt="WakeelyPro"
              width={120}
              height={24}
              className="h-7 w-auto object-contain"
              priority
            />
          </Link>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="grid h-9 w-9 place-items-center rounded-lg text-ink-500 hover:bg-ink-50"
            aria-label={locale === "ar" ? "إغلاق" : "Close"}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-3">
          {user && (
            <div className="mb-3 flex items-center gap-3 rounded-xl bg-ink-50 px-3 py-3">
              <div className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-brand-600 to-brand-400 text-sm font-bold text-white">
                {user.name?.[0] ?? "U"}
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-ink-900">{user.name}</div>
                <div className="truncate text-xs text-ink-500">{user.phone}</div>
              </div>
            </div>
          )}

          <nav className="flex flex-col gap-1">
            {drawerSectionLabel("ابدأ من هنا", "Start here")}
            {quickDrawerItems.map(renderDrawerLink)}
            {drawerSectionLabel("كل الخدمات", "All services")}
            {serviceDrawerItems.map(renderDrawerLink)}
          </nav>

          {user && (
            <>
              <div className="my-3 border-t border-ink-100" />
              <nav className="flex flex-col gap-1">
                <Link
                  href={dashboardHref}
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-ink-700 hover:bg-ink-50"
                >
                  <LayoutDashboard className="h-4 w-4" />
                  {t.nav.dashboard}
                </Link>
                <Link
                  href="/app/messages"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-ink-700 hover:bg-ink-50"
                >
                  <MessageSquare className="h-4 w-4" />
                  {locale === "ar" ? "الرسائل" : "Messages"}
                </Link>
                <Link
                  href="/app/notifications"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-ink-700 hover:bg-ink-50"
                >
                  <Bell className="h-4 w-4" />
                  {locale === "ar" ? "الإشعارات" : "Notifications"}
                </Link>
                {user.role === "ADMIN" && (
                  <Link
                    href="/admin"
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-ink-700 hover:bg-ink-50"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    {t.nav.admin}
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => {
                    signOut();
                    setOpen(false);
                  }}
                  className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-start text-sm font-medium text-rose-600 hover:bg-rose-50"
                >
                  <LogOut className="h-4 w-4" />
                  {t.nav.logout}
                </button>
              </nav>
            </>
          )}
        </div>

        <div className="shrink-0 border-t border-ink-100 p-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLocale(locale === "ar" ? "en" : "ar")}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-ink-200 px-2.5 py-2 text-xs font-semibold text-ink-700"
            >
              <Languages className="h-3.5 w-3.5" />
              {locale === "ar" ? "English" : "العربية"}
            </button>
            {!user && (
              <div className="flex flex-1 items-center gap-2">
                <Link
                  href="/auth/register"
                  onClick={() => setOpen(false)}
                  className="flex flex-1 items-center justify-center rounded-lg border border-ink-200 px-2.5 py-2 text-xs font-semibold text-ink-700"
                >
                  {t.nav.signup}
                </Link>
                <Link
                  href="/auth/login"
                  onClick={() => setOpen(false)}
                  className="flex flex-1 items-center justify-center rounded-lg bg-ink-900 px-3 py-2 text-xs font-semibold text-white"
                >
                  {t.nav.login}
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );

  // Bottom tab bar — native-app-style quick access, mobile only. Rendered
  // through the same body portal as the drawer: inside <header>, `fixed`
  // resolves against the header box (backdrop-filter creates a containing
  // block), which pinned the bar over the logo instead of the screen bottom.
  const bottomBar = (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 flex items-stretch border-t border-ink-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden"
      aria-label={locale === "ar" ? "التنقل السريع" : "Quick navigation"}
    >
      {bottomNavItems.map((item) => {
        const Icon = item.icon;
        if (item.type === "menu") {
          return (
            <button
              key="menu"
              type="button"
              onClick={() => setOpen((o) => !o)}
              className={cn(
                "flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium",
                open ? "text-brand-700" : "text-ink-500",
              )}
            >
              <Icon className="h-5 w-5" />
              {item.label}
            </button>
          );
        }
        const active = isActive(item.href);
        const expats = isExpats(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium",
              expats
                ? active
                  ? "text-accent-700"
                  : "text-accent-600"
                : active
                  ? "text-brand-700"
                  : "text-ink-500",
            )}
          >
            <Icon className="h-5 w-5" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <>
      <header
        className="sticky top-0 z-40 w-full border-b border-ink-200/70 bg-white/80 backdrop-blur-lg"
        onMouseLeave={() => setMoreMenu(false)}
      >
        <div className="container-page relative flex h-16 items-center justify-between gap-2">
          <Link href="/" className="flex shrink-0 items-center">
            <Image
              src="/logo.png"
              alt="WakeelyPro"
              width={140}
              height={40}
              className="h-10 w-auto object-contain xl:h-12"
              priority
            />
          </Link>

          <nav className="hidden min-w-0 flex-1 items-center gap-1 overflow-x-clip lg:flex xl:gap-1.5">
            {primaryNavItems.map((item) =>
              isExpats(item.href) ? (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-[13px] font-semibold transition-colors xl:px-4 xl:text-sm",
                    isActive(item.href)
                      ? "bg-accent-600 text-white shadow-sm"
                      : "bg-accent-50 text-accent-700 ring-1 ring-accent-200 hover:bg-accent-100",
                  )}
                >
                  <Plane className="h-3.5 w-3.5" />
                  {item.label}
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[9px] font-bold leading-none",
                      isActive(item.href) ? "bg-white/20 text-white" : "bg-accent-600 text-white",
                    )}
                  >
                    {locale === "ar" ? "جديد" : "NEW"}
                  </span>
                </Link>
              ) : (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "whitespace-nowrap rounded-lg px-3 py-2 text-[13px] font-medium transition-colors xl:px-4 xl:text-sm",
                    xlPrimaryHrefs.includes(item.href) && "hidden xl:inline",
                    isActive(item.href)
                      ? "bg-brand-50 text-brand-700"
                      : "text-ink-700 hover:bg-ink-50 hover:text-ink-900",
                  )}
                >
                  {item.label}
                </Link>
              ),
            )}

            {moreNavItems.length > 0 && (
              <div onMouseEnter={() => setMoreMenu(true)}>
                <button
                  type="button"
                  aria-haspopup="true"
                  onClick={() => setMoreMenu((o) => !o)}
                  className={cn(
                    "flex items-center gap-1 whitespace-nowrap rounded-lg px-2 py-2 text-[13px] font-medium transition-colors xl:px-3 xl:text-sm",
                    isMoreActive
                      ? "bg-brand-50 text-brand-700"
                      : "text-ink-700 hover:bg-ink-50 hover:text-ink-900",
                  )}
                  aria-expanded={moreMenu}
                >
                  {locale === "ar" ? "المزيد" : "More"}
                  <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", moreMenu && "rotate-180")} />
                </button>

              </div>
            )}
          </nav>

          {/* Desktop mega menu — full-width panel under the header bar.
              Featured CTA card is last in DOM → physically left in RTL. */}
          {moreMenu && (
            <div
              className="absolute inset-x-0 top-full z-20 hidden lg:block"
              onMouseEnter={() => setMoreMenu(true)}
            >
              <div className="pt-2">
                <div className="overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-xl">
                  <div className="grid grid-cols-4 gap-6 p-6">
                    {megaColumns.map((col) => (
                      <div key={col.title}>
                        <div className="mb-3 text-[11px] font-bold uppercase tracking-wide text-ink-400">
                          {col.title}
                        </div>
                        <div className="space-y-1">
                          {col.links.map((link) => (
                            <Link
                              key={link.href}
                              href={link.href}
                              onClick={() => setMoreMenu(false)}
                              className={cn(
                                "block rounded-lg px-2.5 py-2 transition-colors",
                                xlPrimaryHrefs.includes(link.href) && "xl:hidden",
                                isActive(link.href)
                                  ? "bg-brand-50"
                                  : "hover:bg-ink-50",
                              )}
                            >
                              <span className={cn(
                                "block text-sm font-medium",
                                isActive(link.href) ? "text-brand-700" : "text-ink-900",
                              )}>
                                {link.label}
                              </span>
                              <span className="block text-xs text-ink-500">{link.desc}</span>
                            </Link>
                          ))}
                        </div>
                      </div>
                    ))}

                    {/* Featured card — “اسأل محامياً الآن” */}
                    <div className="flex flex-col rounded-2xl bg-gradient-to-br from-brand-600 to-accent-600 p-5 text-white">
                      <Sparkles className="h-7 w-7" />
                      <h3 className="mt-3 text-base font-bold leading-snug">
                        {locale === "ar" ? "اسأل محامياً الآن" : "Ask a lawyer now"}
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-white/85">
                        {locale === "ar"
                          ? "اطرح سؤالك القانوني واحصل على إجابة من محامٍ موثّق — أو إجابة أولية مبنية على مصادر قانونية آلية."
                          : "Post your legal question and get an answer from a verified lawyer — or a grounded AI first answer."}
                      </p>
                      <div className="mt-auto pt-4">
                        <Link
                          href="/questions/ask"
                          onClick={() => setMoreMenu(false)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-brand-700 shadow-sm transition-colors hover:bg-brand-50"
                        >
                          <MessageSquare className="h-4 w-4" />
                          {locale === "ar" ? "اطرح سؤالك" : "Ask your question"}
                        </Link>
                        <div className="mt-2.5">
                          <Link
                            href="/legal-aid"
                            onClick={() => setMoreMenu(false)}
                            className="text-xs font-medium text-white/85 underline-offset-2 hover:text-white hover:underline"
                          >
                            {locale === "ar" ? "تحتاج مساعدة قانونية؟" : "Need legal aid?"}
                          </Link>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="relative z-10 flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setLocale(locale === "ar" ? "en" : "ar")}
              className="hidden items-center gap-1.5 rounded-lg border border-ink-200 px-2.5 py-1.5 text-xs font-semibold text-ink-700 transition-colors hover:bg-ink-50 lg:inline-flex"
              aria-label={t.nav.language}
            >
              <Languages className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">{locale === "ar" ? "EN" : "العربية"}</span>
            </button>

            {user ? (
              <div className="flex items-center gap-2">
                <Link
                  href="/app/messages"
                  className="hidden h-9 w-9 place-items-center rounded-lg border border-ink-200 bg-white text-ink-700 hover:bg-ink-50 sm:grid"
                  aria-label={locale === "ar" ? "الرسائل" : "Messages"}
                  title={locale === "ar" ? "الرسائل" : "Messages"}
                >
                  <MessageSquare className="h-4 w-4" />
                </Link>
                <Link
                  href="/app/notifications"
                  className="hidden h-9 w-9 place-items-center rounded-lg border border-ink-200 bg-white text-ink-700 hover:bg-ink-50 sm:grid"
                  aria-label={locale === "ar" ? "الإشعارات" : "Notifications"}
                  title={locale === "ar" ? "الإشعارات" : "Notifications"}
                >
                  <Bell className="h-4 w-4" />
                </Link>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setUserMenu((o) => !o)}
                    className="flex items-center gap-2 rounded-lg border border-ink-200 bg-white px-2 py-1.5 text-sm font-semibold text-ink-700 hover:bg-ink-50"
                  >
                    <div className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-brand-600 to-brand-400 text-xs font-bold text-white">
                      {user.name?.[0] ?? "U"}
                    </div>
                    <span className="hidden sm:inline">{user.name.split(" ")[0]}</span>
                  </button>
                {userMenu && (
                  <>
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setUserMenu(false)}
                    />
                    <div className="absolute end-0 z-20 mt-2 w-56 max-w-[90vw] overflow-hidden rounded-xl border border-ink-200 bg-white shadow-lg">
                      <div className="border-b border-ink-100 px-4 py-3">
                        <div className="text-sm font-semibold text-ink-900">{user.name}</div>
                        <div className="text-xs text-ink-500">{user.phone}</div>
                      </div>
                      <div className="py-1">
                        <Link
                          href={dashboardHref}
                          className="flex items-center gap-2 px-4 py-2 text-sm text-ink-700 hover:bg-ink-50"
                          onClick={() => setUserMenu(false)}
                        >
                          <LayoutDashboard className="h-4 w-4" />
                          {t.nav.dashboard}
                        </Link>
                        {user.role === "CITIZEN" && (
                          <>
                            <Link
                              href="/intake"
                              className="flex items-center gap-2 px-4 py-2 text-sm text-ink-700 hover:bg-ink-50"
                              onClick={() => setUserMenu(false)}
                            >
                              <Sparkles className="h-4 w-4" />
                              {locale === "ar" ? "تحليل قانوني ذكي" : "AI Legal Intake"}
                            </Link>
                            <Link
                              href="/matters"
                              className="flex items-center gap-2 px-4 py-2 text-sm text-ink-700 hover:bg-ink-50"
                              onClick={() => setUserMenu(false)}
                            >
                              <HelpCircle className="h-4 w-4" />
                              {locale === "ar" ? "قضاياي الخاصة" : "My Private Matters"}
                            </Link>
                            <Link
                              href="/app/messages"
                              className="flex items-center gap-2 px-4 py-2 text-sm text-ink-700 hover:bg-ink-50"
                              onClick={() => setUserMenu(false)}
                            >
                              <MessageSquare className="h-4 w-4" />
                              {locale === "ar" ? "الرسائل" : "Messages"}
                            </Link>
                            <Link
                              href="/app/contracts"
                              className="flex items-center gap-2 px-4 py-2 text-sm text-ink-700 hover:bg-ink-50"
                              onClick={() => setUserMenu(false)}
                            >
                              <FileText className="h-4 w-4" />
                              {locale === "ar" ? "عقودي" : "My Contracts"}
                            </Link>
                          </>
                        )}
                        {user.role === "LAWYER" && (
                          <>
                            <Link
                              href="/lawyer/dashboard"
                              className="flex items-center gap-2 px-4 py-2 text-sm text-ink-700 hover:bg-ink-50"
                              onClick={() => setUserMenu(false)}
                            >
                              <GavelIcon className="h-4 w-4" />
                              {t.nav.lawyerArea}
                            </Link>
                            <Link
                              href="/attorney"
                              className="flex items-center gap-2 px-4 py-2 text-sm text-ink-700 hover:bg-ink-50"
                              onClick={() => setUserMenu(false)}
                            >
                              <ClipboardCheck className="h-4 w-4" />
                              {t.nav.reviewQueue}
                            </Link>
                          </>
                        )}
                        {user.role === "ADMIN" && (
                          <Link
                            href="/admin"
                            className="flex items-center gap-2 px-4 py-2 text-sm text-ink-700 hover:bg-ink-50"
                            onClick={() => setUserMenu(false)}
                          >
                            <ShieldCheck className="h-4 w-4" />
                            {t.nav.admin}
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            signOut();
                            setUserMenu(false);
                          }}
                          className="flex w-full items-center gap-2 px-4 py-2 text-sm text-rose-600 hover:bg-rose-50"
                        >
                          <LogOut className="h-4 w-4" />
                          {t.nav.logout}
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
              </div>
            ) : (
              <div className="hidden items-center gap-2 sm:flex">
                <Link
                  href="/auth/register"
                  className="inline-flex items-center gap-2 rounded-lg border border-ink-200 px-3 py-2 text-[13px] font-semibold text-ink-700 hover:bg-ink-50 xl:px-3.5 xl:text-sm"
                >
                  {t.nav.signup}
                </Link>
                <Link
                  href="/auth/login"
                  className="inline-flex items-center gap-2 rounded-lg bg-ink-900 px-3 py-2 text-[13px] font-semibold text-white hover:bg-ink-800 xl:px-3.5 xl:text-sm"
                >
                  <UserIcon className="h-4 w-4" />
                  {t.nav.login}
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-ink-200 text-ink-700 hover:bg-ink-50 lg:hidden"
              aria-label="Menu"
            >
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile drawer + bottom tab bar rendered via portal — escapes the
          header's stacking context AND its backdrop-filter containing block
          (backdrop-filter makes <header> the positioning parent for `fixed`
          descendants, which pinned the tab bar over the logo instead of the
          bottom of the screen). */}
      {mounted && createPortal(
        <>
          {drawer}
          {bottomBar}
        </>,
        document.body,
      )}
    </>
  );
}
