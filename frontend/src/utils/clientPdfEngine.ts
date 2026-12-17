/**
 * ConvertXAI — Client-Side PDF Engine
 * Zero-upload in-browser PDF manipulation powered by pdf-lib.
 * All processing stays in device memory — no files leave the browser.
 */
import { PDFDocument, degrees } from 'pdf-lib';

export interface LocalPDFResult {
  bytes: Uint8Array;
  filename: string;
  pageCount: number;
  sizeBytes: number;
}

/**
 * Load a browser File object into a PDFDocument.
 */
async function loadPDF(file: File): Promise<PDFDocument> {
  const buffer = await file.arrayBuffer();
  return PDFDocument.load(buffer);
}

/**
 * Serialize a PDFDocument to Uint8Array and create a download result.
 */
async function serializePDF(pdfDoc: PDFDocument, filename: string): Promise<LocalPDFResult> {
  const bytes = await pdfDoc.save();
  return {
    bytes,
    filename,
    pageCount: pdfDoc.getPageCount(),
    sizeBytes: bytes.byteLength,
  };
}

/**
 * Rotate specific pages (by 1-based page number) in-place.
 * @param file     Source PDF file
 * @param rotations  Map of { pageIndex (0-based): rotation degrees (0|90|180|270) }
 */
export async function rotatePagesLocally(
  file: File,
  rotations: Record<number, number>
): Promise<LocalPDFResult> {
  const pdfDoc = await loadPDF(file);
  const pages = pdfDoc.getPages();

  for (const [idxStr, deg] of Object.entries(rotations)) {
    const idx = parseInt(idxStr, 10);
    if (idx >= 0 && idx < pages.length) {
      const page = pages[idx];
      const current = page.getRotation().angle;
      page.setRotation(degrees((current + deg) % 360));
    }
  }

  return serializePDF(pdfDoc, `rotated_${file.name}`);
}

/**
 * Remove pages from a PDF by their 0-based indices.
 */
export async function removePagesLocally(
  file: File,
  pageIndicesToRemove: number[]
): Promise<LocalPDFResult> {
  const pdfDoc = await loadPDF(file);
  const removeSet = new Set(pageIndicesToRemove);
  const totalPages = pdfDoc.getPageCount();

  // pdf-lib doesn't have removePage in older versions; use copy approach
  const newDoc = await PDFDocument.create();
  const indices = Array.from({ length: totalPages }, (_, i) => i).filter(
    (i) => !removeSet.has(i)
  );
  const copiedPages = await newDoc.copyPages(pdfDoc, indices);
  copiedPages.forEach((page) => newDoc.addPage(page));

  return serializePDF(newDoc, `trimmed_${file.name}`);
}

/**
 * Reorder pages in a PDF according to a new page order (array of 0-based indices).
 * e.g. [2, 0, 1] places page 3 first, then page 1, then page 2.
 */
export async function reorderPagesLocally(
  file: File,
  newOrder: number[]
): Promise<LocalPDFResult> {
  const pdfDoc = await loadPDF(file);
  const newDoc = await PDFDocument.create();
  const copiedPages = await newDoc.copyPages(pdfDoc, newOrder);
  copiedPages.forEach((page) => newDoc.addPage(page));

  return serializePDF(newDoc, `reordered_${file.name}`);
}

/**
 * Apply rotation + reorder + removal in a single pass (used by PDF Organize Studio).
 * @param file         Source PDF
 * @param orderedPageIndices  Final page order as 0-based original page indices (already with removals excluded)
 * @param rotations    Map of original 0-based index → rotation to apply (cumulative degrees)
 */
export async function organizeLocally(
  file: File,
  orderedPageIndices: number[],
  rotations: Record<number, number>
): Promise<LocalPDFResult> {
  const pdfDoc = await loadPDF(file);
  const newDoc = await PDFDocument.create();
  const copiedPages = await newDoc.copyPages(pdfDoc, orderedPageIndices);

  copiedPages.forEach((page, i) => {
    const origIdx = orderedPageIndices[i];
    const rot = rotations[origIdx] ?? 0;
    if (rot !== 0) {
      const current = page.getRotation().angle;
      page.setRotation(degrees((current + rot) % 360));
    }
    newDoc.addPage(page);
  });

  return serializePDF(newDoc, `organized_${file.name}`);
}

