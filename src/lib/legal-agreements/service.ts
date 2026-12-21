import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { put } from "@vercel/blob";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { sendEmail } from "@/lib/email";
import { SITE_URL } from "@/lib/site-url";
import { getSignedDownloadUrl } from "@/lib/storage";
import {
  generateSigningToken,
  verifySigningToken,
  hashSigningToken,
  defaultExpiryDays,
} from "./tokens";
import { computeContentHash } from "./hash";
import { isOtpProofFresh } from "./guards";
import { buildContractPdf } from "./pdf";
import { getTemplateDef } from "./templates";
import { dubaiDateCompact, formatDubaiAr } from "./dates";
import type {
  AgreementFieldValues,
  AgreementSection,
  AgreementTemplateDef,
} from "./types";
import type {
  LegalAgreementDispatch,
  LegalAgreementSigner,
  Prisma,
} from "@prisma/client";

/**
 * Legal Agreements service — the ONLY place contract state changes.
 *
 * Lifecycle (enforced here, never in routes/UI):
 *   DRAFT ──send──▶ SENT ──first view──▶ VIEWED ──one signs──▶ PARTIALLY_SIGNED
 *     │                 └──────────────▶ SIGNED (both signed → sealed PDF)
 *     └── edit body/fields freely        (frozen at send: contentHash)
 *   Amendments after signing: createAnnex() — a new ANNEX dispatch linked
 *   to the parent. The signed original is NEVER mutated.
 */

