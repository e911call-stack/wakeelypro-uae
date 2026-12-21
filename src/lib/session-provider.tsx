"use client";

import {createContext, useContext, useEffect, useMemo, useState, type ReactNode} from "react";

export interface SessionUser {
  id: string;
  name: string;
  role: "CITIZEN" | "LAWYER" | "ADMIN";
  phone: string;
  email?: string;
  lawyerId?: string;
  /** Mirrors the JWT site-gate claim (see SessionPayload.isVerified). */
  isVerified?: boolean;
}

interface SessionContextValue {
  user: SessionUser | null;
  setUser: (u: SessionUser | null) => void;
  signOut: (opts?: { redirectTo?: string }) => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

const STORAGE_KEY = "lnp.session";

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<SessionUser | null>(null);
  const [_synced, setSynced] = useState(false);

  // Paint from localStorage instantly, then ALWAYS revalidate against the
  // server cookie (/api/auth/me). The cached copy can be stale — older
  // shapes without isVerified/role, a demoted/promoted role, or a revoked
  // session — and trusting it forever made UI (header, concierge gate)
  // disagree with the authoritative cookie.
  useEffect(() => {
    let cancelled = false;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) setUserState(JSON.parse(raw));
    } catch {}
    fetch("/api/auth/me")
      .then(async (r) => {
        if (cancelled) return;
        if (r.status === 401) {
          // Server says no session — drop the stale cached user.
          setUserState(null);
          try {
            window.localStorage.removeItem(STORAGE_KEY);
          } catch {}
          return;
        }
        if (!r.ok) return;
        const data = await r.json().catch(() => null);
        if (!cancelled && data?.user) {
          setUserState(data.user);
          try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data.user));
          } catch {}
        }
      })
      .catch(() => {
        // Network error: keep the cached user (cookie may still be valid).
      })
      .finally(() => {
        if (!cancelled) setSynced(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const value = useMemo<SessionContextValue>(
    () => ({
      user,
      setUser: (u) => {
        setUserState(u);
        try {
          if (u) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(u));
          else window.localStorage.removeItem(STORAGE_KEY);
        } catch {}
      },
      // Sign out: clear client state, call the server to clear the cookie,
      // THEN do a full-page reload to a target route. The reload is essential
      // because the current page was rendered server-side with the (now-stale)
      // session — without a reload, the page content stays "logged in" until
      // the user manually refreshes.
      signOut: async (opts?: { redirectTo?: string }) => {
        const target = opts?.redirectTo ?? "/";
        // 1. Clear React state immediately (so the UI feels responsive).
        setUserState(null);
        // 2. Clear localStorage.
        try {
          window.localStorage.removeItem(STORAGE_KEY);
        } catch {}
        // 3. Tell the server to clear the cookie. Await so the cookie is
        //    guaranteed to be cleared before we reload — otherwise the
        //    reload might land before the cookie is gone and re-establish
        //    the logged-in state.
        try {
          await fetch("/api/auth/signout", { method: "POST" });
        } catch {
          // Network error — proceed with the reload anyway, since the
          // client-side state + localStorage are already cleared. The
          // cookie will eventually expire on its own (7-day maxAge).
        }
        // 4. Full-page reload. Using window.location.href (not router.push)
        //    so the browser does a hard navigation — no cached RSC payload,
        //    no client-side state carried over. The server re-evaluates the
        //    (now-cleared) cookie and renders the target page as logged-out.
        window.location.href = target;
      },
    }),
    [user],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used within SessionProvider");
  return ctx;
}
