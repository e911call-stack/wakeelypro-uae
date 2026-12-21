// Deep-link + share helpers for the Easy Law library.
// The canonical deep link is `/easy-law/<slug>`.

export function buildInfographicUrl(slug: string, origin?: string): string {
  const base = origin ?? (typeof window !== "undefined" ? window.location.origin : "");
  return `${base}/easy-law/${encodeURIComponent(slug)}`;
}

export function buildWhatsAppShareUrl(title: string, url: string): string {
  const text = `${title}\n${url}`;
  return `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for older browsers / non-secure contexts.
    try {
      const el = document.createElement("textarea");
      el.value = text;
      el.setAttribute("readonly", "");
      el.style.position = "fixed";
      el.style.opacity = "0";
      document.body.appendChild(el);
      el.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(el);
      return ok;
    } catch {
      return false;
    }
  }
}

export type NativeShareInput = {
  title: string;
  text: string;
  url: string;
};

/**
 * Uses the Web Share API when available (mobile native sheet), otherwise
 * falls back to copying the deep link to the clipboard.
 * Returns true if the user ended up sharing/copying, false if they cancelled.
 */
export async function shareInfographic(input: NativeShareInput): Promise<"shared" | "copied" | "cancelled"> {
  const nav = typeof navigator !== "undefined" ? navigator : null;
  if (nav && typeof nav.share === "function") {
    try {
      await nav.share({ title: input.title, text: input.text, url: input.url });
      return "shared";
    } catch (err) {
      // AbortError => user closed the sheet; fall through to copy otherwise.
      if (err instanceof DOMException && err.name === "AbortError") {
        return "cancelled";
      }
    }
  }
  const ok = await copyToClipboard(input.url);
  return ok ? "copied" : "cancelled";
}

export type ImageShareInput = {
  imageUrl: string;
  fileName: string;
  title: string;
  text: string;
  linkUrl: string;
};

export type ImageShareResult =
  | "shared-file" // native sheet opened with the actual picture attached (like iPhone Photos share)
  | "shared-link" // native sheet opened with just the link (file sharing unsupported)
  | "downloaded" // no native share at all (desktop) — image file was downloaded instead
  | "copied" // last-resort fallback — link copied to clipboard
  | "cancelled";

/**
 * Shares the infographic as an actual image file wherever the platform
 * supports it (iOS/Android native share sheet — WhatsApp, Messages, Mail,
 * Save to Photos, AirDrop, etc. all receive the picture directly, with
 * nothing to install and no link to open). Falls back gracefully when the
 * platform can't share files.
 */
export async function shareInfographicImage(input: ImageShareInput): Promise<ImageShareResult> {
  const nav = typeof navigator !== "undefined" ? navigator : null;

  // 1) Try to fetch the image and share it as an actual file.
  if (nav && typeof nav.share === "function") {
    try {
      const response = await fetch(input.imageUrl);
      const blob = await response.blob();
      const file = new File([blob], input.fileName, { type: blob.type || "image/webp" });

      const canShareFiles =
        typeof nav.canShare === "function" ? nav.canShare({ files: [file] }) : false;

      if (canShareFiles) {
        // IMPORTANT: when `files` is present, most apps (WhatsApp included)
        // silently ignore the separate `url` field — it's only honored on
        // link-only shares. So the page link has to be folded into `text`
        // itself, or it never travels with the image at all.
        await nav.share({
          files: [file],
          title: input.title,
          text: `${input.title}\n${input.linkUrl}`,
        });
        return "shared-file";
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return "cancelled";
      }
      // Fetch/File/canShare failed for some reason — fall through to link share.
    }

    // 2) File sharing unsupported on this device — share the link instead,
    // still through the native sheet, so it feels the same.
    try {
      await nav.share({ title: input.title, text: input.text, url: input.linkUrl });
      return "shared-link";
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return "cancelled";
      }
    }
  }

  // 3) Desktop / no Web Share API at all — download the picture itself so
  // the person can drag it straight into WhatsApp Web, email, etc.
  if (typeof document !== "undefined") {
    try {
      const response = await fetch(input.imageUrl);
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = input.fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
      return "downloaded";
    } catch {
      // fall through to link copy
    }
  }

  const ok = await copyToClipboard(input.linkUrl);
  return ok ? "copied" : "cancelled";
}
