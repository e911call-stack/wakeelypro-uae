import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import type { AgreementFieldValues, AgreementSection } from "./types";
import { applyFieldsToSections, shapeLineForPdf } from "./render";
import { shortHash } from "./hash";
import { formatDubaiAr } from "./dates";

/**
 * Server-side legal PDF builder (pdf-lib + embedded Noto Sans Arabic).
 *
 * Why server-side: the PDF attached to the email and archived after
 * signing must be byte-identical to what the platform generated from the
 * frozen snapshot — never a client-rendered file. Arabic text is shaped
 * (presentation forms + visual order) before drawing; layout is
 * right-aligned RTL with greedy word wrap measured against the real font.
 */

const PAGE_W = 595; // A4
const PAGE_H = 842;
const MARGIN = 56;
const CONTENT_W = PAGE_W - MARGIN * 2;

let fontBytesCache: Promise<Uint8Array> | null = null;

async function loadFontBytes(): Promise<Uint8Array> {
  if (!fontBytesCache) {
    fontBytesCache = (async () => {
      const override = process.env.CONTRACT_PDF_FONT_PATH;
      const candidates = [
        override,
        path.join(process.cwd(), "assets", "legal-fonts", "NotoSansArabic.ttf"),
      ].filter(Boolean) as string[];
      let lastError: unknown = null;
      for (const candidate of candidates) {
        try {
          return new Uint8Array(await readFile(candidate));
        } catch (e) {
          lastError = e;
        }
      }
      throw new Error(
        `legal PDF font not found (set CONTRACT_PDF_FONT_PATH). ${lastError instanceof Error ? lastError.message : ""}`,
      );
    })();
  }
  return fontBytesCache;
}

export interface PdfSignerBlock {
  partyLabelAr: string;
  partyName: string;
  signerName: string;
  signerEmail: string;
  signedAt: Date | null;
  typedName?: string | null;
  /** PNG signature bytes (for the sealed copy). Null → signature line. */
  signaturePng?: Uint8Array | null;
  signatureHash?: string | null;
  signedIp?: string | null;
}

export interface BuildContractPdfInput {
  titleAr: string;
  refNo: string;
  kindLabelAr?: string; // "اتفاقية" | "ملحق تعديلي"
  fields: AgreementFieldValues;
  sections: AgreementSection[];
  signers: PdfSignerBlock[];
  contentHash: string;
  sentAt: Date | null;
  /** true → sealed signed copy (evidence page, signature images). */
  signed: boolean;
  watermarkAwaitingSignature?: boolean;
}

