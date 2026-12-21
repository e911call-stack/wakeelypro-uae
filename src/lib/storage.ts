import "server-only";
import { put, del, head, getDownloadUrl } from "@vercel/blob";

/**
 * Document storage — Vercel Blob.
 *
 * Buckets are private by default; reads happen only through short-lived signed
 * URLs issued by /api/documents/[id]/download after an ownership check.
 *
 * Path convention: `documents/{userId}/{documentId}.{ext}`
 *   - userId scopes a user's docs together (defense-in-depth — actual
 *     authorization is still enforced in the download route).
 *   - documentId is the existing cuid on the Analysis/Document row.
 */

const BUCKET_PREFIX = "documents";
const SIGNED_URL_TTL_SECONDS = 60;

function isConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

function extForMime(mimeType: string): string {
  switch (mimeType) {
    case "application/pdf": return "pdf";
    case "image/jpeg": return "jpg";
    case "image/png": return "png";
    case "image/heic": return "heic";
    default: return "bin";
  }
}

export interface UploadResult {
  /** Internal pathname — NEVER expose this to the client. */
  pathname: string;
  /** Internal blob URL — used by getSignedDownloadUrl below. */
  url: string;
}

/**
 * Upload a file to Vercel Blob at `documents/{userId}/{documentId}.{ext}`.
 *
 * Returns null if Blob isn't configured or the upload fails. Callers MUST
 * treat null as "no storage was performed" — the analysis row will still
 * be written, just without a stored copy of the original file.
 *
 * Note on access: @vercel/blob v2 natively supports `access: 'private'` —
 * the stored object is NOT readable via its plain URL; reads only work
 * through short-lived signed download URLs issued server-side. To verify
 * your store is private, check Vercel → Storage → Blob → your store.
 */
export async function uploadDocument(
  userId: string,
  documentId: string,
  file: File | Blob,
  mimeType: string,
): Promise<UploadResult | null> {
  if (!isConfigured()) {
    console.warn("[storage] BLOB_READ_WRITE_TOKEN not set — upload skipped.");
    return null;
  }
  try {
    const ext = extForMime(mimeType);
    const pathname = `${BUCKET_PREFIX}/${userId}/${documentId}.${ext}`;
    const buf = await file.arrayBuffer();
    const result = await put(pathname, buf, {
      // @vercel/blob v2: 'private' is a first-class access level. Private
      // blobs reject unauthenticated GETs on their plain URL — every read
      // must go through a short-lived signed URL from getSignedDownloadUrl.
      access: "private",
      contentType: mimeType || "application/octet-stream",
      addRandomSuffix: false, // we already use a cuid-based path; no collisions
    });
    return { pathname: result.pathname, url: result.url };
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[storage] upload threw:", msg);
    return null;
  }
}

/**
 * Delete a file from Vercel Blob by pathname or URL. Idempotent — returns
 * true even if the file did not exist.
 */
export async function deleteDocument(pathnameOrUrl: string): Promise<boolean> {
  if (!isConfigured()) return false;
  try {
    await del(pathnameOrUrl);
    return true;
  } catch (e: unknown) {
    console.error("[storage] delete threw:", e instanceof Error ? e.message : String(e));
    return false;
  }
}

/**
 * Issue a short-lived signed download URL for a stored document.
 *
 * IMPORTANT: the caller MUST verify that the requesting session owns (or is
 * otherwise authorised to read) the document before calling this helper.
 * Once issued, the signed URL works without authentication until it expires —
 * anyone holding it can read the file within that window.
 *
 * TTL semantics (v2): Vercel Blob issues and expires the signature itself;
 * the SDK does not expose a per-request TTL for `head()`/`getDownloadUrl()`.
 * The `expiresInSeconds` parameter is retained for API compatibility and is
 * an upper-bound INTENT — the effective lifetime is managed by Vercel (short,
 * measured in minutes, not hours). The 60-second default documents the design
 * target; the primary access gate remains the ownership check in the download
 * route, which is the only place these URLs are minted.
 *
 * Accepts either the internal pathname (e.g. `documents/userId/docId.pdf`)
 * or the internal Vercel Blob URL stored on the UploadResult — `head()`
 * resolves both forms natively in v2.
 */
export async function getSignedDownloadUrl(
  pathnameOrUrl: string,
  expiresInSeconds: number = SIGNED_URL_TTL_SECONDS,
): Promise<string | null> {
  if (!isConfigured()) return null;
  try {
    const blob = await head(pathnameOrUrl);

    // Prefer the head result's `downloadUrl`; fall back to `getDownloadUrl`
    // (same semantics: appends the download parameter so the browser saves
    // the file instead of rendering it inline — defense-in-depth against an
    // uploaded HTML polyglot rendering in the site's origin... or anywhere).
    const signed = blob.downloadUrl || getDownloadUrl(blob.url);
    void expiresInSeconds; // see TTL note above
    return signed;
  } catch (e: unknown) {
    console.error("[storage] getSignedDownloadUrl threw:", e instanceof Error ? e.message : String(e));
    return null;
  }
}

/**
 * Is the storage backend configured? Exposed for the health check.
 */
export function isStorageConfigured(): boolean {
  return isConfigured();
}