export class AgreementError extends Error {
  status: number;
  code: string;
  constructor(code: string, message: string, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export { isMissingTableError } from "./db-errors";

const emailSchema = z.string().trim().email().max(254);

interface ActorCtx {
  actorId: string;
  ip?: string | null;
  userAgent?: string | null;
}

/** Unique suffix for archived objects: a retry or a concurrent writer never overwrites a stored PDF/signature. */
function uniqueSuffix(): string {
  return randomBytes(8).toString("hex");
}

/**
 * Serialises every state change for ONE agreement (send, resend, revoke,
 * sign, decline). A transaction-scoped Postgres advisory lock means the
 * check → archive → commit sequence cannot interleave with another request
 * for the same agreement: a double-click cannot send twice, two signers
 * finishing together cannot each seal a different PDF, and a late signature
 * cannot land after a revocation.
 *
 * Requires a DB pool with at least 2 connections (the lock holds one while
 * the work uses another). Prisma's default pool satisfies this.
 */
async function withDispatchLock<T>(dispatchId: string, work: () => Promise<T>): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"legal-agreement:" + dispatchId}))`;
      return work();
    },
    { timeout: 60_000, maxWait: 15_000 },
  );
}

/* ── Templates ────────────────────────────────────────────────────────────── */

/** Seed template rows from code definitions on first use. Never overwrites
 *  a row the Super Admin has edited in the UI. */
export async function ensureTemplatesSeeded(createdById?: string | null) {
  const { AGREEMENT_TEMPLATES } = await import("./templates");
  for (const def of AGREEMENT_TEMPLATES) {
    await prisma.legalAgreementTemplate.upsert({
      where: { slug: def.slug },
      create: {
        slug: def.slug,
        titleAr: def.titleAr,
        titleEn: def.titleEn,
        categoryAr: def.categoryAr,
        body: def.sections as unknown as Prisma.InputJsonValue,
        version: def.version,
        createdById: createdById ?? null,
      },
      update: {},
    });
  }
}

export async function getTemplateRow(slug: string) {
  await ensureTemplatesSeeded();
  return prisma.legalAgreementTemplate.findUnique({ where: { slug } });
}

export async function listTemplates() {
  await ensureTemplatesSeeded();
  return prisma.legalAgreementTemplate.findMany({
    orderBy: [{ isActive: "desc" }, { titleAr: "asc" }],
  });
}

/**
 * Super-Admin template edit. Optimistic-locked on version so two admins
 * can't silently overwrite each other; bumps version on every save.
 */
export async function updateTemplateBody(
  slug: string,
  input: { titleAr?: string; body: AgreementSection[]; expectedVersion: number },
  actor: ActorCtx,
) {
  const row = await prisma.legalAgreementTemplate.findUnique({ where: { slug } });
  if (!row) throw new AgreementError("not_found", "القالب غير موجود", 404);
  if (row.version !== input.expectedVersion) {
    throw new AgreementError(
      "version_conflict",
      "تم تعديل هذا القالب من جلسة أخرى. أعد تحميل الصفحة قبل الحفظ.",
      409,
    );
  }
  const updated = await prisma.legalAgreementTemplate.update({
    where: { slug },
    data: {
      titleAr: input.titleAr ?? row.titleAr,
      body: input.body as unknown as Prisma.InputJsonValue,
      version: { increment: 1 },
    },
  });
  await audit("agreement_template.updated", "LegalAgreementTemplate", updated.id, {
    actorId: actor.actorId,
    ip: actor.ip ?? undefined,
    userAgent: actor.userAgent ?? undefined,
    ok: true,
    reasonCode: "template_edit",
    metadata: { slug, version: updated.version },
  });
  return updated;
}

/* ── Field / signer derivation ────────────────────────────────────────────── */

function withDefaults(def: AgreementTemplateDef, fields: AgreementFieldValues): AgreementFieldValues {
  const out: AgreementFieldValues = { ...fields };
  for (const f of def.fields) {
    if ((out[f.key] ?? "").trim() === "" && f.defaultValue) out[f.key] = f.defaultValue;
  }
  return out;
}

function validateFields(def: AgreementTemplateDef, fields: AgreementFieldValues) {
  const problems: string[] = [];
  for (const f of def.fields) {
    const v = (fields[f.key] ?? "").trim();
    if (f.required && !v) problems.push(`الحقل «${f.labelAr}» مطلوب`);
    if (v && f.type === "email" && !emailSchema.safeParse(v).success) {
      problems.push(`الحقل «${f.labelAr}» ليس بريداً إلكترونياً صحيحاً`);
    }
  }
  const emails = def.parties
    .map((p) => (fields[p.signerEmailFieldKey] ?? "").trim().toLowerCase())
    .filter(Boolean);
  if (new Set(emails).size !== emails.length) {
    problems.push("لا يجوز أن يكون بريدا الموقّعَين متماثلين");
  }
  if (problems.length > 0) {
    throw new AgreementError("validation_failed", problems.join("؛ "), 422);
  }
}

function signerRows(def: AgreementTemplateDef, fields: AgreementFieldValues) {
  return def.parties.map((p) => ({
    partyKey: `party${p.key}`,
    labelAr: p.labelAr,
    signerName: (fields[p.signerNameFieldKey] ?? "").trim(),
    signerEmail: (fields[p.signerEmailFieldKey] ?? "").trim().toLowerCase(),
  }));
}

async function nextRefNo(): Promise<string> {
  const stamp = dubaiDateCompact(new Date()); // YYYYMMDD (Dubai)
  const todayCount = await prisma.legalAgreementDispatch.count({
    where: { refNo: { startsWith: `WAQ-${stamp}-` } },
  });
  return `WAQ-${stamp}-${String(todayCount + 1).padStart(3, "0")}`;
}

/* ── Events ───────────────────────────────────────────────────────────────── */

type LegalAgreementEventTypeValue = import("@prisma/client").LegalAgreementEventType;

async function addEvent(
  dispatchId: string,
  type: LegalAgreementEventTypeValue,
  ctx: Partial<ActorCtx> & { signerId?: string | null; actorType?: string; metadata?: Record<string, unknown> },
) {
  await prisma.legalAgreementEvent.create({
    data: {
      dispatchId,
      signerId: ctx.signerId ?? null,
      actorId: ctx.actorId ?? null,
      actorType: ctx.actorType ?? "SYSTEM",
      type,
      ipAddress: ctx.ip ?? null,
      userAgent: ctx.userAgent ?? null,
      metadata: (ctx.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
    },
  });
}

/* ── Dispatch CRUD ────────────────────────────────────────────────────────── */

export async function createDispatch(
  input: {
    templateSlug: string;
    fields: AgreementFieldValues;
    kind?: "CONTRACT" | "ANNEX";
    parentId?: string | null;
    expiryDays?: number;
  },
  actor: ActorCtx,
) {
  await ensureTemplatesSeeded(actor.actorId);
  const def = getTemplateDef(input.templateSlug);
  if (!def) throw new AgreementError("not_found", "القالب غير موجود", 404);
  const template = await getTemplateRow(input.templateSlug);
  if (!template || !template.isActive) {
    throw new AgreementError("not_found", "القالب غير موجود أو غير مفعّل", 404);
  }

  const fields = withDefaults(def, input.fields);
  validateFields(def, fields);
  const body = template.body as unknown as AgreementSection[];

  // Annex-specific linkage fields (filled from the parent, never typed).
  let parent: LegalAgreementDispatch | null = null;
  if (input.parentId) {
    parent = await prisma.legalAgreementDispatch.findUnique({ where: { id: input.parentId } });
    if (!parent) throw new AgreementError("not_found", "الاتفاقية الأصلية غير موجودة", 404);
    fields["annex.parentRefNo"] = parent.refNo;
    fields["annex.parentTitle"] = parent.titleAr;
    fields["annex.parentDate"] = parent.completedAt
      ? formatDubaiAr(parent.completedAt)
      : parent.sentAt
        ? formatDubaiAr(parent.sentAt)
        : "";
  }

  const expiresAt = new Date(
    Date.now() + (input.expiryDays ?? defaultExpiryDays()) * 24 * 60 * 60 * 1000,
  );

  let lastError: unknown = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const refNo = await nextRefNo();
      const dispatch = await prisma.legalAgreementDispatch.create({
        data: {
          refNo,
          kind: input.kind ?? "CONTRACT",
          parentId: input.parentId ?? null,
          titleAr: template.titleAr,
          templateSlug: def.slug,
          templateVersion: template.version,
          fields: fields as Prisma.InputJsonValue,
          body: body as unknown as Prisma.InputJsonValue,
          status: "DRAFT",
          expiresAt,
          createdById: actor.actorId,
          signers: { create: signerRows(def, fields) },
        },
        include: { signers: true },
      });
      await addEvent(dispatch.id, "CREATED", { ...actor, actorType: "ADMIN" });
      if (parent) {
        await addEvent(parent.id, "ANNEX_CREATED", {
          ...actor,
          actorType: "ADMIN",
          metadata: { annexRefNo: dispatch.refNo, annexId: dispatch.id },
        });
      }
      await audit("agreement.created", "LegalAgreementDispatch", dispatch.id, {
        actorId: actor.actorId,
        ip: actor.ip ?? undefined,
        userAgent: actor.userAgent ?? undefined,
        ok: true,
        reasonCode: input.parentId ? "annex_created" : "contract_created",
        metadata: { refNo: dispatch.refNo, templateSlug: def.slug },
      });
      return dispatch;
    } catch (e) {
      lastError = e;
      // Unique refNo race → recompute and retry.
      if (!(e instanceof Error && e.message.includes("Unique constraint"))) throw e;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("create_failed");
}

/** Draft-only edit. Throws `locked` once the contract has been sent. */
export async function updateDraft(
  id: string,
  input: { titleAr?: string; fields?: AgreementFieldValues; body?: AgreementSection[] },
  actor: ActorCtx,
) {
  const dispatch = await prisma.legalAgreementDispatch.findUnique({ where: { id } });
  if (!dispatch) throw new AgreementError("not_found", "غير موجود", 404);
  if (dispatch.status !== "DRAFT") {
    throw new AgreementError(
      "locked",
      "هذه الاتفاقية في مرحلة الإرسال/التوقيع ولا يمكن تعديلها. أي تعديل لاحق يتم عبر ملحق تعديلي جديد.",
      409,
    );
  }
  const def = getTemplateDef(dispatch.templateSlug);
  const fields = input.fields && def ? withDefaults(def, input.fields) : undefined;
  if (fields && def) validateFields(def, fields);

  const updated = await prisma.legalAgreementDispatch.update({
    where: { id },
    data: {
      titleAr: input.titleAr ?? dispatch.titleAr,
      ...(fields ? { fields: fields as Prisma.InputJsonValue } : {}),
      ...(input.body ? { body: input.body as unknown as Prisma.InputJsonValue } : {}),
      ...(fields && def
        ? {
            signers: {
              deleteMany: {},
              create: signerRows(def, fields),
            },
          }
        : {}),
    },
    include: { signers: true },
  });
  await addEvent(id, "UPDATED", { ...actor, actorType: "ADMIN" });
  await audit("agreement.draft_updated", "LegalAgreementDispatch", id, {
    actorId: actor.actorId,
    ip: actor.ip ?? undefined,
    userAgent: actor.userAgent ?? undefined,
    ok: true,
    reasonCode: "draft_edit",
  });
  return updated;
}

export async function getDispatch(id: string) {
  const dispatch = await prisma.legalAgreementDispatch.findUnique({
    where: { id },
    include: {
      signers: { orderBy: { createdAt: "asc" } },
      parent: { select: { id: true, refNo: true, titleAr: true, status: true } },
      annexes: { select: { id: true, refNo: true, titleAr: true, status: true } },
    },
  });
  if (!dispatch) return null;
  await expireIfNeeded(dispatch);
  return prisma.legalAgreementDispatch.findUnique({
    where: { id },
    include: {
      signers: { orderBy: { createdAt: "asc" } },
      parent: { select: { id: true, refNo: true, titleAr: true, status: true } },
      annexes: { select: { id: true, refNo: true, titleAr: true, status: true } },
    },
  });
}

/** Lazy expiry: SENT/VIEWED/PARTIALLY_SIGNED past expiresAt → EXPIRED. */
export async function expireIfNeeded(
  dispatch: Pick<LegalAgreementDispatch, "id" | "status" | "expiresAt">,
) {
  if (!["SENT", "VIEWED", "PARTIALLY_SIGNED"].includes(dispatch.status)) return;
  if (!dispatch.expiresAt || dispatch.expiresAt.getTime() > Date.now()) return;
  const res = await prisma.legalAgreementDispatch.updateMany({
    where: { id: dispatch.id, status: { in: ["SENT", "VIEWED", "PARTIALLY_SIGNED"] } },
    data: { status: "EXPIRED" },
  });
  if (res.count > 0) {
    await prisma.legalAgreementSigner.updateMany({
      where: { dispatchId: dispatch.id, tokenHash: { not: null } },
      data: { tokenHash: null },
    });
    await addEvent(dispatch.id, "EXPIRED", { actorType: "SYSTEM" });
  }
}

export async function listDispatches(params: {
  search?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, params.pageSize ?? 20));
  const where: Prisma.LegalAgreementDispatchWhereInput = {};
  if (params.status && params.status !== "ALL") {
    where.status = params.status as LegalAgreementDispatch["status"];
  }
  if (params.search) {
    const q = params.search.trim();
    where.OR = [
      { refNo: { contains: q, mode: "insensitive" } },
      { titleAr: { contains: q, mode: "insensitive" } },
      { signers: { some: { signerEmail: { contains: q, mode: "insensitive" } } } },
      { signers: { some: { signerName: { contains: q, mode: "insensitive" } } } },
    ];
  }
  const [total, rows] = await Promise.all([
    prisma.legalAgreementDispatch.count({ where }),
    prisma.legalAgreementDispatch.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { signers: { select: { id: true, partyKey: true, signerName: true, signerEmail: true, status: true } } },
    }),
  ]);
  for (const row of rows) await expireIfNeeded(row);
  return { total, page, pageSize, rows };
}

export async function listEvents(dispatchId: string) {
  return prisma.legalAgreementEvent.findMany({
    where: { dispatchId },
    orderBy: { createdAt: "asc" },
  });
}

/* ── Blob helpers (private) ───────────────────────────────────────────────── */

function blobConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

/**
 * Archive a PDF or signature image in PRIVATE storage. Fails closed: if the
 * store is unavailable the caller stops BEFORE committing any state, so the
 * platform never records "sent" or "sealed" for a document it did not keep.
 */
async function putPrivatePdf(pathname: string, bytes: Uint8Array): Promise<string> {
  if (!blobConfigured()) {
    throw new AgreementError(
      "archive_unavailable",
      "تخزين المستندات الخاص غير مهيأ على الخادم؛ لم تُنفَّذ العملية.",
      503,
    );
  }
  try {
    const res = await put(pathname, Buffer.from(bytes), {
      access: "private",
      contentType: pathname.endsWith(".png") ? "image/png" : "application/pdf",
      addRandomSuffix: false,
    });
    return res.pathname;
  } catch (e) {
    console.error("[legal-agreements] archive put failed:", e instanceof Error ? e.message : String(e));
    throw new AgreementError(
      "archive_failed",
      "تعذّر حفظ نسخة المستند الموثّقة؛ لم تُنفَّذ العملية.",
      503,
    );
  }
}

async function getPdfBytes(pathname: string | null): Promise<Uint8Array | null> {
  if (!pathname || !blobConfigured()) return null;
  try {
    const url = await getSignedDownloadUrl(pathname);
    if (!url) return null;
    const res = await fetch(url);
    if (!res.ok) return null;
    return new Uint8Array(await res.arrayBuffer());
  } catch {
    return null;
  }
}

export async function resolvePdf(
  dispatchId: string,
  kind: "unsigned" | "signed",
): Promise<{ pathname: string; filename: string } | null> {
  const d = await prisma.legalAgreementDispatch.findUnique({ where: { id: dispatchId } });
  if (!d) return null;
  const pathname = kind === "signed" ? d.signedPdfPath : d.unsignedPdfPath;
  if (!pathname) return null;
  return { pathname, filename: `${d.refNo}-${kind === "signed" ? "signed" : "unsigned"}.pdf` };
}

/* ── Email rendering ──────────────────────────────────────────────────────── */

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function signingEmail(input: {
  titleAr: string;
  refNo: string;
  signerName: string;
  partyLabelAr: string;
  signUrl: string;
  expiresAt: Date;
  isResend: boolean;
}) {
  const subject = `${input.isResend ? "تذكير: " : ""}للتوقيع — ${input.titleAr} (${input.refNo})`;
  const intro = `لديك اتفاقية بانتظار توقيعك عبر منصة WakeelyPro: «${input.titleAr}» بصفتك ${input.partyLabelAr}.`;
  const text = [
    `مرحباً ${input.signerName}،`,
    "",
    intro,
    `رقم المرجع: ${input.refNo}`,
    `رابط التوقيع الآمن (ينتهي في ${formatDubaiAr(input.expiresAt)} بتوقيت دبي):`,
    input.signUrl,
    "",
    "مرفق نسخة PDF من الاتفاقية (غير موقّعة) للاطلاع قبل التوقيع.",
    "إذا لم تتوقع هذا البريد، يمكنك تجاهله — لن يتم أي إجراء دون توقيعك برمز التحقق المرسل إلى بريدك.",
  ].join("\n");
  const html = `<!doctype html><html lang="ar" dir="rtl"><body style="font-family:sans-serif;background:#f8fafc;padding:24px;color:#0f172a;">
    <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;border:1px solid #e2e8f0;">
      <p style="font-size:20px;font-weight:700;margin:0 0 8px;">WakeelyPro — توقيع إلكتروني</p>
      <p style="line-height:1.9;">مرحباً ${escapeHtml(input.signerName)}،</p>
      <p style="line-height:1.9;">${escapeHtml(intro)}</p>
      <p style="line-height:1.9;">رقم المرجع: <b>${escapeHtml(input.refNo)}</b></p>
      <p style="line-height:1.9;">مرفق نسخة PDF (غير موقّعة) للاطلاع قبل التوقيع.</p>
      <p style="text-align:center;margin:28px 0;">
        <a href="${escapeHtml(input.signUrl)}" style="background:#1d4ed8;color:#fff;text-decoration:none;padding:14px 28px;border-radius:10px;font-weight:700;display:inline-block;">مراجعة الاتفاقية والتوقيع</a>
      </p>
      <p style="color:#64748b;font-size:13px;line-height:1.8;">ينتهي هذا الرابط في ${escapeHtml(formatDubaiAr(input.expiresAt))} بتوقيت دبي وهو خاص بك وحدك. عند التوقيع سيُطلب منك رمز تحقق يُرسَل إلى بريدك هذا.</p>
      <p style="color:#94a3b8;font-size:12px;" dir="ltr">${escapeHtml(input.signUrl)}</p>
    </div></body></html>`;
  return { subject, html, text };
}

function completedEmail(input: { titleAr: string; refNo: string }) {
  const subject = `اكتمل التوقيع — ${input.titleAr} (${input.refNo})`;
  const text = [
    `اكتمل توقيع الطرفين على «${input.titleAr}» (رقم المرجع: ${input.refNo}).`,
    "تجدون في المرفق النسخة الموقّعة والمختومة إلكترونياً، وهي النسخة المعتمدة قانوناً.",
    "احتفظوا بهذا البريد والمرفق كسجل رسمي للاتفاقية.",
  ].join("\n");
  const html = `<!doctype html><html lang="ar" dir="rtl"><body style="font-family:sans-serif;background:#f8fafc;padding:24px;color:#0f172a;">
    <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;border:1px solid #e2e8f0;">
      <p style="font-size:20px;font-weight:700;margin:0 0 8px;">اكتمل التوقيع ✓</p>
      <p style="line-height:1.9;">اكتمل توقيع الطرفين على «${escapeHtml(input.titleAr)}» (رقم المرجع: ${escapeHtml(input.refNo)}).</p>
      <p style="line-height:1.9;">تجدون في المرفق النسخة الموقّعة والمختومة إلكترونياً، وهي النسخة المعتمدة. احتفظوا بهذا البريد والمرفق كسجل رسمي.</p>
    </div></body></html>`;
  return { subject, html, text };
}

/* ── Send / resend / revoke ───────────────────────────────────────────────── */

async function pdfSignerBlocks(
  dispatch: LegalAgreementDispatch,
  signers: LegalAgreementSigner[],
  signatureBytesBySignerId: Map<string, Uint8Array>,
): Promise<Parameters<typeof buildContractPdf>[0]["signers"]> {
  const fields = dispatch.fields as unknown as AgreementFieldValues;
  const def = getTemplateDef(dispatch.templateSlug);
  return Promise.all(
    signers.map(async (s) => {
      const party = def?.parties.find((p) => `party${p.key}` === s.partyKey);
      let png: Uint8Array | null = signatureBytesBySignerId.get(s.id) ?? null;
      if (!png && s.signaturePath) {
        png = await getPdfBytes(s.signaturePath);
        if (!png) {
          throw new AgreementError(
            "archive_unavailable",
            "تعذّر استرجاع صورة توقيع أحد الطرفين من التخزين؛ لم تُنفَّذ العملية.",
            503,
          );
        }
      }
      return {
        partyLabelAr: s.labelAr,
        partyName: party ? (fields[party.nameFieldKey] ?? "") : "",
        signerName: s.signerName,
        signerEmail: s.signerEmail,
        signedAt: s.signedAt,
        typedName: s.typedName,
        signaturePng: png,
        signatureHash: s.signatureHash,
        signedIp: s.signedIp,
      };
    }),
  );
}

async function sendSigningEmails(
  dispatch: LegalAgreementDispatch,
  opts: { isResend: boolean; actor?: ActorCtx; unsignedBytes: Uint8Array },
): Promise<{ failures: string[] }> {
  const def = getTemplateDef(dispatch.templateSlug);
  const signers = await prisma.legalAgreementSigner.findMany({
    where: { dispatchId: dispatch.id },
    orderBy: { createdAt: "asc" },
  });
  const unsignedBytes = opts.unsignedBytes;
  const failures: string[] = [];

  for (const signer of signers) {
    if (signer.status !== "PENDING") continue;
    // Rotate token on resend so previously emailed links die.
    let raw = "";
    if (opts.isResend || !signer.tokenHash) {
      const t = generateSigningToken();
      raw = t.raw;
      await prisma.legalAgreementSigner.update({
        where: { id: signer.id },
        data: { tokenHash: t.hash, tokenExpiresAt: dispatch.expiresAt },
      });
    }
    if (!raw) continue; // cannot recover a token we never emailed
    const signUrl = `${SITE_URL}/sign/${raw}`;
    const mail = signingEmail({
      titleAr: dispatch.titleAr,
      refNo: dispatch.refNo,
      signerName: signer.signerName,
      partyLabelAr: signer.labelAr,
      signUrl,
      expiresAt: dispatch.expiresAt ?? new Date(),
      isResend: opts.isResend,
    });
    try {
      await sendEmail({
        to: signer.signerEmail,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        attachments: [
          {
            filename: `${dispatch.refNo}-unsigned.pdf`,
            contentBase64: Buffer.from(unsignedBytes).toString("base64"),
            contentType: "application/pdf",
          },
        ],
      });
    } catch (e) {
      failures.push(signer.signerEmail);
      await addEvent(dispatch.id, "EMAIL_FAILED", {
        signerId: signer.id,
        actorType: "ADMIN",
        actorId: opts.actor?.actorId,
        ip: opts.actor?.ip,
        userAgent: opts.actor?.userAgent,
        metadata: { email: signer.signerEmail, error: e instanceof Error ? e.message.slice(0, 200) : String(e) },
      });
      console.error("[legal-agreements] signing email failed:", e instanceof Error ? e.message : String(e));
    }
    void def;
  }
  return { failures };
}

/**
 * Freeze + send. Only from DRAFT. Under the dispatch lock: re-check DRAFT,
 * compute the content hash, render and ARCHIVE the unsigned PDF (throws if
 * storage is unavailable, so nothing is marked sent), then commit SENT.
 * Tokens and emails are issued only after the commit.
 */
export async function sendDispatch(id: string, actor: ActorCtx) {
  const { dispatch, unsignedBytes } = await withDispatchLock(id, async () => {
    const current = await prisma.legalAgreementDispatch.findUnique({
      where: { id },
      include: { signers: true },
    });
    if (!current) throw new AgreementError("not_found", "غير موجود", 404);
    if (current.status !== "DRAFT") {
      throw new AgreementError("invalid_state", "يمكن الإرسال من حالة المسودة فقط", 409);
    }
    const def = getTemplateDef(current.templateSlug);
    if (!def) throw new AgreementError("not_found", "القالب غير موجود", 404);
    const fields = current.fields as unknown as AgreementFieldValues;
    validateFields(def, fields);
    const body = current.body as unknown as AgreementSection[];

    const contentHash = computeContentHash({
      templateSlug: current.templateSlug,
      templateVersion: current.templateVersion,
      fields,
      body,
    });
    const now = new Date();
    const expiresAt = current.expiresAt && current.expiresAt > now
      ? current.expiresAt
      : new Date(now.getTime() + defaultExpiryDays() * 24 * 60 * 60 * 1000);

    const signerBlocks = await pdfSignerBlocks(current, current.signers, new Map());
    const unsignedPdf = await buildContractPdf({
      titleAr: current.titleAr,
      refNo: current.refNo,
      kindLabelAr: current.kind === "ANNEX" ? "ملحق تعديلي" : undefined,
      fields,
      sections: body,
      signers: signerBlocks,
      contentHash,
      sentAt: now,
      signed: false,
      watermarkAwaitingSignature: true,
    });
    const unsignedPdfHash = createHash("sha256").update(unsignedPdf).digest("hex");
    // Archive BEFORE the commit: a storage failure throws here and nothing is marked sent.
    const pathname = await putPrivatePdf(
      `legal-agreements/${current.id}/unsigned-${uniqueSuffix()}.pdf`,
      unsignedPdf,
    );

    const updated = await prisma.legalAgreementDispatch.update({
      where: { id },
      data: {
        status: "SENT",
        contentHash,
        sentAt: now,
        expiresAt,
        unsignedPdfPath: pathname,
        unsignedPdfHash,
      },
    });
    await addEvent(id, "SENT", { ...actor, actorType: "ADMIN", metadata: { contentHash } });
    await audit("agreement.sent", "LegalAgreementDispatch", id, {
      actorId: actor.actorId,
      ip: actor.ip ?? undefined,
      userAgent: actor.userAgent ?? undefined,
      ok: true,
      reasonCode: "contract_sent",
      metadata: { refNo: current.refNo, contentHash },
    });
    return { dispatch: updated, unsignedBytes: unsignedPdf };
  });

  const { failures } = await sendSigningEmails(dispatch, { isResend: false, actor, unsignedBytes });
  return { dispatch, emailFailures: failures };
}

export async function resendDispatch(id: string, actor: ActorCtx) {
  const { dispatch, unsignedBytes } = await withDispatchLock(id, async () => {
    const first = await prisma.legalAgreementDispatch.findUnique({ where: { id } });
    if (!first) throw new AgreementError("not_found", "غير موجود", 404);
    await expireIfNeeded(first);
    const fresh = await prisma.legalAgreementDispatch.findUnique({ where: { id } });
    if (!fresh || !["SENT", "VIEWED", "PARTIALLY_SIGNED", "EXPIRED"].includes(fresh.status)) {
      throw new AgreementError("invalid_state", "لا يمكن إعادة الإرسال في الحالة الحالية", 409);
    }
    // Load the archived PDF BEFORE changing anything: no archive, no resend.
    const bytes = await getPdfBytes(fresh.unsignedPdfPath);
    if (!bytes) {
      throw new AgreementError(
        "archive_unavailable",
        "نسخة PDF الموثّقة غير متاحة من التخزين؛ لم تُعَد الإرسال.",
        503,
      );
    }
    const now = new Date();
    const expiresAt = new Date(now.getTime() + defaultExpiryDays() * 24 * 60 * 60 * 1000);
    const statusTo = fresh.status === "EXPIRED" ? "SENT" : fresh.status;
    const updated = await prisma.legalAgreementDispatch.update({
      where: { id },
      data: { expiresAt, status: statusTo },
    });
    await addEvent(id, "RESENT", { ...actor, actorType: "ADMIN" });
    await audit("agreement.resent", "LegalAgreementDispatch", id, {
      actorId: actor.actorId,
      ip: actor.ip ?? undefined,
      userAgent: actor.userAgent ?? undefined,
      ok: true,
      reasonCode: "contract_resent",
      metadata: { refNo: fresh.refNo },
    });
    return { dispatch: updated, unsignedBytes: bytes };
  });
  const { failures } = await sendSigningEmails(dispatch, { isResend: true, actor, unsignedBytes });
  return { dispatch, emailFailures: failures };
}

export async function revokeDispatch(id: string, actor: ActorCtx) {
  return withDispatchLock(id, async () => {
    const dispatch = await prisma.legalAgreementDispatch.findUnique({ where: { id } });
    if (!dispatch) throw new AgreementError("not_found", "غير موجود", 404);
    if (dispatch.status === "SIGNED") {
      throw new AgreementError(
        "invalid_state",
        "الاتفاقية موقّعة ومختومة ولا يمكن إلغاؤها. استخدم ملحقاً تعديلياً أو إنهاءً تعاقدياً بموجب أحكامها.",
        409,
      );
    }
    if (dispatch.status === "REVOKED") return dispatch;
    await prisma.$transaction([
      prisma.legalAgreementDispatch.update({ where: { id }, data: { status: "REVOKED" } }),
      prisma.legalAgreementSigner.updateMany({
        where: { dispatchId: id },
        data: { tokenHash: null },
      }),
    ]);
    await addEvent(id, "REVOKED", { ...actor, actorType: "ADMIN" });
    await audit("agreement.revoked", "LegalAgreementDispatch", id, {
      actorId: actor.actorId,
      ip: actor.ip ?? undefined,
      userAgent: actor.userAgent ?? undefined,
      ok: true,
      reasonCode: "contract_revoked",
      metadata: { refNo: dispatch.refNo },
    });
    return prisma.legalAgreementDispatch.findUnique({ where: { id } });
  });
}

/* ── Annex ────────────────────────────────────────────────────────────────── */

export async function createAnnex(
  parentId: string,
  input: { fields?: AgreementFieldValues; expiryDays?: number },
  actor: ActorCtx,
) {
  const parent = await prisma.legalAgreementDispatch.findUnique({ where: { id: parentId } });
  if (!parent) throw new AgreementError("not_found", "الاتفاقية الأصلية غير موجودة", 404);
  await expireIfNeeded(parent);
  const freshParent = await prisma.legalAgreementDispatch.findUnique({ where: { id: parentId } });
  if (!freshParent || ["DRAFT", "REVOKED", "DECLINED"].includes(freshParent.status)) {
    throw new AgreementError(
      "invalid_state",
      "لا يمكن إنشاء ملحق إلا على اتفاقية مُرسَلة أو موقّعة.",
      409,
    );
  }
  const parentFields = freshParent.fields as unknown as AgreementFieldValues;
  const merged: AgreementFieldValues = { ...parentFields, ...(input.fields ?? {}) };
  return createDispatch(
    {
      templateSlug: "agreement-annex",
      fields: merged,
      kind: "ANNEX",
      parentId: freshParent.id,
      expiryDays: input.expiryDays,
    },
    actor,
  );
}

/* ── Public signing (token-gated) ─────────────────────────────────────────── */

export async function getByToken(rawToken: string) {
  if (!rawToken || rawToken.length < 32 || rawToken.length > 128) return null;
  const hash = hashSigningToken(rawToken);
  const signer = await prisma.legalAgreementSigner.findFirst({
    where: { tokenHash: hash },
    include: { dispatch: true },
  });
  if (!signer) return null;
  if (!verifySigningToken(rawToken, signer.tokenHash)) return null;
  await expireIfNeeded(signer.dispatch);
  const dispatch = await prisma.legalAgreementDispatch.findUnique({ where: { id: signer.dispatchId } });
  if (!dispatch) return null;
  return { signer, dispatch };
}

export async function markViewed(signerId: string, ctx: { ip?: string | null; userAgent?: string | null }) {
  const signer = await prisma.legalAgreementSigner.findUnique({ where: { id: signerId } });
  if (!signer || signer.viewedAt) return;
  const now = new Date();
  await prisma.legalAgreementSigner.update({ where: { id: signerId }, data: { viewedAt: now } });
  const dispatch = await prisma.legalAgreementDispatch.findUnique({ where: { id: signer.dispatchId } });
  if (dispatch && dispatch.status === "SENT") {
    await prisma.legalAgreementDispatch.update({
      where: { id: dispatch.id },
      data: { status: "VIEWED", viewedAt: dispatch.viewedAt ?? now },
    });
  }
  await addEvent(signer.dispatchId, "VIEWED", {
    signerId,
    actorType: "SIGNER",
    ip: ctx.ip,
    userAgent: ctx.userAgent,
  });
}

export function assertSignable(signer: LegalAgreementSigner, dispatch: LegalAgreementDispatch) {
  if (signer.status === "SIGNED") throw new AgreementError("already_signed", "تم التوقيع مسبقاً", 409);
  if (signer.status === "DECLINED") throw new AgreementError("declined", "تم رفض التوقيع", 409);
  if (["SIGNED", "REVOKED", "DECLINED", "EXPIRED", "DRAFT"].includes(dispatch.status)) {
    throw new AgreementError("invalid_state", "رابط التوقيع لم يعد صالحاً لهذه الاتفاقية", 409);
  }
  const exp = signer.tokenExpiresAt ?? dispatch.expiresAt;
  if (exp && exp.getTime() < Date.now()) {
    throw new AgreementError("expired", "انتهت صلاحية رابط التوقيع. تواصل مع إدارة المنصة لإعادة الإرسال.", 410);
  }
}

export async function recordOtpRequested(signerId: string, ip: string | null) {
  const signer = await prisma.legalAgreementSigner.findUnique({ where: { id: signerId } });
  if (signer) {
    await addEvent(signer.dispatchId, "OTP_REQUESTED", {
      signerId,
      actorType: "SIGNER",
      ip,
    });
  }
}

export async function recordOtpVerified(signerId: string, ip: string | null) {
  await prisma.legalAgreementSigner.update({
    where: { id: signerId },
    data: { otpVerifiedAt: new Date(), otpVerifiedIp: ip },
  });
  const signer = await prisma.legalAgreementSigner.findUnique({ where: { id: signerId } });
  if (signer) {
    await addEvent(signer.dispatchId, "OTP_VERIFIED", {
      signerId,
      actorType: "SIGNER",
      ip,
    });
  }
}

/** Sends the sealed copy to both parties and the platform owner (after commit). */
async function sendCompletionEmails(
  dispatch: LegalAgreementDispatch,
  recipients: LegalAgreementSigner[],
  sealedPdf: Uint8Array,
) {
  const mail = completedEmail({ titleAr: dispatch.titleAr, refNo: dispatch.refNo });
  const attachments = [
    {
      filename: `${dispatch.refNo}-signed.pdf`,
      contentBase64: Buffer.from(sealedPdf).toString("base64"),
      contentType: "application/pdf",
    },
  ];
  for (const s of recipients) {
    try {
      await sendEmail({ to: s.signerEmail, subject: mail.subject, html: mail.html, text: mail.text, attachments });
    } catch (e) {
      console.error("[legal-agreements] completion email failed:", e instanceof Error ? e.message : String(e));
      await addEvent(dispatch.id, "EMAIL_FAILED", {
        signerId: s.id,
        actorType: "SYSTEM",
        metadata: { email: s.signerEmail, stage: "completed" },
      });
    }
  }
  const ownerEmail = process.env.PLATFORM_OWNER_EMAIL;
  if (ownerEmail) {
    try {
      await sendEmail({ to: ownerEmail, subject: mail.subject, html: mail.html, text: mail.text, attachments });
    } catch {
      // best-effort owner copy
    }
  }
}

/**
 * Complete a signature. Runs under the dispatch lock, so the state check, the
 * archive writes and the commit cannot interleave with another signer or a
 * double submission. Requires a valid token and a fresh OTP proof for this
 * signer (guards.ts). On the final signature the sealed PDF is archived
 * BEFORE anything is committed, then both parties are emailed.
 */
export async function signByToken(
  rawToken: string,
  input: { typedName: string; signaturePng: Uint8Array },
  ctx: { ip: string | null; userAgent: string | null },
) {
  const pre = await getByToken(rawToken);
  if (!pre) throw new AgreementError("not_found", "الرابط غير صالح", 404);

  const outcome = await withDispatchLock(pre.dispatch.id, async () => {
    // Re-read inside the lock: the state may have changed since the pre-check.
    const found = await getByToken(rawToken);
    if (!found) throw new AgreementError("not_found", "الرابط غير صالح", 404);
    const { signer, dispatch } = found;
    assertSignable(signer, dispatch);

    if (!isOtpProofFresh(signer)) {
      throw new AgreementError(
        "otp_required",
        "يلزم التحقق من بريدك الإلكتروني برمز OTP قبل التوقيع.",
        403,
      );
    }

    const signatureHash = createHash("sha256").update(input.signaturePng).digest("hex");
    const sigPath = await putPrivatePdf(
      `legal-agreements/${dispatch.id}/signatures/${signer.id}-${uniqueSuffix()}.png`,
      input.signaturePng,
    );
    const signedAt = new Date();

    const current = await prisma.legalAgreementSigner.findMany({
      where: { dispatchId: dispatch.id },
      orderBy: { createdAt: "asc" },
    });
    const projected = current.map((s) =>
      s.id === signer.id
        ? {
            ...s,
            status: "SIGNED" as const,
            signedAt,
            typedName: input.typedName,
            signaturePath: sigPath,
            signatureHash,
            signedIp: ctx.ip,
            signedUserAgent: ctx.userAgent,
            tokenHash: null,
          }
        : s,
    );
    const allSigned = projected.every((s) => s.status === "SIGNED");
    const anyDeclined = projected.some((s) => s.status === "DECLINED");
    const sealing = allSigned && !anyDeclined;

    let sealedPdf: Uint8Array | null = null;
    let signedPath: string | null = null;
    let signedPdfHash: string | null = null;
    if (sealing) {
      const fields = dispatch.fields as unknown as AgreementFieldValues;
      const body = dispatch.body as unknown as AgreementSection[];
      const signerBlocks = await pdfSignerBlocks(
        dispatch,
        projected,
        new Map([[signer.id, input.signaturePng]]),
      );
      sealedPdf = await buildContractPdf({
        titleAr: dispatch.titleAr,
        refNo: dispatch.refNo,
        kindLabelAr: dispatch.kind === "ANNEX" ? "ملحق تعديلي — نسخة موقّعة ومختومة" : "اتفاقية موقّعة ومختومة إلكترونياً",
        fields,
        sections: body,
        signers: signerBlocks,
        contentHash: dispatch.contentHash ?? "",
        sentAt: dispatch.sentAt,
        signed: true,
      });
      signedPdfHash = createHash("sha256").update(sealedPdf).digest("hex");
      // Archive BEFORE the commit: a storage failure throws and the signature is not recorded.
      signedPath = await putPrivatePdf(
        `legal-agreements/${dispatch.id}/signed-${uniqueSuffix()}.pdf`,
        sealedPdf,
      );
    }

    await prisma.legalAgreementSigner.update({
      where: { id: signer.id },
      data: {
        status: "SIGNED",
        signedAt,
        typedName: input.typedName,
        signaturePath: sigPath,
        signatureHash,
        signedIp: ctx.ip,
        signedUserAgent: ctx.userAgent,
        tokenHash: null, // single-use
      },
    });
    if (sealing) {
      await prisma.legalAgreementDispatch.update({
        where: { id: dispatch.id },
        data: { status: "SIGNED", completedAt: signedAt, signedPdfPath: signedPath, signedPdfHash },
      });
    } else {
      await prisma.legalAgreementDispatch.update({
        where: { id: dispatch.id },
        data: { status: "PARTIALLY_SIGNED" },
      });
    }

    await addEvent(dispatch.id, "SIGNED", {
      signerId: signer.id,
      actorType: "SIGNER",
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { typedName: input.typedName, signatureHash },
    });
    if (sealing && signedPdfHash) {
      await addEvent(dispatch.id, "SIGNED_PDF_GENERATED", {
        actorType: "SYSTEM",
        metadata: { signedPdfHash },
      });
      await audit("agreement.completed", "LegalAgreementDispatch", dispatch.id, {
        ok: true,
        reasonCode: "contract_signed",
        metadata: { refNo: dispatch.refNo, signedPdfHash },
      });
    }

    return {
      complete: sealing,
      sealedPdf,
      dispatch,
      recipients: projected as LegalAgreementSigner[],
    };
  });

  if (outcome.complete && outcome.sealedPdf) {
    await sendCompletionEmails(outcome.dispatch, outcome.recipients, outcome.sealedPdf);
  }
  return { complete: outcome.complete };
}

export async function declineByToken(
  rawToken: string,
  input: { reason?: string },
  ctx: { ip: string | null; userAgent: string | null },
) {
  const pre = await getByToken(rawToken);
  if (!pre) throw new AgreementError("not_found", "الرابط غير صالح", 404);

  await withDispatchLock(pre.dispatch.id, async () => {
    const found = await getByToken(rawToken);
    if (!found) throw new AgreementError("not_found", "الرابط غير صالح", 404);
    const { signer, dispatch } = found;
    assertSignable(signer, dispatch);
    const now = new Date();
    await prisma.$transaction([
      prisma.legalAgreementSigner.update({
        where: { id: signer.id },
        data: { status: "DECLINED", declinedAt: now, declineReason: input.reason ?? null, tokenHash: null },
      }),
      prisma.legalAgreementDispatch.update({ where: { id: dispatch.id }, data: { status: "DECLINED" } }),
      prisma.legalAgreementSigner.updateMany({
        where: { dispatchId: dispatch.id, id: { not: signer.id } },
        data: { tokenHash: null },
      }),
    ]);
    await addEvent(dispatch.id, "DECLINED", {
      signerId: signer.id,
      actorType: "SIGNER",
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { reason: input.reason ?? null },
    });
    await audit("agreement.declined", "LegalAgreementDispatch", dispatch.id, {
      ok: true,
      reasonCode: "contract_declined",
      metadata: { refNo: dispatch.refNo, signerId: signer.id },
    });
  });
  return { ok: true as const };
}
