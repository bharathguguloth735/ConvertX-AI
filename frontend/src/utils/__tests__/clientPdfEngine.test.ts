import { describe, it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
  mergePDFsLocally,
  splitPDFLocally,
  extractPagesLocally,
  splitEvenOddLocally,
  rotatePagesLocally,
  removePagesLocally,
  reorderPagesLocally,
  inspectPDFLocally,
  imagesToPDFLocally,
} from '../clientPdfEngine';

async function createSamplePdf(pageCount: number = 2): Promise<File> {
  const pdfDoc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i++) {
    const page = pdfDoc.addPage([200, 200]);
    page.drawText(`Page ${i + 1}`);
  }
  const bytes = await pdfDoc.save();
  return new File([bytes.buffer as ArrayBuffer], 'sample.pdf', { type: 'application/pdf' });
}

describe('clientPdfEngine', () => {
  it('merges multiple PDF files locally into a single PDF', async () => {
    const pdf1 = await createSamplePdf(2);
    const pdf2 = await createSamplePdf(3);

    const result = await mergePDFsLocally([pdf1, pdf2]);
    expect(result).toBeDefined();
    expect(result.pageCount).toBe(5);
    expect(result.filename).toBe('merged_document.pdf');
    expect(result.bytes.byteLength).toBeGreaterThan(0);
  });

  it('splits a PDF into chunks locally', async () => {
    const pdf = await createSamplePdf(4);
    const results = await splitPDFLocally(pdf, 2);

    expect(results).toHaveLength(2);
    expect(results[0].pageCount).toBe(2);
    expect(results[1].pageCount).toBe(2);
    expect(results[0].filename).toContain('_part1.pdf');
    expect(results[1].filename).toContain('_part2.pdf');
  });

  it('extracts specific pages locally', async () => {
    const pdf = await createSamplePdf(5);
    const results = await extractPagesLocally(pdf, [2, 4], true);

    expect(results).toHaveLength(1);
    expect(results[0].pageCount).toBe(2);
    expect(results[0].filename).toBe('sample_extracted.pdf');
  });

  it('splits into even and odd pages locally', async () => {
    const pdf = await createSamplePdf(4);
    const results = await splitEvenOddLocally(pdf);

    expect(results).toHaveLength(2);
    expect(results[0].filename).toBe('sample_odd_pages.pdf');
    expect(results[0].pageCount).toBe(2); // pages 1 and 3
    expect(results[1].filename).toBe('sample_even_pages.pdf');
    expect(results[1].pageCount).toBe(2); // pages 2 and 4
  });

  it('rotates pages locally', async () => {
    const pdf = await createSamplePdf(2);
    const result = await rotatePagesLocally(pdf, { 0: 90 });

    expect(result.pageCount).toBe(2);
    expect(result.filename).toBe('rotated_sample.pdf');
  });

  it('removes pages locally', async () => {
    const pdf = await createSamplePdf(4);
    const result = await removePagesLocally(pdf, [0, 2]); // remove page 1 and 3

    expect(result.pageCount).toBe(2);
    expect(result.filename).toBe('trimmed_sample.pdf');
  });

  it('reorders pages locally', async () => {
    const pdf = await createSamplePdf(3);
    const result = await reorderPagesLocally(pdf, [2, 0, 1]);

    expect(result.pageCount).toBe(3);
    expect(result.filename).toBe('reordered_sample.pdf');
  });

  it('inspects PDF metadata locally', async () => {
    const pdf = await createSamplePdf(3);
    const info = await inspectPDFLocally(pdf);

    expect(info.pageCount).toBe(3);
  });

  it('converts images to PDF locally', async () => {
    const pngHex = '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082';
    const pngBytes = new Uint8Array(pngHex.match(/.{1,2}/g)!.map(byte => parseInt(byte, 16)));
    const imageFile = new File([pngBytes.buffer as ArrayBuffer], 'sample.png', { type: 'image/png' });

    const result = await imagesToPDFLocally([imageFile], 'a4', 'small');
    expect(result.pageCount).toBe(1);
    expect(result.filename).toBe('images_document.pdf');
    expect(result.bytes.byteLength).toBeGreaterThan(0);
  });

  it('auto-orients landscape scanned images onto landscape A4 pages when fillPage is enabled', async () => {
    // Valid 2x1 PNG (landscape)
    const canvasPng =
      'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const raw = atob(canvasPng);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const landscapeFile = new File([bytes.buffer as ArrayBuffer], 'wide_scan.png', { type: 'image/png' });

    const result = await imagesToPDFLocally([landscapeFile], 'a4', 'small', 'auto', true);
    expect(result.pageCount).toBe(1);
    const loaded = await PDFDocument.load(result.bytes);
    const size = loaded.getPage(0).getSize();
    expect(size.width).toBeGreaterThan(size.height);
  });
});
