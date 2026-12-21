"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { defaultLocale, dictionaries, dir, type Locale } from "./i18n";

interface LocaleContextValue {
  locale: Locale;
  setLocale: (l: Locale) => void;
  dir: "rtl" | "ltr";
  t: (typeof dictionaries)["ar"];
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

const STORAGE_KEY = "lnp.locale";

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(defaultLocale);
  const router = useRouter();

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY) as Locale | null;
      if (stored === "ar" || stored === "en") {
        setLocaleState(stored);
        document.cookie = `NEXT_LOCALE=${stored}; path=/; maxAge=${60 * 60 * 24 * 365}; SameSite=Lax`;
      }
    } catch {}
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    html.lang = locale;
    html.dir = dir(locale);
  }, [locale]);

  const value = useMemo<LocaleContextValue>(
    () => ({
      locale,
      setLocale: (l) => {
        setLocaleState(l);
        try {
          window.localStorage.setItem(STORAGE_KEY, l);
          document.cookie = `NEXT_LOCALE=${l}; path=/; maxAge=${60 * 60 * 24 * 365}; SameSite=Lax`;
        } catch {}
        // Re-fetch server-rendered content (e.g. the homepage) so it picks
        // up the new NEXT_LOCALE cookie without a full page reload.
        router.refresh();
      },
      dir: dir(locale),
      t: dictionaries[locale] as (typeof dictionaries)["ar"],
    }),
    [locale, router],
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error("useLocale must be used within LocaleProvider");
  return ctx;
}
