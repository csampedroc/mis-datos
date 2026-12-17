import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { jpegToPdf, watermarkPdf } from '../../src/lib/pdf';
import {
  defaultWatermarkText,
  fitWithin,
  MAX_IMAGE_SIDE,
  tilePositions,
} from '../../src/lib/watermark';

describe('defaultWatermarkText', () => {
  it.each([
    ['Acme', 'Solo para solicitud LOPDP a Acme — 07/12/2026'],
    ['  ', 'Solo para solicitud LOPDP a [empresa] — 07/12/2026'],
  ])('company %j', (company, expected) => {
    expect(defaultWatermarkText(company, '2026-12-07')).toBe(expected);
  });
});

describe('fitWithin', () => {
  it.each([
    [800, 600, [800, 600]],
    [MAX_IMAGE_SIDE * 2, MAX_IMAGE_SIDE, [MAX_IMAGE_SIDE, MAX_IMAGE_SIDE / 2]],
    [MAX_IMAGE_SIDE, MAX_IMAGE_SIDE * 4, [MAX_IMAGE_SIDE / 4, MAX_IMAGE_SIDE]],
  ])('%i x %i keeps the proportions and the longest side under the limit', (w, h, expected) => {
    expect(fitWithin(w, h)).toEqual(expected);
  });
});

describe('tilePositions', () => {
  it('covers the whole page, corners included, even after rotating the text', () => {
    const points = tilePositions(400, 300, 100);
    const covers = (x: number, y: number) =>
      points.some(([px, py]) => Math.abs(px - x) <= 100 && Math.abs(py - y) <= 100);
    expect([
      covers(0, 0),
      covers(400, 0),
      covers(0, 300),
      covers(400, 300),
      covers(200, 150),
    ]).toEqual([true, true, true, true, true]);
    expect(points.some(([x, y]) => x < 0 && y < 0)).toBe(true);
  });
});

describe('watermarkPdf', () => {
  it('keeps only the first page and draws semi-transparent text on it', async () => {
    const source = await PDFDocument.create();
    source.addPage([300, 200]);
    source.addPage([300, 200]);
    const out = await PDFDocument.load(
      await watermarkPdf(await source.save(), 'Solo para solicitud LOPDP'),
    );
    expect(out.getPageCount()).toBe(1);
    expect(new TextDecoder('latin1').decode(await out.save({ useObjectStreams: false }))).toMatch(
      /\/ca 0\.3/,
    );
  });
});

describe('jpegToPdf', () => {
  it('creates one page with the size of the image', async () => {
    const jpeg = Uint8Array.from(
      atob(
        '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
      ),
      (c) => c.charCodeAt(0),
    );
    const pdf = await PDFDocument.load(await jpegToPdf(jpeg.buffer, 120, 80));
    expect(pdf.getPageCount()).toBe(1);
    expect(pdf.getPage(0).getSize()).toEqual({ width: 120, height: 80 });
  });
});