/**
 * Merge multiple PDF files into one in the given order.
 */
export async function mergePDFsLocally(files: File[]): Promise<LocalPDFResult> {
  const mergedDoc = await PDFDocument.create();

  for (const file of files) {
    const srcDoc = await loadPDF(file);
    const pageIndices = Array.from({ length: srcDoc.getPageCount() }, (_, i) => i);
    const copied = await mergedDoc.copyPages(srcDoc, pageIndices);
    copied.forEach((page) => mergedDoc.addPage(page));
  }

  return serializePDF(mergedDoc, 'merged_document.pdf');
}

/**
 * Split a PDF into equal chunks of N pages each.
 */
export async function splitPDFLocally(
  file: File,
  pagesPerSplit: number
): Promise<LocalPDFResult[]> {
  const pdfDoc = await loadPDF(file);
  const total = pdfDoc.getPageCount();
  const chunkCount = Math.max(1, pagesPerSplit);
  const results: LocalPDFResult[] = [];
  const baseName = file.name.replace(/\.pdf$/i, '');

  let part = 1;
  for (let start = 0; start < total; start += chunkCount) {
    const end = Math.min(start + chunkCount, total);
    const newDoc = await PDFDocument.create();
    const pageIndices = Array.from({ length: end - start }, (_, i) => start + i);
    const copiedPages = await newDoc.copyPages(pdfDoc, pageIndices);
    copiedPages.forEach((page) => newDoc.addPage(page));
    const filename = `${baseName}_part${part}.pdf`;
    const res = await serializePDF(newDoc, filename);
    results.push(res);
    part++;
  }
  return results;
}

/**
 * Split a PDF into chunks by custom 1-based page ranges.
 */
export async function splitPDFByRangesLocally(
  file: File,
  ranges: Array<{ label?: string; start: number; end: number }>
): Promise<LocalPDFResult[]> {
  const pdfDoc = await loadPDF(file);
  const total = pdfDoc.getPageCount();
  const results: LocalPDFResult[] = [];
  const baseName = file.name.replace(/\.pdf$/i, '');

  for (let i = 0; i < ranges.length; i++) {
    const r = ranges[i];
    const startIdx = Math.max(0, r.start - 1);
    const endIdx = Math.min(total - 1, r.end - 1);
    if (startIdx > endIdx) continue;
    const newDoc = await PDFDocument.create();
    const pageIndices = Array.from({ length: endIdx - startIdx + 1 }, (_, k) => startIdx + k);
    const copiedPages = await newDoc.copyPages(pdfDoc, pageIndices);
    copiedPages.forEach((page) => newDoc.addPage(page));
    const filename = r.label || `${baseName}_range_${r.start}-${r.end}.pdf`;
    const res = await serializePDF(newDoc, filename);
    results.push(res);
  }
  return results;
}

/**
 * Extract specific pages (1-based) from a PDF.
 */
export async function extractPagesLocally(
  file: File,
  pages1Based: number[],
  mergeIntoSingle: boolean = true
): Promise<LocalPDFResult[]> {
  const pdfDoc = await loadPDF(file);
  const total = pdfDoc.getPageCount();
  const validPages = pages1Based.filter((p) => p >= 1 && p <= total);
  const baseName = file.name.replace(/\.pdf$/i, '');

  if (mergeIntoSingle) {
    const newDoc = await PDFDocument.create();
    const indices = validPages.map((p) => p - 1);
    const copiedPages = await newDoc.copyPages(pdfDoc, indices);
    copiedPages.forEach((page) => newDoc.addPage(page));
    const filename = `${baseName}_extracted.pdf`;
    return [await serializePDF(newDoc, filename)];
  } else {
    const results: LocalPDFResult[] = [];
    for (const p of validPages) {
      const newDoc = await PDFDocument.create();
      const copied = await newDoc.copyPages(pdfDoc, [p - 1]);
      newDoc.addPage(copied[0]);
      const filename = `${baseName}_page_${p}.pdf`;
      results.push(await serializePDF(newDoc, filename));
    }
    return results;
  }
}

