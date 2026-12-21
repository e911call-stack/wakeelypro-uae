/**
 * Legal-agreement timestamp formatting — always Asia/Dubai.
 *
 * Contracts are UAE legal instruments, so every stamped date/time
 * shown to admins, signers, emails and PDFs uses the Dubai wall clock
 * (day name + date + time), while storage stays UTC in the DB.
 */

export function formatDubaiAr(d: Date): string {
  return new Intl.DateTimeFormat("ar-AE", {
    timeZone: "Asia/Dubai",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}

export function formatDubaiEn(d: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dubai",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

export function formatDubaiShort(d: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dubai",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

/** "2026-12-19" in Dubai — used in dispatch reference numbers. */
export function dubaiDateCompact(d: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dubai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
  return parts.replace(/-/g, "");
}
