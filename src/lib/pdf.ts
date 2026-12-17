import { degrees, PageSizes, PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { SIGNATURE_MARK } from './letter';
import {
  tilePositions,
  WATERMARK_ANGLE,
  WATERMARK_COLOR,
  WATERMARK_OPACITY,
  watermarkMetrics,
} from './watermark';

const A4 = PageSizes.A4;
const MARGIN = 64;
const FONT_SIZE = 11;
const LINE_HEIGHT = 16;
const SIGNATURE_HEIGHT = 60;
const SIGNATURE_WIDTH_SHARE = 0.5;
const SIGNATURE_GAP = 4;
const ASCII_FIRST = 0x20;
const ASCII_LAST = 0x7e;
const LATIN1_FIRST = 0xa0;
const LATIN1_LAST = 0xff;
const EXTRA_WINANSI = new Set(['€', '…', '•', '–', '—']);

/** Helvetica only encodes WinAnsi; anything else would make pdf-lib throw. */
export function toWinAnsi(text: string): string {
  return [...text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"')]
    .map((char) => {
      const code = char.codePointAt(0)!;
      const ok =
        char === '\n' ||
        (code >= ASCII_FIRST && code <= ASCII_LAST) ||
        (code >= LATIN1_FIRST && code <= LATIN1_LAST);
      return ok || EXTRA_WINANSI.has(char) ? char : '?';
    })
    .join('');
}

export function wrapText(
  text: string,
  maxWidth: number,
  width: (text: string) => number,
): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(' ')) {
      let rest = word;
      while (width(rest) > maxWidth) {
        if (line) {
          lines.push(line);
          line = '';
        }
        let cut = rest.length;
        while (cut > 1 && width(rest.slice(0, cut)) > maxWidth) cut--;
        lines.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      const candidate = line ? `${line} ${rest}` : rest;
      if (width(candidate) > maxWidth) {
        lines.push(line);
        line = rest;
      } else {
        line = candidate;
      }
    }
    lines.push(line);
  }
  return lines;
}

export async function buildLetterPdf(text: string, signaturePng?: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setProducer('');
  pdf.setCreator('');
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const signature = signaturePng ? await pdf.embedPng(signaturePng) : null;
  const maxWidth = A4[0] - MARGIN * 2;

  let page = pdf.addPage(A4);
  let y = A4[1] - MARGIN;
  const ensureSpace = (height: number) => {
    if (y - height >= MARGIN) return;
    page = pdf.addPage(A4);
    y = A4[1] - MARGIN;
  };

  for (const line of wrapText(toWinAnsi(text), maxWidth, (t) =>
    font.widthOfTextAtSize(t, FONT_SIZE),
  )) {
    if (line === SIGNATURE_MARK) {
      if (!signature) continue;
      const scaled = signature.scaleToFit(maxWidth * SIGNATURE_WIDTH_SHARE, SIGNATURE_HEIGHT);
      ensureSpace(scaled.height);
      page.drawImage(signature, { x: MARGIN, y: y - scaled.height, ...scaled });
      y -= scaled.height + SIGNATURE_GAP;
      continue;
    }
    ensureSpace(LINE_HEIGHT);
    page.drawText(line, {
      x: MARGIN,
      y: y - FONT_SIZE,
      size: FONT_SIZE,
      font,
      color: rgb(0, 0, 0),
    });
    y -= LINE_HEIGHT;
  }
  return pdf.save();
}

/** Raised for an encrypted PDF, even one that opens without a password. */
export class ProtectedPdfError extends Error {}

/** Returns a one-page PDF (the source's first page) with the tiled text on top. */
export async function watermarkPdf(
  bytes: ArrayBuffer | Uint8Array,
  text: string,
): Promise<Uint8Array> {
  const source = await PDFDocument.load(bytes, { ignoreEncryption: true });
  if (source.isEncrypted) throw new ProtectedPdfError();
  const out = await PDFDocument.create();
  const [page] = await out.copyPages(source, [0]);
  out.addPage(page);
  const font = await out.embedFont(StandardFonts.HelveticaBold);
  const { width, height } = page!.getSize();
  const { fontSize, step } = watermarkMetrics(width);
  const safeText = toWinAnsi(text);
  for (const [x, y] of tilePositions(width, height, step)) {
    page!.drawText(safeText, {
      x,
      y,
      size: fontSize,
      font,
      color: rgb(WATERMARK_COLOR.red, WATERMARK_COLOR.green, WATERMARK_COLOR.blue),
      opacity: WATERMARK_OPACITY,
      rotate: degrees(-WATERMARK_ANGLE),
    });
  }
  return out.save();
}

/** Wraps a JPEG in a one-page PDF of the same size. */
export async function jpegToPdf(
  jpeg: ArrayBuffer,
  width: number,
  height: number,
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const image = await pdf.embedJpg(jpeg);
  pdf.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height });
  return pdf.save();
}
