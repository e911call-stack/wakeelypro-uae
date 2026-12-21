import { z } from "zod";

/**
 * Valet module input validation (Zod).
 *
 * The valet routes previously spread raw request bodies directly into Prisma
 * `create()` / `update()` calls (`data: body`). That is a mass-assignment
 * hole: a crafted request could set columns the UI never sends (id,
 * createdAt, updatedAt, workspaceId counters, etc.). These schemas whitelist
 * EXACTLY the fields the ValetCase UI manages — anything else is rejected.
 *
 * Note: `workspaceId` is NEVER accepted from the client — routes always use
 * the authenticated workspace from `requireValetAccess()`.
 */

const nullableString = (max: number) => z.string().max(max).nullable().optional();

const dateString = z
  .string()
  .datetime({ offset: true })
  .or(z.string().regex(/^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:?\d{2})?)?$/, "invalid_date"))
  .nullable()
  .optional();

export const valetPartySchema = z.object({
  name: z.string().min(1).max(200),
  role: z.string().min(1).max(100),
  type: z.string().max(100).optional().nullable(),
  idNumber: z.string().max(100).optional().nullable(),
  contact: z.string().max(200).optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
});

/**
 * Fields shared by create + update. `id`, `createdAt`, `updatedAt` and
 * `workspaceId` are deliberately absent — they are system-managed.
 */
const caseFields = {
  internalNumber: z.string().min(1).max(100),
  courtCaseNumber: nullableString(100),
  caseType: z.string().max(100).optional(),
  courtName: nullableString(200),
  courtLevel: nullableString(100),
  emirate: nullableString(100),
  judgeName: nullableString(200),
  clientName: z.string().min(1).max(200),
  clientRole: nullableString(200),
  clientIdNumber: nullableString(100),
  clientContact: nullableString(200),
  opponents: nullableString(2000),
  responsibleLawyer: nullableString(200),
  poaNumber: nullableString(100),
  poaDate: dateString,
  subject: nullableString(4000),
  claimAmount: z.number().min(0).max(1e12).nullable().optional(),
  claimCurrency: z.string().max(10).optional(),
  nextHearingDate: dateString,
  legalDeadline: dateString,
  status: z.string().max(100).optional(),
  riskLevel: z.string().max(100).optional(),
  notes: nullableString(20000),
  tags: nullableString(1000),
};

export const valetCaseCreateSchema = z.object({
  ...caseFields,
  parties: z.array(valetPartySchema).max(30).optional(),
});

/** Update: everything optional (partial), no required fields. */
export const valetCaseUpdateSchema = z
  .object({
    internalNumber: z.string().min(1).max(100).optional(),
    courtCaseNumber: nullableString(100),
    caseType: z.string().max(100).optional(),
    courtName: nullableString(200),
    courtLevel: nullableString(100),
    emirate: nullableString(100),
    judgeName: nullableString(200),
    clientName: z.string().min(1).max(200).optional(),
    clientRole: nullableString(200),
    clientIdNumber: nullableString(100),
    clientContact: nullableString(200),
    opponents: nullableString(2000),
    responsibleLawyer: nullableString(200),
    poaNumber: nullableString(100),
    poaDate: dateString,
    subject: nullableString(4000),
    claimAmount: z.number().min(0).max(1e12).nullable().optional(),
    claimCurrency: z.string().max(10).optional(),
    nextHearingDate: dateString,
    legalDeadline: dateString,
    status: z.string().max(100).optional(),
    riskLevel: z.string().max(100).optional(),
    notes: nullableString(20000),
    tags: nullableString(1000),
  })
  .strict();

export type ValetCaseCreateInput = z.infer<typeof valetCaseCreateSchema>;
export type ValetCaseUpdateInput = z.infer<typeof valetCaseUpdateSchema>;

/** Convert "" or ISO strings the UI sends into Date objects for Prisma. */
export function toDateOrNull(v: string | null | undefined): Date | null {
  if (v === null || v === undefined) return null;
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}
