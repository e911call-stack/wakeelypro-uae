export const DISCLAIMER_VERSION = "v1.1-2026-12-13";

const STORAGE_KEY = "disclaimer_accepted";

interface DisclaimerData {
  version: string;
  timestamp: string;
}

export function getDisclaimerAccepted(): boolean {
  if (typeof window === "undefined") return false;
  const stored = localStorage.getItem(STORAGE_KEY);
  if (!stored) return false;
  try {
    const { version } = JSON.parse(stored) as DisclaimerData;
    return version === DISCLAIMER_VERSION;
  } catch {
    return false;
  }
}

export function setDisclaimerAccepted(): void {
  if (typeof window === "undefined") return;
  const data: DisclaimerData = {
    version: DISCLAIMER_VERSION,
    timestamp: new Date().toISOString(),
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  auditDisclaimerAcceptance();
}

/**
 * POST the acceptance to /api/disclaimer-audit so acknowledgments are
 * server-provable (AuditLog, action "disclaimer.acknowledged") instead of
 * living only in localStorage.
 *
 * Fire-and-forget by design: audit delivery must never block or break the
 * acceptance UX, and localStorage stays the primary UX record. Failures
 * (offline, rate limit, ad-blocker) are silently ignored — the endpoint's
 * rate limit is 20/min/IP, far above any real acceptance rate.
 *
 * Wired INSIDE setDisclaimerAccepted so every acceptance surface (the
 * full-screen LegalEntryGate and the inline DisclaimerAcceptButton) is
 * covered from a single choke point.
 */
function auditDisclaimerAcceptance(): void {
  if (typeof window === "undefined") return;
  const language = document.documentElement.lang === "en" ? "en" : "ar";
  const pagePath = window.location?.pathname ?? "/";
  void fetch("/api/disclaimer-audit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      disclaimerVersion: DISCLAIMER_VERSION,
      language,
      pagePath,
    }),
    keepalive: true,
  }).catch(() => undefined);
}

export function getDisclaimerTimestamp(): string | null {
  if (typeof window === "undefined") return null;
  const stored = localStorage.getItem(STORAGE_KEY);
  if (!stored) return null;
  try {
    const { timestamp } = JSON.parse(stored) as DisclaimerData;
    return timestamp;
  } catch {
    return null;
  }
}
