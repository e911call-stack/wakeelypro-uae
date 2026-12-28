import { z } from "zod";

/**
 * Zod schemas for Legal Agreements (admin create/edit/send + public sign).
 * Pure + client-safe — safe to import from forms and route handlers.
 */

export const sectionsSchema = z
  .array(
    z.object({
      headingAr: z.string().max(300),
      paragraphsAr: z.array(z.string().min(1).max(5000)).min(1).max(60),
    }),
  )
  .min(1)
  .max(80);

export const fieldsSchema = z.record(z.string(), z.string().max(600));

export const createDispatchSchema = z.object({
  templateSlug: z.string().min(1).max(120),
  fields: fieldsSchema,
  expiryDays: z.number().int().min(1).max(90).optional(),
});

export const updateDraftSchema = z.object({
  titleAr: z.string().min(1).max(300).optional(),
  fields: fieldsSchema.optional(),
  body: sectionsSchema.optional(),
});

export const templateUpdateSchema = z.object({
  titleAr: z.string().min(1).max(300).optional(),
  body: sectionsSchema,
  /** Optimistic lock: the version the editor loaded. Mismatch → 409. */
  expectedVersion: z.number().int().min(1),
});

export const otpActionSchema = z.object({
  action: z.enum(["request", "verify"]),
  code: z
    .string()
    .regex(/^\d{6}$/)
    .optional(),
});

export const signSchema = z.object({
  typedName: z.string().trim().min(2).max(120),
  /** Canvas signature PNG data URL (validated byte-wise server-side too). */
  signatureDataUrl: z
    .string()
    .startsWith("data:image/png;base64,")
    .max(900_000),
  consent: z.literal(true),
});

export const declineSchema = z.object({
  reason: z.string().trim().max(1000).optional(),
});

export const listContractsQuerySchema = z.object({
  search: z.string().max(200).optional(),
  status: z.enum([
    "ALL", "DRAFT", "SENT", "VIEWED", "PARTIALLY_SIGNED",
    "SIGNED", "EXPIRED", "REVOKED", "DECLINED",
  ]).optional(),
  page: z.coerce.number().int().min(1).max(10000).optional(),
});
