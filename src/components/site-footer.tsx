"use client";

import type { ReactNode, ComponentType } from "react";
import Link from "next/link";
import Image from "next/image";
import { useLocale } from "@/lib/locale-provider";
import {
  Shield,
  Scale,
  Zap,
  Mail,
  MapPin,
  Globe,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  FileText,
} from "lucide-react";

const SUPPORT_EMAIL = "wakeelypro@gmail.com";

function ColumnTitle({ children }: { children: ReactNode }) {
  return (
    <h3 className="text-base font-bold text-ink-900">{children}</h3>
  );
}

function TitleDash() {
  return (
    <span aria-hidden className="mt-2 block h-1 w-10 rounded-full bg-accent-500" />
  );
}

function FooterLink({
  href,
  children,
  external,
}: {
  href: string;
  children: ReactNode;
  external?: boolean;
}) {
  const cls = "inline-flex min-h-11 items-center text-sm text-ink-600 transition-colors hover:text-brand-700";
  if (external) {
    return (
      <li>
        <a href={href} className={cls}>
          {children}
        </a>
      </li>
    );
  }
  return (
    <li>
      <Link href={href} className={cls}>
        {children}
      </Link>
    </li>
  );
}

function Feature({
  icon: Icon,
  label,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
}) {
  return (
    <span className="flex items-center gap-2">
      <Icon className="h-5 w-5 text-accent-500" />
      <span className="text-sm font-bold text-ink-800">{label}</span>
    </span>
  );
}

function Pipe() {
  return <span aria-hidden className="hidden h-4 w-px bg-ink-200 sm:block" />;
}

