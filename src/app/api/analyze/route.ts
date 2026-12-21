import { NextResponse } from "next/server";
import { generateAnalysis, isGeminiConfigured } from "@/lib/ai-gemini";
import { updateAnalysisWithUser } from "@/lib/analyze-save";
import { uploadDocument } from "@/lib/storage";
import { enforceRateLimit } from "@/lib/rate-limit";
import { isFeatureEnabled } from "@/lib/admin/settings";
import { verifySessionStrict } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { audit } from "@/lib/audit";
import { AI_CONSENT_VERSION, AI_CONSENT_PROVIDER } from "@/lib/ai-consent";
import { consumeAnalysisEntitlement } from "@/lib/plans";
import { z } from "zod";
import type { DocumentType } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const RequestSchema = z.object({
  id: z.string(),
  docType: z.enum(["rental", "employment", "traffic", "consumer", "general"]),
  // Audit fix (§5.4): cap the title — it is persisted and fed to the Gemini
  // prompt; an unbounded client string was the only uncapped field here.
  title: z.string().max(300).nullish(),
  plan: z.string().nullish(),
  // Cap text content at 200k chars (~50k tokens). Anything larger is almost
  // certainly abuse (or a wrong file parsed as text) — reject early with 413
  // instead of paying Gemini for a request that will fail anyway.
  content: z.string().max(200_000).nullish(),
});

const ALLOWED_MIME = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/heic",
]);
// Vercel Hobby plan caps serverless request bodies at 4.5 MB.
const MAX_FILE_SIZE = 4 * 1024 * 1024; // 4 MB

/**
 * Magic-byte (file-signature) validation. The previous implementation trusted
 * the client-supplied `File.type`, which an attacker can spoof to upload
 * polyglot files (PDF/HTML, PDF/ZIP) or renamed executables. Now we read the
 * first 12 bytes and compare against known signatures.
 */
function detectMime(bytes: Uint8Array): string | null {
  if (bytes.length < 4) return null;
  // PDF: %PDF-1.x
  if (
    bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46
  ) return "application/pdf";
  // JPEG: FF D8 FF
  if (
    bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  ) return "image/jpeg";
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) return "image/png";
  // HEIC/HEIF: "ftyp" at offset 4 — major brand "heic", "heix", "mif1", etc.
  if (bytes.length >= 12 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (["heic", "heix", "hevc", "mif1", "hevm"].includes(brand)) return "image/heic";
  }
  return null;
}

async function validateFileSignature(f: File): Promise<string | null> {
  const buf = await f.slice(0, 12).arrayBuffer();
  return detectMime(new Uint8Array(buf));
}