function wrapLogicalLine(
  logicalText: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
): string[] {
  const words = logicalText.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    const shaped = shapeLineForPdf(candidate);
    if (font.widthOfTextAtSize(shaped, size) <= maxWidth || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function buildContractPdf(input: BuildContractPdfInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const fontBytes = await loadFontBytes();
  const font = await doc.embedFont(fontBytes, { subset: true });
  const latin = await doc.embedFont(StandardFonts.Helvetica);
  const latinBold = await doc.embedFont(StandardFonts.HelveticaBold);

  const ink = rgb(0.1, 0.1, 0.12);
  const muted = rgb(0.42, 0.44, 0.48);
  const line = rgb(0.78, 0.8, 0.84);

  let page!: PDFPage;
  let y = PAGE_H - MARGIN;

  function newPage(): PDFPage {
    page = doc.addPage([PAGE_W, PAGE_H]);
    y = PAGE_H - MARGIN;
    if (input.watermarkAwaitingSignature) {
      page.drawText(shapeLineForPdf("بانتظار التوقيع — نسخة غير موقّعة"), {
        x: PAGE_W / 2 - 190,
        y: PAGE_H / 2,
        font,
        size: 34,
        color: rgb(0.88, 0.88, 0.9),
        rotate: degrees(32),
        opacity: 0.55,
      });
    }
    return page;
  }

  function ensureSpace(height: number) {
    if (y - height < MARGIN + 24) newPage();
  }

  function drawRight(textLogical: string, size: number, opts?: { bold?: boolean; color?: typeof ink; gapAfter?: number; align?: "right" | "center" }) {
    const f = opts?.bold ? font : font;
    const shaped = shapeLineForPdf(textLogical);
    const w = f.widthOfTextAtSize(shaped, size);
    const x = opts?.align === "center" ? (PAGE_W - w) / 2 : PAGE_W - MARGIN - w;
    page.drawText(shaped, { x, y, font: f, size, color: opts?.color ?? ink });
    y -= size * 1.9 + (opts?.gapAfter ?? 0);
  }

  function drawParagraph(textLogical: string, size = 11.5) {
    const leading = size * 1.85;
    for (const logicalLine of wrapLogicalLine(textLogical, font, size, CONTENT_W)) {
      ensureSpace(leading);
      const shaped = shapeLineForPdf(logicalLine);
      const w = font.widthOfTextAtSize(shaped, size);
      page.drawText(shaped, { x: PAGE_W - MARGIN - w, y, font, size, color: ink });
      y -= leading;
    }
    y -= 4;
  }

  function drawRule() {
    ensureSpace(14);
    page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_W - MARGIN, y }, thickness: 0.7, color: line });
    y -= 12;
  }

  newPage();

  // ── Header ──
  drawRight(input.titleAr, 17, { bold: true, align: "center", gapAfter: 2 });
  if (input.kindLabelAr) drawRight(input.kindLabelAr, 12, { align: "center", gapAfter: 2 });
  // Latin reference line (LTR, standard font)
  const refText = `${input.refNo}  •  WakeelyPro.com`;
  const refW = latin.widthOfTextAtSize(refText, 9);
  page.drawText(refText, { x: (PAGE_W - refW) / 2, y, font: latin, size: 9, color: muted });
  y -= 20;
  drawRule();

  // ── Body ──
  const rendered = applyFieldsToSections(input.sections, input.fields);
  for (const section of rendered) {
    if (section.headingAr.trim()) {
      ensureSpace(34);
      y -= 6;
      drawRight(section.headingAr, 13.5, { bold: true, gapAfter: 2 });
    }
    for (const paragraph of section.paragraphsAr) {
      drawParagraph(paragraph);
    }
  }

  // ── Signature blocks ──
  ensureSpace(60);
  y -= 10;
  drawRight("التوقيع", 14, { bold: true, gapAfter: 4 });
  for (const signer of input.signers) {
    ensureSpace(120);
    drawRight(`${signer.partyLabelAr}:`, 12.5, { bold: true });
    drawRight(signer.partyName, 12);
    if (signer.signaturePng && signer.signedAt) {
      ensureSpace(78);
      const img = await doc.embedPng(signer.signaturePng).catch(() => null);
      if (img) {
        const scale = Math.min(190 / img.width, 64 / img.height, 1);
        const w = img.width * scale;
        const h = img.height * scale;
        page.drawImage(img, { x: PAGE_W - MARGIN - w, y: y - h + 14, width: w, height: h });
        y -= h - 6;
      } else {
        drawRight("………………………………", 12, { color: muted });
      }
    } else {
      drawRight("التوقيع: ………………………………", 12, { color: muted });
    }
    drawRight(`اسم الموقّع: ${signer.typedName ?? signer.signerName}`, 11.5);
    drawRight(
      signer.signedAt
        ? `التاريخ: ${formatDubaiAr(signer.signedAt)} (بتوقيت دبي)`
        : "التاريخ: ………… / ………… / ……………………",
      11.5,
    );
    y -= 10;
    drawRule();
  }

  // ── Evidence block (always printed; full on sealed copy) ──
  ensureSpace(90);
  drawRight("بيانات التوثيق الإلكتروني", 12.5, { bold: true, gapAfter: 2 });
  drawRight(`رقم المرجع: ${input.refNo}`, 10.5);
  if (input.sentAt) drawRight(`تاريخ الإرسال: ${formatDubaiAr(input.sentAt)} (بتوقيت دبي)`, 10.5);
  const hashText = `SHA-256: ${shortHash(input.contentHash)}`;
  drawRight(`بصمة محتوى الاتفاقية (SHA-256): ${hashText}`, 9.5, { color: muted });
  if (input.signed) {
    for (const signer of input.signers) {
      if (!signer.signedAt) continue;
      drawRight(`وقّع ${signer.partyLabelAr}: ${signer.signerName} — ${formatDubaiAr(signer.signedAt)} (دبي)`, 10.5);
      if (signer.signatureHash) drawRight(`بصمة التوقيع: ${shortHash(signer.signatureHash)}`, 9.5, { color: muted });
    }
    drawRight("تم التوقيع إلكترونياً بعد التحقق من البريد الإلكتروني برمز لمرة واحدة (OTP)، وفق قانون المعاملات الإلكترونية الإماراتي.", 10);
  } else {
    drawRight("هذه نسخة غير موقّعة أُرسلت لغرض التوقيع الإلكتروني، ولا تكون نافذة إلا بتوقيع الطرفين عليها.", 10.5, { color: muted });
  }

  // ── Footers with page numbers ──
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    const label = `${input.refNo}  •  ${i + 1} / ${pages.length}`;
    const w = latinBold.widthOfTextAtSize(label, 8);
    p.drawText(label, { x: (PAGE_W - w) / 2, y: 28, font: latinBold, size: 8, color: muted });
  });

  doc.setTitle(input.titleAr);
  doc.setCreator("WakeelyPro — Legal Agreements");
  doc.setProducer("WakeelyPro");

  return doc.save();
}
