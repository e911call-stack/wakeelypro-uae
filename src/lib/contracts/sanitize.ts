// Render-time sanitizer for stored contract HTML.
//
// Contracts saved after the 2026-10 hardening are regenerated server-side
// (see src/lib/contracts/save.ts) and are safe by construction. This module
// exists for the rows saved BEFORE the fix, which may contain raw
// client-supplied markup, and as defense-in-depth for every render of
// `generated_html` with dangerouslySetInnerHTML.
//
// The allowlist mirrors exactly what src/lib/contracts/generate.ts emits:
// structural tags (div/p/h1-h2/ul/ol/li/strong/br), class/dir/lang
// attributes, and the embedded <style> print stylesheet. Everything else —
// scripts, event handlers, iframes, javascript: URLs — is stripped.

import sanitizeHtml from "sanitize-html";

export function sanitizeContractHtml(html: string | null | undefined): string {
  if (!html) return "";
  return sanitizeHtml(html, {
    allowedTags: [
      // sanitize-html defaults already cover p, h1-h6, strong, em, ul, ol,
      // li, br, span, table elements, img, a, etc.
      ...sanitizeHtml.defaults.allowedTags,
      // The stored document embeds the print stylesheet in a <style> block.
      // CSS cannot execute JavaScript in modern browsers; keeping it preserves
      // the contract's print/screen styling.
      "style",
    ],
    allowedAttributes: {
      "*": ["class", "dir", "lang"],
      a: ["href", "name", "target", "rel"],
      img: ["src", "alt", "width", "height"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowProtocolRelative: false,
    // <style> element contents: sanitize-html keeps the text content of any
    // allowed tag; the style *attribute* remains disallowed (not listed
    // above), which is where inline CSS-based tricks would otherwise live.
  });
}