export async function POST(req: Request) {
  try {
    // ---- Authentication: userId comes from the session, NOT the request body ----
    const session = await verifySessionStrict();
    if (!session) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    const userId = session.id;

    // Feature flags — admin can disable AI analysis or document uploads.
    // This endpoint covers both actions (upload + analyze), so either flag
    // being off blocks it.
    if (!(await isFeatureEnabled("ai_analysis")) || !(await isFeatureEnabled("document_analysis"))) {
      return NextResponse.json(
        { error: "feature_disabled", feature: "ai_analysis" },
        { status: 503 },
      );
    }

    // Reject oversized uploads BEFORE parsing formData (Vercel Hobby body limit is 4.5MB).
    const contentLength = parseInt(req.headers.get("content-length") ?? "0", 10);
    if (contentLength > MAX_FILE_SIZE + 4096) {
      return NextResponse.json(
        { error: "file_too_large", maxBytes: MAX_FILE_SIZE, gotBytes: contentLength },
        { status: 413 },
      );
    }

    // F7: analysis triggers a paid Gemini call. Enforced via the async
    // limiter (Upstash-backed in production) — per-user 10/min, 60/hour.
    const denied = await enforceRateLimit(req, {
      bucket: "analyze",
      identity: userId,
      perMinute: 10,
      perHour: 60,
    });
    if (denied) return denied;

    const contentType = req.headers.get("content-type") ?? "";

    // Two modes: JSON (text-only) or multipart/form-data (with file upload)
    let body: z.infer<typeof RequestSchema>;
    let file: File | null = null;
    // Explicit consent to third-party AI processing (required; logged below).
    let aiConsent = false;
    if (contentType.startsWith("multipart/form-data")) {
      let form: FormData;
      try {
        form = await req.formData();
      } catch (e: unknown) {
        const message = e instanceof Error ? e.message : String(e);
        return NextResponse.json(
          { error: "body_parse_failed", hint: "File may be too large for the server (max 4 MB on Hobby plan).", reason: message },
          { status: 413 },
        );
      }
      const parsed = RequestSchema.safeParse({
        id: form.get("id"),
        docType: form.get("docType"),
        title: form.get("title"),
        plan: form.get("plan"),
        content: form.get("content"),
      });
      if (!parsed.success) {
        return NextResponse.json({ error: "invalid_request", details: parsed.error.flatten() }, { status: 400 });
      }
      body = parsed.data;
      aiConsent = form.get("aiConsent") === "true";
      const f = form.get("file");
      if (f instanceof File) {
        // Verify the actual file signature (magic bytes), not the client-supplied MIME type.
        const detectedMime = await validateFileSignature(f);
        if (!detectedMime || !ALLOWED_MIME.has(detectedMime)) {
          return NextResponse.json({ error: "unsupported_file_type", got: detectedMime ?? "unknown" }, { status: 400 });
        }
        if (f.size > MAX_FILE_SIZE) {
          return NextResponse.json({ error: "file_too_large", maxBytes: MAX_FILE_SIZE, gotBytes: f.size }, { status: 413 });
        }
        // Force the MIME type to the magic-byte-derived value so downstream code
        // (Vercel Blob upload, OCR routing) uses the verified type, not the client's claim.
        Object.defineProperty(f, "type", { value: detectedMime, configurable: true });
        file = f;
      }
    } else {
      const json = await req.json();
      const parsed = RequestSchema.safeParse(json);
      if (!parsed.success) {
        return NextResponse.json({ error: "invalid_request", details: parsed.error.flatten() }, { status: 400 });
      }
      body = parsed.data;
      aiConsent = (json as { aiConsent?: unknown })?.aiConsent === true;
    }

    // Consent gate: the document is processed by a third-party AI provider, so
    // we refuse to proceed without the user's explicit, logged consent.
    if (!aiConsent) {
      return NextResponse.json({ error: "consent_required", consentVersion: AI_CONSENT_VERSION }, { status: 400 });
    }

    const { id, docType, title, content } = body;
    await audit("document.ai_consent", "Document", id, {
      actorId: userId,
      ok: true,
      reasonCode: "explicit_ai_processing_consent",
      consentVersion: AI_CONSENT_VERSION,
      provider: AI_CONSENT_PROVIDER,
      consentedAt: new Date().toISOString(),
      hasFile: file !== null,
    });

    // ── Plan-limit enforcement (atomic, closes TOCTOU race — audit C5) ──
    // SECURITY FIX (audit C5): the previous code called the non-atomic
    // getUserAnalyzeEntitlement(userId) and then inserted the analysis row
    // in a SEPARATE step (saveAnalysisWithUser). Two concurrent requests
    // from a free-tier user (limit = 3/month) could both observe used=2,
    // both proceed to insert, exceeding the limit indefinitely. Each insert
    // also triggers a paid Gemini call, so the attacker drained the Gemini
    // budget at the same time.
    //
    // Now: consumeAnalysisEntitlement() performs the count + insert in a
    // single SERIALIZABLE transaction. If the limit is exceeded, no row is
    // created and Gemini is never called. The PENDING row created here is
    // updated with the real analysis content later (updateAnalysisWithUser).
    // A failed Gemini call still counts against the quota — this is the
    // conservative trade-off that prevents abusers from generating infinite
    // analyses by sabotaging the post-insert step.
    const entitlement = await consumeAnalysisEntitlement(
      userId,
      id, // documentId — caller-supplied cuid (also used as the analysis id below)
      docType,
      title ?? "",
      id, // analysisId — same as documentId per the existing route contract
    );
    if (!entitlement.allowed) {
      return NextResponse.json(
        {
          error: "plan_limit",
          plan: entitlement.planId,
          limit: entitlement.limit,
          used: entitlement.used,
          resetHint: "upgrade or wait for next cycle",
        },
        { status: 402 },
      );
    }
    const { planId } = entitlement;

    const analysis = await generateAnalysis({
      id,
      docType: docType as DocumentType,
      title: title ?? "",
      content: content ?? undefined,
      userId,
      plan: planId, // server-resolved plan, not client-supplied
    });

    const provider = isGeminiConfigured() ? "gemini" : "mock";

    // If a file was uploaded, try to store it
    let storagePath: string | null = null;
    if (file) {
      const up = await uploadDocument(analysis.userId || userId, analysis.documentId, file, file.type);
      storagePath = up?.pathname ?? null;
    }

    if (process.env.DATABASE_URL) {
      // SECURITY FIX (audit C5): the Analysis row was already created by
      // consumeAnalysisEntitlement above (in a SERIALIZABLE transaction
      // with the count check). We UPDATE it here with the real content,
      // rather than re-inserting — that would either P2002 (duplicate id)
      // or silently drop the quota-counted row.
      const saveRes = await updateAnalysisWithUser(
        analysis,
        { userId, demoPhone: session.phone },
        content ?? "",
        storagePath,
      );
      if (saveRes.ok) {
        // Don't leak storagePath to the client — it's an internal Vercel Blob
        // pathname that should only be used to issue signed download URLs.
        return NextResponse.json({
          analysisId: analysis.id,
          provider,
          savedVia: saveRes.source,
        });
      }
      // Don't leak raw Prisma error to the client — return a generic error
      // with a requestId for support correlation (handleApiError pattern).
      return handleApiError("analyze:db_insert", new Error(`save_failed:${saveRes.code}`));
    }

    // No database configured — return the analysis ID but do NOT store in mock arrays.
    // The analysis exists only for this response; user must have DB for persistence.
    return NextResponse.json({ analysisId: analysis.id, provider });
  } catch (e: unknown) {
    return handleApiError("analyze:post", e);
  }
}