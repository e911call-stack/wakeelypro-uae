// DEPRECATED — do not run this script.
//
// This used to center-crop 4:5 and landscape infographics into hard 9:16
// crops so every card/modal could use aspect-[9/16] + object-cover. In
// practice that cut real content off the edges of several infographics
// (headings, first letters, side panels) — see the "-9x16" files it
// produced in public/infographics for the damaged results.
//
// The fix (2026-08) was the opposite approach: keep each infographic at
// its native resolution and render it with `object-contain` inside a
// unified aspect-[9/16] frame (letterboxed, not cropped) in
// InfographicCard and the Easy Law viewer modal. See src/lib/infographics.ts
// (image paths were reverted to the un-cropped originals) and
// src/components/infographic-card.tsx / src/components/infographic-explorer.tsx.
//
// The "-9x16" files are left in public/infographics for now (harmless,
// just unused) rather than deleted, in case any external link still
// references them directly.

console.log(
  "This script is deprecated and does nothing. See the comment at the top of this file.",
);
