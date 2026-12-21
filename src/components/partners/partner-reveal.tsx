"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Scroll-reveal wrapper for the partners team page.
 *
 * Progressive by design:
 * - SSR / no-JS: children render fully visible — content is never hidden
 *   in the server markup, so crawlers and no-JS clients lose nothing.
 * - JS: an element that sits below the fold at mount time is hidden right
 *   after hydration (invisible to the user, since it is off-screen) and
 *   slides up once when it enters the viewport (IntersectionObserver).
 * - An element already on screen at mount (tall viewports) is left visible.
 * - prefers-reduced-motion: nothing is hidden, nothing animates.
 */
export function PartnerReveal({
  children,
  className = "",
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  /** Stagger delay in ms applied when the element reveals. */
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // Already on screen: keep it simple and visible.
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight && rect.bottom > 0) return;

    el.classList.add("pp-reveal--hidden");
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          el.style.transitionDelay = `${delay}ms`;
          el.classList.remove("pp-reveal--hidden");
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -48px 0px" },
    );
    observer.observe(el);

    return () => {
      observer.disconnect();
      el.classList.remove("pp-reveal--hidden");
      el.style.transitionDelay = "";
    };
  }, [delay]);

  return (
    <div ref={ref} className={`pp-reveal ${className}`}>
      {children}
    </div>
  );
}
