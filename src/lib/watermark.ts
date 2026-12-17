import { parseIsoDate } from './dates';

export const MISSING_COMPANY = 'Escribe el nombre de la empresa para crear la marca de agua.';
export const PROTECTED_PDF =
  'Este PDF está protegido contra cambios y no podemos ponerle la marca. Sube una foto o una captura de pantalla de tu cédula.';
export const UNREADABLE_PDF = 'No pudimos leer este PDF. Prueba con una foto de tu cédula.';
const BYTES_PER_KB = 1024;
const BYTES_PER_MB = BYTES_PER_KB * BYTES_PER_KB;
const MAX_FILE_MB = 10;
export const MAX_FILE_BYTES = MAX_FILE_MB * BYTES_PER_MB;
export const FILE_TOO_LARGE = `El archivo pesa más de ${MAX_FILE_MB} MB. Sube una foto o un PDF más liviano.`;
export const MAX_IMAGE_SIDE = 4096;
export const WATERMARK_TEXT_MAX = 80;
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
/** Size that fits the longest side within MAX_IMAGE_SIDE, keeping the proportions. */
export function fitWithin(width: number, height: number): [number, number] {
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(width, height));
  return [Math.round(width * scale), Math.round(height * scale)];
}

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
