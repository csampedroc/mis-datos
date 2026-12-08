import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

/** Line in the letter text where the signature image goes. */
export const SIGNATURE_MARK = '[[signature]]';

const A4: [number, number] = [595.28, 841.89];
const MARGIN = 64;
const FONT_SIZE = 11;
const LINE_HEIGHT = 16;
const SIGNATURE_HEIGHT = 60;
const EXTRA_WINANSI = new Set(['€', '…', '•', '–', '—']);

/** Helvetica only encodes WinAnsi; anything else would make pdf-lib throw. */
export function toWinAnsi(text: string): string {
  return [...text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"')]
    .map((char) => {
      const code = char.codePointAt(0)!;
      const ok = char === '\n' || (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff);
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
      const scaled = signature.scaleToFit(maxWidth / 2, SIGNATURE_HEIGHT);
      ensureSpace(scaled.height);
      page.drawImage(signature, { x: MARGIN, y: y - scaled.height, ...scaled });
      y -= scaled.height + 4;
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
