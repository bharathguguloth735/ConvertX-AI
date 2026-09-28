/**
 * DocuFlow AI — Client-Side PDF Engine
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
