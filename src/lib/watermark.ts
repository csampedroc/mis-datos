import { degrees, PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { parseIsoDate } from './dates';
import { toWinAnsi } from './pdf';

export const WATERMARK_ANGLE = -30;
export const WATERMARK_OPACITY = 0.3;
export const WATERMARK_COLOR = { red: 0.6, green: 0.1, blue: 0.1 };
const MIN_FONT_SIZE = 12;
const PAGE_WIDTHS_PER_FONT_SIZE = 28;
const ROW_STEP_IN_FONT_SIZES = 4;
const COLUMN_STEP_IN_ROWS = 2;

export function defaultWatermarkText(company: string, dateIso: string): string {
  const date = new Intl.DateTimeFormat('es-EC', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parseIsoDate(dateIso));
  return `Solo para solicitud LOPDP a ${company.trim() || '[empresa]'} — ${date}`;
}

/** Grid of text origins wider than the page so rotated text still reaches every corner. */
export function tilePositions(width: number, height: number, step: number): [number, number][] {
  const reach = Math.hypot(width, height);
  const points: [number, number][] = [];
  for (let y = -reach / 2; y <= height + reach / 2; y += step) {
    for (let x = -reach / 2; x <= width + reach / 2; x += step * COLUMN_STEP_IN_ROWS)
      points.push([x, y]);
  }
  return points;
}

/** Font size and spacing proportional to the page, so the mark is readable without hiding data. */
export function watermarkMetrics(width: number) {
  const fontSize = Math.max(MIN_FONT_SIZE, Math.round(width / PAGE_WIDTHS_PER_FONT_SIZE));
  return { fontSize, step: fontSize * ROW_STEP_IN_FONT_SIZES };
}

/** Returns a one-page PDF (the source's first page) with the tiled text on top. */
export async function watermarkPdf(
  bytes: ArrayBuffer | Uint8Array,
  text: string,
): Promise<Uint8Array> {
  const source = await PDFDocument.load(bytes);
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