/**
 * Split a PDF into two files: Odd pages and Even pages.
 */
export async function splitEvenOddLocally(file: File): Promise<LocalPDFResult[]> {
  const pdfDoc = await loadPDF(file);
  const total = pdfDoc.getPageCount();
  const baseName = file.name.replace(/\.pdf$/i, '');

  const oddIndices: number[] = [];
  const evenIndices: number[] = [];
  for (let i = 0; i < total; i++) {
    if ((i + 1) % 2 === 1) oddIndices.push(i);
    else evenIndices.push(i);
  }

  const results: LocalPDFResult[] = [];
  if (oddIndices.length > 0) {
    const oddDoc = await PDFDocument.create();
    const copied = await oddDoc.copyPages(pdfDoc, oddIndices);
    copied.forEach((p) => oddDoc.addPage(p));
    results.push(await serializePDF(oddDoc, `${baseName}_odd_pages.pdf`));
  }
  if (evenIndices.length > 0) {
    const evenDoc = await PDFDocument.create();
    const copied = await evenDoc.copyPages(pdfDoc, evenIndices);
    copied.forEach((p) => evenDoc.addPage(p));
    results.push(await serializePDF(evenDoc, `${baseName}_even_pages.pdf`));
  }
  return results;
}

/**
 * Inspect document metadata and page count quickly in browser.
 */
export async function inspectPDFLocally(file: File): Promise<{ pageCount: number; title?: string }> {
  const pdfDoc = await loadPDF(file);
  return {
    pageCount: pdfDoc.getPageCount(),
    title: pdfDoc.getTitle(),
  };
}

/**
 * Download a LocalPDFResult as a file in the browser.
 */
export function downloadLocalPDF(result: LocalPDFResult): void {
  const blob = new Blob([result.bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = result.filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Combine multiple image files into a single PDF document entirely within the browser.
 */
export async function imagesToPDFLocally(
  files: File[],
  pageSize: 'fit' | 'a4' | 'letter' = 'a4',
  margin: 'none' | 'small' | 'large' = 'small',
  orientation: 'auto' | 'portrait' | 'landscape' = 'auto',
  fillPage = false
): Promise<LocalPDFResult> {
  const pdfDoc = await PDFDocument.create();

  const PAGE_SIZES: Record<string, [number, number]> = {
    a4: [595.28, 841.89],
    letter: [612, 792],
  };

  const MARGINS: Record<string, number> = {
    none: 0,
    small: 20,
    large: 40,
  };

  const marginPt = MARGINS[margin] ?? 20;

  for (const file of files) {
    const buffer = await file.arrayBuffer();
    let image;
    if (file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name)) {
      image = await pdfDoc.embedJpg(buffer);
    } else if (file.type === 'image/png' || /\.png$/i.test(file.name)) {
      image = await pdfDoc.embedPng(buffer);
    } else {
      continue;
    }

    if (!image) continue;

    let pageWidth: number;
    let pageHeight: number;

    if (pageSize === 'fit') {
      pageWidth = image.width + marginPt * 2;
      pageHeight = image.height + marginPt * 2;
    } else {
      const dims = PAGE_SIZES[pageSize] || PAGE_SIZES.a4;
      const isLandscape =
        orientation === 'landscape' || (orientation === 'auto' && image.width > image.height);
      pageWidth = isLandscape ? dims[1] : dims[0];
      pageHeight = isLandscape ? dims[0] : dims[1];
    }

    const page = pdfDoc.addPage([pageWidth, pageHeight]);

    const maxWidth = pageWidth - marginPt * 2;
    const maxHeight = pageHeight - marginPt * 2;
    const scale = fillPage
      ? Math.min(maxWidth / image.width, maxHeight / image.height)
      : Math.min(maxWidth / image.width, maxHeight / image.height, 1);
    const scaledWidth = image.width * scale;
    const scaledHeight = image.height * scale;

    const x = marginPt + (maxWidth - scaledWidth) / 2;
    const y = marginPt + (maxHeight - scaledHeight) / 2;

    page.drawImage(image, {
      x,
      y,
      width: scaledWidth,
      height: scaledHeight,
    });
  }

  return serializePDF(pdfDoc, 'images_document.pdf');
}



