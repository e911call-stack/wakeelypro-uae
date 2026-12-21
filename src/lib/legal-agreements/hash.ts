import "server-only";
import { createHash } from "node:crypto";
import type { AgreementFieldValues, AgreementSection } from "./types";

/**
 * Frozen-snapshot integrity hash (server-only — uses node:crypto).
 *
 * SHA-256 over the canonical {templateSlug, templateVersion, fields, body}
 * computed at send time and printed in the PDF evidence block. Any later
 * tampering with the stored fields/body changes the hash and is detectable.
 * Kept apart from render.ts so client components can import the pure
 * text helpers without pulling node:crypto into the browser bundle.
 */

function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalStringify).join(",")}]`;
  const keys = Object.keys(value as Record<string, unknown>).sort();
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${canonicalStringify((value as Record<string, unknown>)[k])}`)
    .join(",")}}`;
}

export interface ContentHashInput {
  templateSlug: string;
  templateVersion: number;
  fields: AgreementFieldValues;
  body: AgreementSection[];
}

export function computeContentHash(input: ContentHashInput): string {
  return createHash("sha256").update(canonicalStringify(input), "utf-8").digest("hex");
}

export function shortHash(hash: string): string {
  return `${hash.slice(0, 16)}…${hash.slice(-8)}`;
}
