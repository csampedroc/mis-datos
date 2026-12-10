import { PageSizes, PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { SIGNATURE_MARK } from '../../src/lib/letter';
import { buildLetterPdf, toWinAnsi, wrapText } from '../../src/lib/pdf';

const PNG_1PX =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

describe('wrapText', () => {
  const width = (text: string) => text.length;

  it.each([
    ['wraps on spaces', 'uno dos tres', 7, ['uno dos', 'tres']],
    ['keeps blank lines', 'a\n\nb', 10, ['a', '', 'b']],
    ['splits words longer than the line', 'abcdefghij', 4, ['abcd', 'efgh', 'ij']],
  ])('%s', (_case, text, max, expected) => {
    expect(wrapText(text, max, width)).toEqual(expected);
  });
});

describe('toWinAnsi', () => {
  it('keeps Spanish characters and replaces what Helvetica cannot encode', () => {
    expect(toWinAnsi('¿Señor Núñez? “hola” — 👋')).toBe('¿Señor Núñez? "hola" — ?');
  });
});

describe('buildLetterPdf', () => {
  it('creates an A4 PDF without app metadata, adding pages for long letters', async () => {
    const text = Array.from({ length: 120 }, (_, i) => `Línea ${i}`).join('\n');
    const pdf = await PDFDocument.load(await buildLetterPdf(text));
    const [width, height] = [pdf.getPage(0).getWidth(), pdf.getPage(0).getHeight()];
    expect([width, height]).toEqual(PageSizes.A4);
    expect(pdf.getPageCount()).toBeGreaterThan(1);
    expect(pdf.getProducer() ?? '').not.toMatch(/misdatos|Y mis datos/i);
    expect(pdf.getCreator() ?? '').not.toMatch(/misdatos|Y mis datos/i);
  });

  it('embeds the signature image where the mark is', async () => {
    const bytes = await buildLetterPdf(
      `Atentamente,\n${SIGNATURE_MARK}\nAna`,
      `data:image/png;base64,${PNG_1PX}`,
    );
    const raw = new TextDecoder('latin1').decode(bytes);
    expect(raw).toContain('/Subtype /Image');
  });
});
