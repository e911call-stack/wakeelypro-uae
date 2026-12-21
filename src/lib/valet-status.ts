/**
 * Document status transition rules for the Valet module.
 *
 * Statuses are stored as Arabic strings in the database to match the rest
 * of the app's UX. Keep this map in sync with the front-end status chips
 * and the `/api/valet/documents/*` routes.
 *
 * Lifecycle:
 *
 *   مسودة (Draft)
 *     ├─→ بانتظار معلومات (Awaiting Info)
 *     └─→ بانتظار مراجعة (Awaiting Review)
 *            ├─→ معتمد داخلياً (Internally Approved)
 *            └─→ مسودة (Draft)            ← request-changes
 *   معتمد داخلياً → جاهز للتصدير (Ready to Export)
 *   جاهز للتصدير → تم تصديره (Exported, terminal)
 *   تم تصديره → (terminal)
 *
 * Notes:
 *   - بانتظار معلومات can also return to مسودة or proceed to مراجعة.
 *   - Any "back to draft" path is allowed from review/approval states
 *     because that's what the request-changes flow does.
 */
export const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  'مسودة': ['بانتظار معلومات', 'بانتظار مراجعة'],
  'بانتظار معلومات': ['مسودة', 'بانتظار مراجعة'],
  'بانتظار مراجعة': ['معتمد داخلياً', 'مسودة'],
  'معتمد داخلياً': ['جاهز للتصدير'],
  'جاهز للتصدير': ['تم تصديره'],
  'تم تصديره': [],
}

/** All known status values (handy for dropdowns / validation). */
export const DOCUMENT_STATUSES = Object.keys(ALLOWED_TRANSITIONS)

/**
 * Returns true if `from → to` is an allowed transition.
 * Same-state transitions are always allowed (idempotent).
 */
export function canTransition(from: string | null | undefined, to: string): boolean {
  if (!from) return true // creating / first status: anything goes
  if (from === to) return true
  const allowed = ALLOWED_TRANSITIONS[from] ?? []
  return allowed.includes(to)
}

/**
 * Throw-style variant for server routes. Returns an error message in
 * Arabic if the transition is forbidden, or `null` if it is allowed.
 */
export function validateTransition(
  from: string | null | undefined,
  to: string,
): string | null {
  if (canTransition(from, to)) return null
  return `لا يمكن نقل المستند من حالة "${from ?? '—'}" إلى حالة "${to}" مباشرةً. المسار المسموح: ${(ALLOWED_TRANSITIONS[from!] ?? []).join('، ') || 'لا يوجد'}`
}