export function SiteFooter() {
  const { t, dir } = useLocale();
  const year = new Date().getFullYear();
  const Chevron = dir === "rtl" ? ChevronLeft : ChevronRight;

  return (
    <footer className="border-t border-ink-200 bg-ink-50/60">
      <div className="container-page py-12 lg:py-16">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12 md:gap-0">
          {/* Brand block (start side in RTL) */}
          <div className="md:col-span-4 md:pe-10">
            <Link href="/" className="inline-flex items-center" aria-label={t.brand}>
              <Image
                src="/logo.png"
                alt="WakeelyPro"
                width={187}
                height={40}
                className="h-9 w-auto object-contain"
                priority
              />
            </Link>
            <p className="mt-4 max-w-sm text-sm leading-7 text-ink-600">
              {t.footer.brandDesc1}
            </p>
            <p className="max-w-sm text-sm leading-7 text-ink-600">
              {t.footer.brandDesc2}
            </p>
            <span aria-hidden className="mt-3 block h-1 w-12 rounded-full bg-accent-500" />

            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3">
              <Feature icon={Shield} label={t.footer.features.protection} />
              <Pipe />
              <Feature icon={Scale} label={t.footer.features.expertise} />
              <Pipe />
              <Feature icon={Zap} label={t.footer.features.speed} />
            </div>

            <p className="mt-6 max-w-sm text-xs leading-6 text-ink-600">
              {t.footer.notLawFirm}
            </p>
            <p className="mt-2 max-w-sm text-xs leading-6 text-ink-600">
              <strong className="font-semibold">{t.footer.automatedAnswers}</strong> {t.footer.disclaimerNotice}
            </p>
            <p className="mt-2 max-w-sm text-xs leading-6 text-ink-600">
              {t.footer.directoryDisclaimer}
            </p>
          </div>

          {/* Product column */}
          <nav
            aria-label={t.footer.product}
            className="md:col-span-3 md:border-s md:border-ink-200 md:ps-8 md:pe-8"
          >
            <ColumnTitle>{t.footer.product}</ColumnTitle>
            <TitleDash />
            <ul className="mt-2">
              <FooterLink href="/services">{t.footer.services}</FooterLink>
              <FooterLink href="/pricing">{t.nav.pricing}</FooterLink>
              <FooterLink href="/library">{t.nav.learn}</FooterLink>
              <FooterLink href="/expats">{t.nav.expats}</FooterLink>
              <FooterLink href="/questions">{t.nav.qa}</FooterLink>
              <FooterLink href="/lawyers">{t.nav.lawyers}</FooterLink>
            </ul>
          </nav>

          {/* Legal column */}
          <nav
            aria-label={t.footer.legal}
            className="md:col-span-2 md:border-s md:border-ink-200 md:ps-8 md:pe-8"
          >
            <ColumnTitle>{t.footer.legal}</ColumnTitle>
            <TitleDash />
            <ul className="mt-2">
              <FooterLink href="/legal/terms">{t.footer.terms}</FooterLink>
              <FooterLink href="/legal/privacy">{t.footer.privacy}</FooterLink>
              <FooterLink href="/legal/disclaimer">{t.footer.disclaimer}</FooterLink>
              <FooterLink href={`mailto:${SUPPORT_EMAIL}`} external>
                {t.footer.cancelSubscription}
              </FooterLink>
              <FooterLink href={`mailto:${SUPPORT_EMAIL}`} external>
                {t.footer.contact}
              </FooterLink>
              <FooterLink href="/about">{t.footer.aboutPlatform}</FooterLink>
            </ul>
          </nav>

          {/* Contact column */}
          <div className="md:col-span-3 md:border-s md:border-ink-200 md:ps-8">
            <ColumnTitle>{t.footer.contact}</ColumnTitle>
            <TitleDash />

            <div className="mt-4 flex items-center gap-2.5">
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                aria-label={t.footer.contact}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-700 text-white transition-colors hover:bg-brand-800"
              >
                <Mail className="h-5 w-5" />
              </a>
              <Link
                href="/questions"
                aria-label={t.nav.qa}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-700 text-white transition-colors hover:bg-brand-800"
              >
                <CircleHelp className="h-5 w-5" />
              </Link>
              <Link
                href="/lawyers"
                aria-label={t.nav.lawyers}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-700 text-white transition-colors hover:bg-brand-800"
              >
                <Scale className="h-5 w-5" />
              </Link>
              <Link
                href="/contracts"
                aria-label={t.nav.contracts}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-700 text-white transition-colors hover:bg-brand-800"
              >
                <FileText className="h-5 w-5" />
              </Link>
            </div>

            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="mt-4 inline-flex items-center gap-2 text-sm text-ink-600 transition-colors hover:text-brand-700"
            >
              <Mail className="h-4 w-4 text-accent-500" />
              <span dir="ltr">{SUPPORT_EMAIL}</span>
            </a>

            <p className="mt-3 flex items-center gap-2 text-xs text-ink-500">
              <MapPin className="h-3.5 w-3.5" />
              {t.footer.madeIn}
            </p>
          </div>
        </div>
      </div>

      {/* Bottom strip: copyright + legal-help CTA straddling the divider.
          The CTA sits on the inline-start side because the concierge
          launcher (.wkc-root) is fixed to the inline-end corner for every
          verified session — an end-side CTA would sit under it. */}
      <div className="border-t border-ink-200 bg-white/50">
        <div className="container-page flex flex-col-reverse items-center justify-between gap-4 py-4 sm:flex-row sm:items-center sm:gap-4">
          <Link
            href="/questions"
            className="flex w-full items-center justify-center gap-3 rounded-2xl bg-brand-700 px-5 py-2.5 text-white shadow-lg shadow-brand-700/25 transition-colors hover:bg-brand-800 sm:w-auto sm:-mt-8"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15">
              <Globe className="h-4 w-4" />
            </span>
            <span className="text-sm font-semibold">{t.footer.legalHelp}</span>
            <Chevron className="h-4 w-4 opacity-80" />
          </Link>
          <p className="text-xs text-ink-500">
            © {year} {t.brand}.{" "}
            {t.footer.copyright.replace(/© \d{4} .+\. /, "")}
          </p>
        </div>
      </div>
    </footer>
  );
}
