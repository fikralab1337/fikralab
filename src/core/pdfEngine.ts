import {
  PDFDocument,
  PDFName,
  PDFString,
  StandardFonts,
  degrees,
  rgb,
  type PDFFont,
  type PDFPage,
} from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { jsPDF } from 'jspdf';
import { Document, HeadingLevel, Packer, PageBreak, Paragraph, TextRun } from 'docx';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { buildZipBlob } from './archiveAndBinaryEncoders';
import { sanitizeCssSnippet, sanitizeHtmlMarkup } from './imageEngine';
import type {
  OrganizePageSlot,
  PdfAnnotationItem,
  PdfFormFieldSpec,
  PdfInputFile,
  PdfMetadataInfo,
  PdfNewFormField,
  PdfPageThumb,
  PdfRedactionBox,
  WorkflowStepAction,
} from './pdfTypes';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

function yieldToMain(): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, 0));
}

function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

let nextBytesCacheId = 1;
const bytesIdMap = new WeakMap<Uint8Array, number>();
function getBytesCacheId(bytes: Uint8Array): number {
  let id = bytesIdMap.get(bytes);
  if (!id) {
    id = nextBytesCacheId++;
    bytesIdMap.set(bytes, id);
  }
  return id;
}

const pdfDocProxyCache = new WeakMap<Uint8Array, Map<string, Promise<pdfjsLib.PDFDocumentProxy>>>();
function getCachedPdfDocument(
  bytes: Uint8Array,
  password?: string
): Promise<pdfjsLib.PDFDocumentProxy> {
  let byPass = pdfDocProxyCache.get(bytes);
  if (!byPass) {
    byPass = new Map();
    pdfDocProxyCache.set(bytes, byPass);
  }
  const passKey = password ?? '';
  let docPromise = byPass.get(passKey);
  if (!docPromise) {
    docPromise = pdfjsLib
      .getDocument({ data: bytes.slice(), password })
      .promise.catch((err) => {
        byPass?.delete(passKey);
        throw err;
      });
    byPass.set(passKey, docPromise);
  }
  return docPromise;
}

const MAX_PAGE_PREVIEW_CACHE = 36;
const pagePreviewLru = new Map<string, { dataUrl: string; width: number; height: number }>();

const docFontCache = new WeakMap<PDFDocument, Promise<PDFFont>>();
function getCachedHelveticaFont(pdfDoc: PDFDocument): Promise<PDFFont> {
  let promise = docFontCache.get(pdfDoc);
  if (!promise) {
    promise = pdfDoc.embedFont(StandardFonts.Helvetica);
    docFontCache.set(pdfDoc, promise);
  }
  return promise;
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return [0.06, 0.09, 0.16];
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  return [r, g, b];
}

function isWinAnsiSafe(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code > 0xff && code !== 0x20ac && code !== 0x2013 && code !== 0x2014 && code !== 0x2022) {
      return false;
    }
  }
  return true;
}

async function renderTextToPngBytes(
  text: string,
  fontSizePt: number,
  colorHex: string,
  maxWidthPt?: number
): Promise<{ pngBytes: Uint8Array; widthPt: number; heightPt: number }> {
  const scale = 2;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const pxSize = Math.max(12, Math.round(fontSizePt * scale));
  ctx.font = `600 ${pxSize}px "IBM Plex Sans Arabic", "Plus Jakarta Sans", system-ui, sans-serif`;

  const rawLines = text.split(/\r?\n/);
  const lines: string[] = [];
  const limitPx = maxWidthPt ? maxWidthPt * scale : 1600;

  for (const rawLine of rawLines) {
    const words = rawLine.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width > limitPx && current) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    lines.push(current);
  }

  let widest = 40;
  for (const line of lines) {
    widest = Math.max(widest, ctx.measureText(line).width + 16);
  }
  const lineH = Math.round(pxSize * 1.35);
  canvas.width = Math.min(2400, Math.ceil(widest));
  canvas.height = Math.max(lineH + 8, lines.length * lineH + 8);

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = `600 ${pxSize}px "IBM Plex Sans Arabic", "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.fillStyle = colorHex || '#0F172A';
  ctx.textBaseline = 'top';
  const isRtl = /[\u0600-\u06FF]/.test(text);
  ctx.direction = isRtl ? 'rtl' : 'ltr';
  ctx.textAlign = isRtl ? 'right' : 'left';

  lines.forEach((line, idx) => {
    const drawX = isRtl ? canvas.width - 8 : 8;
    ctx.fillText(line, drawX, 4 + idx * lineH);
  });

  const widthPt = canvas.width / scale;
  const heightPt = canvas.height / scale;
  const blob = await new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b ?? new Blob()), 'image/png')
  );
  releaseCanvas(canvas);
  const pngBytes = new Uint8Array(await blob.arrayBuffer());
  return {
    pngBytes,
    widthPt,
    heightPt,
  };
}

async function drawTextSmart(
  pdfDoc: PDFDocument,
  page: PDFPage,
  text: string,
  opts: {
    x: number;
    y: number;
    size: number;
    colorHex: string;
    opacity?: number;
    rotateDeg?: number;
    maxWidth?: number;
  }
): Promise<void> {
  const safeText = text.trim();
  if (!safeText) return;
  if (isWinAnsiSafe(safeText)) {
    const font = await getCachedHelveticaFont(pdfDoc);
    const [r, g, b] = hexToRgbTuple(opts.colorHex);
    page.drawText(safeText, {
      x: opts.x,
      y: opts.y,
      size: opts.size,
      font,
      color: rgb(r, g, b),
      opacity: opts.opacity ?? 1,
      rotate: opts.rotateDeg ? degrees(opts.rotateDeg) : undefined,
      maxWidth: opts.maxWidth,
    });
    return;
  }
  const rendered = await renderTextToPngBytes(safeText, opts.size, opts.colorHex, opts.maxWidth);
  const embedded = await pdfDoc.embedPng(rendered.pngBytes);
  page.drawImage(embedded, {
    x: opts.x,
    y: opts.y,
    width: rendered.widthPt,
    height: rendered.heightPt,
    opacity: opts.opacity ?? 1,
    rotate: opts.rotateDeg ? degrees(opts.rotateDeg) : undefined,
  });
}

export function stripPdfExtension(name: string): string {
  return name.replace(/\.(pdf|docx?|pptx?|xlsx?|csv|html?|png|jpe?g|webp)$/i, '');
}

export function formatPdfBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function downloadPdfBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function loadPdfInputFile(file: File): Promise<PdfInputFile> {
  const ab = await file.arrayBuffer();
  const bytes = new Uint8Array(ab);
  let pageCount = 1;
  try {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    pageCount = doc.getPageCount();
  } catch {
    try {
      const pdfJsDoc = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
      pageCount = pdfJsDoc.numPages;
      await pdfJsDoc.cleanup();
    } catch {
      pageCount = 1;
    }
  }
  return {
    id: crypto.randomUUID(),
    name: file.name,
    size: file.size,
    bytes,
    pageCount,
    file,
  };
}

export async function createSamplePdfFile(
  variant: 'report' | 'contract' = 'report'
): Promise<PdfInputFile> {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();

  const renderPageHeader = (title: string, subtitle: string, pageNum: number) => {
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, w, 92, 'F');
    doc.setTextColor(245, 158, 11);
    doc.setFontSize(10);
    doc.text('FIKRALAB SAMPLE DOCUMENT', 44, 34);
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(20);
    doc.text(title, 44, 64);
    doc.setTextColor(148, 163, 184);
    doc.setFontSize(10);
    doc.text(subtitle, w - 44, 64, { align: 'right' });
    doc.setTextColor(100, 116, 139);
    doc.text(`Page ${pageNum}`, w - 44, 812, { align: 'right' });
  };

  if (variant === 'contract') {
    renderPageHeader('Service Agreement Proposal', 'Ref: FL-2026-88', 1);
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(13);
    doc.text('1. Scope of Consulting & Software Delivery', 44, 140);
    doc.setFontSize(10.5);
    doc.setTextColor(51, 65, 85);
    doc.text(
      doc.splitTextToSize(
        'This Master Services Agreement outlines delivery milestones, quality assurance acceptance criteria, confidentiality clauses, and invoicing terms between FikraLab Partner Studio and Client Corp for Q1-Q2 2026.',
        w - 88
      ),
      44,
      166
    );
    doc.setFillColor(248, 250, 252);
    doc.rect(44, 230, w - 88, 90, 'F');
    doc.setTextColor(15, 23, 42);
    doc.text('Milestone Fee Summary:', 60, 256);
    doc.text('Phase 1 Discovery & Architecture: $4,200 USD (Due Mar 15, 2026)', 60, 278);
    doc.text('Phase 2 Production Launch: $6,800 USD (Due Apr 30, 2026)', 60, 298);

    doc.addPage();
    renderPageHeader('Confidentiality & Signature Schedule', 'Ref: FL-2026-88', 2);
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(12);
    doc.text('Authorized Representative Sign-off', 44, 150);
    doc.setDrawColor(148, 163, 184);
    doc.rect(44, 180, 230, 74);
    doc.setFontSize(9.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Client Signature Box', 54, 244);
  } else {
    renderPageHeader('Quarterly Operations Report', 'Q1 2026 Summary', 1);
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(13);
    doc.text('Executive Summary & Key Metrics', 44, 140);
    doc.setFontSize(10.5);
    doc.setTextColor(51, 65, 85);
    doc.text(
      doc.splitTextToSize(
        'Revenue grew 28.4% year-over-year reaching $142,800 in Q1 2026. Client retention reached 96.2% following automated invoice settlement workflows and localized bilingual reporting across 4 regions.',
        w - 88
      ),
      44,
      164
    );

    const rows = [
      ['Department', 'Q4 2025', 'Q1 2026', 'Growth'],
      ['Design & Branding', '$38,400', '$49,200', '+28.1%'],
      ['Web Engineering', '$52,100', '$67,800', '+30.1%'],
      ['Retainer Support', '$20,700', '$25,800', '+24.6%'],
    ];
    let ry = 235;
    rows.forEach((row, idx) => {
      if (idx === 0) {
        doc.setFillColor(241, 245, 249);
        doc.rect(44, ry - 15, w - 88, 24, 'F');
      }
      doc.setTextColor(15, 23, 42);
      doc.text(row[0], 54, ry);
      doc.text(row[1], 250, ry);
      doc.text(row[2], 355, ry);
      doc.text(row[3], 460, ry);
      ry += 28;
    });

    doc.addPage();
    renderPageHeader('Regional Recommendations', 'Q1 2026 Summary', 2);
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(13);
    doc.text('Next Quarter Action Items', 44, 140);
    doc.setFontSize(10.5);
    doc.setTextColor(51, 65, 85);
    doc.text('- Expand automated batch PDF archiving across finance teams.', 44, 170);
    doc.text('- Standardize multilingual proposals in English, French, Spanish, and Arabic.', 44, 194);
    doc.text('- Complete ISO PDF/A compliance verification before April 15, 2026.', 44, 218);
  }

  const ab = doc.output('arraybuffer');
  const bytes = new Uint8Array(ab);
  return {
    id: crypto.randomUUID(),
    name: variant === 'contract' ? 'fikralab-sample-contract.pdf' : 'fikralab-q1-report.pdf',
    size: bytes.byteLength,
    bytes,
    pageCount: 2,
  };
}

export async function renderPdfThumbnails(
  bytes: Uint8Array,
  options?: {
    maxPages?: number;
    scale?: number;
    password?: string;
    onProgress?: (current: number, total: number) => void;
    onBatch?: (thumbs: PdfPageThumb[]) => void;
  }
): Promise<PdfPageThumb[]> {
  const maxPages = options?.maxPages ?? 40;
  const scale = options?.scale ?? 0.55;
  const pdf = await getCachedPdfDocument(bytes, options?.password);

  const total = Math.min(pdf.numPages, maxPages);
  const thumbs: PdfPageThumb[] = [];

  for (let i = 1; i <= total; i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d')!;
    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    thumbs.push({
      pageIndex: i - 1,
      pageNumber: i,
      dataUrl: canvas.toDataURL('image/png'),
      width: viewport.width / scale,
      height: viewport.height / scale,
    });
    releaseCanvas(canvas);
    options?.onProgress?.(i, total);
    if (options?.onBatch && (i % 4 === 0 || i === total)) {
      options.onBatch([...thumbs]);
    }
    if (i % 2 === 0) await yieldToMain();
  }

  return thumbs;
}

export async function renderSinglePdfPageCanvas(
  bytes: Uint8Array,
  pageIndex: number,
  scale = 1.4,
  password?: string
): Promise<{ dataUrl: string; width: number; height: number }> {
  const key = `${getBytesCacheId(bytes)}:${pageIndex}:${scale}:${password ?? ''}`;
  const hit = pagePreviewLru.get(key);
  if (hit) {
    pagePreviewLru.delete(key);
    pagePreviewLru.set(key, hit);
    return hit;
  }

  const pdf = await getCachedPdfDocument(bytes, password);
  const page = await pdf.getPage(Math.min(Math.max(1, pageIndex + 1), pdf.numPages));
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const ctx = canvas.getContext('2d')!;
  await page.render({ canvasContext: ctx, viewport, canvas }).promise;
  const result = {
    dataUrl: canvas.toDataURL('image/png'),
    width: canvas.width,
    height: canvas.height,
  };
  releaseCanvas(canvas);

  pagePreviewLru.set(key, result);
  if (pagePreviewLru.size > MAX_PAGE_PREVIEW_CACHE) {
    const oldestKey = pagePreviewLru.keys().next().value;
    if (oldestKey) pagePreviewLru.delete(oldestKey);
  }
  return result;
}

// ============================================================================
// 1. ORGANIZE TOOLS: MERGE, SPLIT, EXTRACT, REMOVE, ROTATE, ORGANIZE
// ============================================================================

export async function mergePdfs(files: PdfInputFile[]): Promise<Blob> {
  const merged = await PDFDocument.create();
  for (const f of files) {
    const src = await PDFDocument.load(f.bytes, { ignoreEncryption: true });
    const copied = await merged.copyPages(src, src.getPageIndices());
    copied.forEach((p) => merged.addPage(p));
  }
  const out = await merged.save();
  return new Blob([out as BlobPart], { type: 'application/pdf' });
}

export function parsePageRangeExpression(expr: string, totalPages: number): number[] {
  const cleaned = expr.trim();
  if (!cleaned) return [];
  const selected = new Set<number>();
  const parts = cleaned.split(',');
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const rangeMatch = trimmed.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const a = Math.max(1, Math.min(totalPages, Number(rangeMatch[1])));
      const b = Math.max(1, Math.min(totalPages, Number(rangeMatch[2])));
      const start = Math.min(a, b);
      const end = Math.max(a, b);
      for (let p = start; p <= end; p++) selected.add(p);
    } else if (/^\d+$/.test(trimmed)) {
      const n = Number(trimmed);
      if (n >= 1 && n <= totalPages) selected.add(n);
    }
  }
  return Array.from(selected).sort((a, b) => a - b);
}

export function formatPageSelection(pages: number[]): string {
  const unique = Array.from(new Set(pages.filter((n) => Number.isInteger(n) && n > 0))).sort(
    (a, b) => a - b
  );
  if (unique.length === 0) return '';
  const ranges: string[] = [];
  let start = unique[0];
  let end = unique[0];
  for (let i = 1; i < unique.length; i++) {
    if (unique[i] === end + 1) {
      end = unique[i];
    } else {
      ranges.push(start === end ? `${start}` : `${start}-${end}`);
      start = unique[i];
      end = unique[i];
    }
  }
  ranges.push(start === end ? `${start}` : `${start}-${end}`);
  return ranges.join(', ');
}

export async function splitPdfToZipOrPdf(
  bytes: Uint8Array,
  baseName: string,
  mode: 'every-page' | 'fixed-chunk' | 'custom-range',
  chunkSize: number,
  rangeExpr: string
): Promise<{ blob: Blob; fileName: string; count: number }> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const total = src.getPageCount();
  const safeBase = stripPdfExtension(baseName) || 'document';

  if (mode === 'custom-range') {
    const pages = parsePageRangeExpression(rangeExpr, total);
    if (pages.length === 0) throw new Error('Enter valid page numbers (e.g., 1-3, 5).');
    const outDoc = await PDFDocument.create();
    const copied = await outDoc.copyPages(
      src,
      pages.map((p) => p - 1)
    );
    copied.forEach((p) => outDoc.addPage(p));
    const saved = await outDoc.save();
    return {
      blob: new Blob([saved as BlobPart], { type: 'application/pdf' }),
      fileName: `${safeBase}-split.pdf`,
      count: 1,
    };
  }

  const size = mode === 'every-page' ? 1 : Math.max(1, Math.min(total, chunkSize || 2));
  const entries: Array<{ name: string; data: Uint8Array }> = [];
  let partNum = 1;
  for (let start = 0; start < total; start += size) {
    const outDoc = await PDFDocument.create();
    const indices: number[] = [];
    for (let i = start; i < Math.min(total, start + size); i++) indices.push(i);
    const copied = await outDoc.copyPages(src, indices);
    copied.forEach((p) => outDoc.addPage(p));
    const saved = await outDoc.save();
    entries.push({
      name: `${safeBase}_part_${String(partNum).padStart(2, '0')}.pdf`,
      data: saved,
    });
    partNum++;
  }

  return {
    blob: buildZipBlob(entries, 'application/zip'),
    fileName: `${safeBase}-split-pages.zip`,
    count: entries.length,
  };
}

export async function extractPdfPages(bytes: Uint8Array, pageNumbersOneBased: number[]): Promise<Blob> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const total = src.getPageCount();
  const validIndices = pageNumbersOneBased
    .filter((n) => n >= 1 && n <= total)
    .map((n) => n - 1);
  if (validIndices.length === 0) {
    throw new Error('Select at least one page to extract.');
  }
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, validIndices);
  copied.forEach((p) => out.addPage(p));
  return new Blob([(await out.save()) as BlobPart], { type: 'application/pdf' });
}

export async function removePdfPages(bytes: Uint8Array, removeOneBased: number[]): Promise<Blob> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const total = src.getPageCount();
  const removeSet = new Set(removeOneBased);
  const keepIndices: number[] = [];
  for (let i = 1; i <= total; i++) {
    if (!removeSet.has(i)) keepIndices.push(i - 1);
  }
  if (keepIndices.length === 0) {
    throw new Error('Cannot remove all pages from a PDF.');
  }
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, keepIndices);
  copied.forEach((p) => out.addPage(p));
  return new Blob([(await out.save()) as BlobPart], { type: 'application/pdf' });
}

export async function rotatePdfPages(
  bytes: Uint8Array,
  angleDelta: 90 | 180 | 270,
  targetPageOneBased?: number[]
): Promise<Blob> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const pages = doc.getPages();
  const targetSet =
    targetPageOneBased && targetPageOneBased.length > 0 ? new Set(targetPageOneBased) : null;
  pages.forEach((page, idx) => {
    if (targetSet && !targetSet.has(idx + 1)) return;
    const current = page.getRotation().angle;
    page.setRotation(degrees((current + angleDelta) % 360));
  });
  return new Blob([(await doc.save()) as BlobPart], { type: 'application/pdf' });
}

export async function organizePdfBySlots(
  bytes: Uint8Array,
  slots: OrganizePageSlot[]
): Promise<Blob> {
  if (slots.length === 0) throw new Error('Keep at least one page in the document.');
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const out = await PDFDocument.create();
  const refSize = src.getPage(0)?.getSize() || { width: 595.28, height: 841.89 };

  for (const slot of slots) {
    if (slot.isBlank || slot.sourcePageIndex < 0) {
      const blank = out.addPage([refSize.width, refSize.height]);
      if (slot.rotation) blank.setRotation(degrees(slot.rotation));
    } else if (slot.sourcePageIndex < src.getPageCount()) {
      const [copied] = await out.copyPages(src, [slot.sourcePageIndex]);
      if (slot.rotation) {
        copied.setRotation(degrees((copied.getRotation().angle + slot.rotation) % 360));
      }
      out.addPage(copied);
    }
  }
  return new Blob([(await out.save()) as BlobPart], { type: 'application/pdf' });
}

// ============================================================================
// 2. OPTIMIZE TOOLS: COMPRESS, GRAYSCALE, PDF/A, REPAIR, SCAN, OCR
// ============================================================================

export async function compressPdf(
  bytes: Uint8Array,
  level: 'low' | 'recommended' | 'extreme',
  onProgress?: (current: number, total: number) => void
): Promise<Blob> {
  if (level === 'low') {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const out = await doc.save({ useObjectStreams: true, addDefaultPage: false });
    if (out.byteLength >= bytes.byteLength) {
      return new Blob([bytes as BlobPart], { type: 'application/pdf' });
    }
    return new Blob([out as BlobPart], { type: 'application/pdf' });
  }

  // Re-render and pack optimized JPEG streams via pdfjs-dist + jsPDF for real byte reduction
  const dpiScale = level === 'extreme' ? 1.1 : 1.5;
  const jpegQuality = level === 'extreme' ? 0.5 : 0.72;
  const pdf = await getCachedPdfDocument(bytes);
  let outDoc: jsPDF | null = null;

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const baseVp = page.getViewport({ scale: 1 });
    const renderVp = page.getViewport({ scale: dpiScale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(renderVp.width));
    canvas.height = Math.max(1, Math.floor(renderVp.height));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: renderVp, canvas }).promise;

    const jpgData = canvas.toDataURL('image/jpeg', jpegQuality);
    releaseCanvas(canvas);
    const orient = baseVp.width >= baseVp.height ? 'l' : 'p';
    if (!outDoc) {
      outDoc = new jsPDF({
        orientation: orient,
        unit: 'pt',
        format: [baseVp.width, baseVp.height],
        compress: true,
      });
    } else {
      outDoc.addPage([baseVp.width, baseVp.height], orient);
    }
    outDoc.addImage(jpgData, 'JPEG', 0, 0, baseVp.width, baseVp.height, undefined, 'FAST');
    onProgress?.(i, pdf.numPages);
    await yieldToMain();
  }

  if (!outDoc) {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const saved = await doc.save({ useObjectStreams: true });
    return new Blob([
      (saved.byteLength < bytes.byteLength ? saved : bytes) as BlobPart,
    ], { type: 'application/pdf' });
  }
  const rasterBlob = outDoc.output('blob');
  if (rasterBlob.size >= bytes.byteLength) {
    // Fallback to lossless stream compression or keep original if already optimal
    try {
      const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const streamSaved = await doc.save({ useObjectStreams: true, addDefaultPage: false });
      if (streamSaved.byteLength < bytes.byteLength) {
        return new Blob([streamSaved as BlobPart], { type: 'application/pdf' });
      }
    } catch {
      // fall back to original bytes
    }
    return new Blob([bytes as BlobPart], { type: 'application/pdf' });
  }
  return rasterBlob;
}

export async function grayscalePdf(
  bytes: Uint8Array,
  onProgress?: (current: number, total: number) => void
): Promise<Blob> {
  const pdf = await getCachedPdfDocument(bytes);
  let outDoc: jsPDF | null = null;

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const baseVp = page.getViewport({ scale: 1 });
    const renderVp = page.getViewport({ scale: 1.65 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(renderVp.width));
    canvas.height = Math.max(1, Math.floor(renderVp.height));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: renderVp, canvas }).promise;

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imgData.data;
    for (let p = 0; p < d.length; p += 4) {
      const lum = Math.round(0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]);
      d[p] = lum;
      d[p + 1] = lum;
      d[p + 2] = lum;
    }
    ctx.putImageData(imgData, 0, 0);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    releaseCanvas(canvas);
    const orient = baseVp.width >= baseVp.height ? 'l' : 'p';
    if (!outDoc) {
      outDoc = new jsPDF({
        orientation: orient,
        unit: 'pt',
        format: [baseVp.width, baseVp.height],
        compress: true,
      });
    } else {
      outDoc.addPage([baseVp.width, baseVp.height], orient);
    }
    outDoc.addImage(dataUrl, 'JPEG', 0, 0, baseVp.width, baseVp.height, undefined, 'FAST');
    onProgress?.(i, pdf.numPages);
    await yieldToMain();
  }

  if (!outDoc) throw new Error('Unable to convert PDF to grayscale.');
  return outDoc.output('blob');
}

export async function convertToPdfA(bytes: Uint8Array, archiveTitle?: string): Promise<Blob> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const title = archiveTitle || doc.getTitle() || 'FikraLab PDF/A Archive';
  doc.setTitle(title);
  doc.setProducer('FikraLab PDF Studio (PDF/A-1b Standardizer)');
  doc.setCreator('FikraLab PDF Studio');
  doc.setModificationDate(new Date());

  // Embed XMP PDF/A-1b identification packet in Catalog Metadata
  const xmp = `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
    <rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/">
      <pdfaid:part>1</pdfaid:part>
      <pdfaid:conformance>B</pdfaid:conformance>
    </rdf:Description>
    <rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">
      <dc:title><rdf:Alt><rdf:li xml:lang="x-default">${title.replace(/[<>&]/g, '')}</rdf:li></rdf:Alt></dc:title>
    </rdf:Description>
  </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;

  const metadataStream = doc.context.stream(xmp, {
    Type: 'Metadata',
    Subtype: 'XML',
  });
  const metadataRef = doc.context.register(metadataStream);
  doc.catalog.set(PDFName.of('Metadata'), metadataRef);
  doc.catalog.set(PDFName.of('Lang'), PDFString.of('en-US'));

  const out = await doc.save({ useObjectStreams: false });
  return new Blob([out as BlobPart], { type: 'application/pdf' });
}

export async function repairPdf(
  bytes: Uint8Array,
  onProgress?: (current: number, total: number) => void
): Promise<{ blob: Blob; report: string }> {
  try {
    const src = await PDFDocument.load(bytes, {
      ignoreEncryption: true,
      throwOnInvalidObject: false,
      updateMetadata: true,
    });
    const rebuilt = await PDFDocument.create();
    const copied = await rebuilt.copyPages(src, src.getPageIndices());
    copied.forEach((p) => rebuilt.addPage(p));
    rebuilt.setProducer('FikraLab PDF Repair');
    const out = await rebuilt.save({ useObjectStreams: false });
    return {
      blob: new Blob([out as BlobPart], { type: 'application/pdf' }),
      report: `Recovered ${copied.length} page(s) and rebuilt cross-reference table cleanly.`,
    };
  } catch {
    // Deep salvage via pdf.js page-by-page raster recovery
    const pdf = await pdfjsLib.getDocument({ data: bytes.slice(), stopAtErrors: false }).promise;
    let outDoc: jsPDF | null = null;
    let recovered = 0;
    for (let i = 1; i <= pdf.numPages; i++) {
      try {
        const page = await pdf.getPage(i);
        const vp = page.getViewport({ scale: 1.6 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(vp.width));
        canvas.height = Math.max(1, Math.floor(vp.height));
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
        const baseVp = page.getViewport({ scale: 1 });
        const orient = baseVp.width >= baseVp.height ? 'l' : 'p';
        if (!outDoc) {
          outDoc = new jsPDF({
            orientation: orient,
            unit: 'pt',
            format: [baseVp.width, baseVp.height],
          });
        } else {
          outDoc.addPage([baseVp.width, baseVp.height], orient);
        }
        outDoc.addImage(canvas.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, baseVp.width, baseVp.height);
        releaseCanvas(canvas);
        recovered++;
      } catch {
        // skip corrupted page
      }
      onProgress?.(i, pdf.numPages);
      await yieldToMain();
    }
    await pdf.cleanup();
    if (!outDoc || recovered === 0) {
      throw new Error('This file is too severely damaged to recover.');
    }
    return {
      blob: outDoc.output('blob'),
      report: `Salvaged ${recovered} readable page(s) using deep page-stream reconstruction.`,
    };
  }
}

export async function buildSearchableOcrPdf(
  origBytes: Uint8Array,
  pageTexts: Array<{ pageIndex: number; text: string }>
): Promise<Blob> {
  const doc = await PDFDocument.load(origBytes, { ignoreEncryption: true });
  const font = await getCachedHelveticaFont(doc);
  const pages = doc.getPages();
  const fullSummaryText: string[] = [];

  for (const item of pageTexts) {
    const page = pages[item.pageIndex];
    const raw = item.text.trim();
    if (!page || !raw) continue;
    fullSummaryText.push(raw);
    const { width, height } = page.getSize();
    // Preserve WinAnsi (Latin + Western European accents like é, ñ, ç) for searchable text layer
    const cleanWinAnsi = raw.replace(/[^\x20-\xFF\n]/g, ' ').trim();
    if (cleanWinAnsi) {
      const lines = cleanWinAnsi.split(/\r?\n/).slice(0, 60);
      const stepY = Math.max(10, (height - 60) / Math.max(1, lines.length));
      lines.forEach((line, idx) => {
        const trimmed = line.slice(0, 140).trim();
        if (!trimmed) return;
        page.drawText(trimmed, {
          x: 30,
          y: Math.max(20, height - 40 - idx * stepY),
          size: 9,
          font,
          color: rgb(0, 0, 0),
          opacity: 0.01,
          maxWidth: Math.max(100, width - 60),
        });
      });
    }
  }

  if (fullSummaryText.length > 0) {
    const joined = fullSummaryText.join(' ').slice(0, 1200);
    doc.setSubject(joined);
  }

  return new Blob([(await doc.save()) as BlobPart], { type: 'application/pdf' });
}

// ============================================================================
// 3. EDIT TOOLS: WATERMARK, PAGE NUMBERS, HEADER/FOOTER, CROP, EDIT & COMPARE
// ============================================================================

export async function stampPdfWatermark(
  bytes: Uint8Array,
  opts: {
    mode: 'text' | 'image';
    text: string;
    imageBytes?: Uint8Array;
    imageMime?: string;
    opacity: number; // 0.1..1
    rotationDeg: number;
    fontSize: number;
    colorHex: string;
    position: 'center' | 'tile' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  }
): Promise<Blob> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const pages = doc.getPages();

  let embeddedImg: Awaited<ReturnType<PDFDocument['embedPng']>> | null = null;
  if (opts.mode === 'image' && opts.imageBytes) {
    embeddedImg = opts.imageMime?.includes('png')
      ? await doc.embedPng(opts.imageBytes)
      : await doc.embedJpg(opts.imageBytes);
  }

  for (const page of pages) {
    const { width, height } = page.getSize();
    if (opts.mode === 'image' && embeddedImg) {
      const targetW = Math.min(width * 0.42, embeddedImg.width);
      const targetH = targetW * (embeddedImg.height / embeddedImg.width);
      const positions: Array<[number, number]> =
        opts.position === 'tile'
          ? [
              [width * 0.12, height * 0.68],
              [width * 0.56, height * 0.68],
              [width * 0.12, height * 0.24],
              [width * 0.56, height * 0.24],
            ]
          : opts.position === 'top-left'
            ? [[36, height - targetH - 36]]
            : opts.position === 'top-right'
              ? [[width - targetW - 36, height - targetH - 36]]
              : opts.position === 'bottom-left'
                ? [[36, 36]]
                : opts.position === 'bottom-right'
                  ? [[width - targetW - 36, 36]]
                  : [[(width - targetW) / 2, (height - targetH) / 2]];

      for (const [x, y] of positions) {
        page.drawImage(embeddedImg, {
          x,
          y,
          width: targetW,
          height: targetH,
          opacity: opts.opacity,
          rotate: degrees(opts.rotationDeg),
        });
      }
    } else if (opts.text.trim()) {
      const coords: Array<[number, number]> =
        opts.position === 'tile'
          ? [
              [width * 0.14, height * 0.72],
              [width * 0.55, height * 0.72],
              [width * 0.14, height * 0.42],
              [width * 0.55, height * 0.42],
              [width * 0.14, height * 0.14],
              [width * 0.55, height * 0.14],
            ]
          : opts.position === 'top-left'
            ? [[42, height - opts.fontSize - 36]]
            : opts.position === 'top-right'
              ? [[Math.max(42, width - opts.text.length * opts.fontSize * 0.55 - 42), height - opts.fontSize - 36]]
              : opts.position === 'bottom-left'
                ? [[42, 42]]
                : opts.position === 'bottom-right'
                  ? [[Math.max(42, width - opts.text.length * opts.fontSize * 0.55 - 42), 42]]
                  : [[Math.max(36, width * 0.5 - opts.text.length * opts.fontSize * 0.24), height * 0.5]];

      for (const [x, y] of coords) {
        await drawTextSmart(doc, page, opts.text, {
          x,
          y,
          size: opts.fontSize,
          colorHex: opts.colorHex,
          opacity: opts.opacity,
          rotateDeg: opts.rotationDeg,
        });
      }
    }
  }

  return new Blob([(await doc.save()) as BlobPart], { type: 'application/pdf' });
}

export async function addPdfPageNumbers(
  bytes: Uint8Array,
  opts: {
    position: 'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-center' | 'top-right';
    startFrom: number;
    format: 'number' | 'page-of' | 'dash';
    fontSize: number;
    colorHex: string;
    skipFirstPage?: boolean;
  }
): Promise<Blob> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const pages = doc.getPages();
  const total = pages.length;

  for (let i = 0; i < total; i++) {
    if (opts.skipFirstPage && i === 0) continue;
    const page = pages[i];
    const { width, height } = page.getSize();
    const num = opts.startFrom + i;
    const label =
      opts.format === 'page-of'
        ? `Page ${num} of ${opts.startFrom + total - 1}`
        : opts.format === 'dash'
          ? `- ${num} -`
          : `${num}`;

    const estW = label.length * opts.fontSize * 0.52;
    const x = opts.position.includes('left')
      ? 36
      : opts.position.includes('right')
        ? Math.max(36, width - estW - 36)
        : Math.max(36, (width - estW) / 2);
    const y = opts.position.startsWith('top') ? height - 32 : 24;

    await drawTextSmart(doc, page, label, {
      x,
      y,
      size: opts.fontSize,
      colorHex: opts.colorHex,
    });
  }

  return new Blob([(await doc.save()) as BlobPart], { type: 'application/pdf' });
}

export async function addPdfHeaderFooter(
  bytes: Uint8Array,
  opts: {
    headerLeft: string;
    headerRight: string;
    footerLeft: string;
    footerRight: string;
    fontSize: number;
    colorHex: string;
  }
): Promise<Blob> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const pages = doc.getPages();
  const total = pages.length;

  for (let i = 0; i < total; i++) {
    const page = pages[i];
    const { width, height } = page.getSize();
    const replaceVars = (txt: string) =>
      txt.replace(/\{page\}/gi, String(i + 1)).replace(/\{total\}/gi, String(total));

    const hl = replaceVars(opts.headerLeft);
    const hr = replaceVars(opts.headerRight);
    const fl = replaceVars(opts.footerLeft);
    const fr = replaceVars(opts.footerRight);

    if (hl) {
      await drawTextSmart(doc, page, hl, {
        x: 36,
        y: height - 28,
        size: opts.fontSize,
        colorHex: opts.colorHex,
      });
    }
    if (hr) {
      const x = Math.max(36, width - hr.length * opts.fontSize * 0.52 - 36);
      await drawTextSmart(doc, page, hr, {
        x,
        y: height - 28,
        size: opts.fontSize,
        colorHex: opts.colorHex,
      });
    }
    if (fl) {
      await drawTextSmart(doc, page, fl, {
        x: 36,
        y: 22,
        size: opts.fontSize,
        colorHex: opts.colorHex,
      });
    }
    if (fr) {
      const x = Math.max(36, width - fr.length * opts.fontSize * 0.52 - 36);
      await drawTextSmart(doc, page, fr, {
        x,
        y: 22,
        size: opts.fontSize,
        colorHex: opts.colorHex,
      });
    }
  }

  return new Blob([(await doc.save()) as BlobPart], { type: 'application/pdf' });
}

export async function cropPdfPages(
  bytes: Uint8Array,
  cropRectNorm: { x: number; y: number; w: number; h: number }, // top-left normalized 0..1
  applyToAll: boolean,
  targetPageIndex: number
): Promise<Blob> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const pages = doc.getPages();

  pages.forEach((page, idx) => {
    if (!applyToAll && idx !== targetPageIndex) return;
    const { width, height } = page.getSize();
    const cx = Math.max(0, Math.min(width - 20, cropRectNorm.x * width));
    const cw = Math.max(20, Math.min(width - cx, cropRectNorm.w * width));
    const ch = Math.max(20, Math.min(height, cropRectNorm.h * height));
    // PDF origin is bottom-left
    const cy = Math.max(0, height - (cropRectNorm.y * height + ch));
    page.setCropBox(cx, cy, cw, ch);
    page.setMediaBox(cx, cy, cw, ch);
  });

  return new Blob([(await doc.save()) as BlobPart], { type: 'application/pdf' });
}

export async function applyPdfAnnotationsAndSignatures(
  bytes: Uint8Array,
  annotations: PdfAnnotationItem[]
): Promise<Blob> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const pages = doc.getPages();

  for (const item of annotations) {
    const page = pages[item.pageIndex];
    if (!page) continue;
    const { width, height } = page.getSize();

    if (item.kind === 'text' && item.text) {
      const px = item.x * width;
      const py = height - item.y * height - (item.fontSize || 14);
      await drawTextSmart(doc, page, item.text, {
        x: Math.max(8, px),
        y: Math.max(8, py),
        size: item.fontSize || 14,
        colorHex: item.color || '#0F172A',
        opacity: item.opacity ?? 1,
      });
    } else if (item.kind === 'rect') {
      const rw = (item.w || 0.2) * width;
      const rh = (item.h || 0.08) * height;
      const rx = item.x * width;
      const ry = height - item.y * height - rh;
      const [r, g, b] = hexToRgbTuple(item.color || '#F59E0B');
      page.drawRectangle({
        x: rx,
        y: ry,
        width: rw,
        height: rh,
        color: rgb(r, g, b),
        opacity: item.opacity ?? 0.35,
      });
    } else if (item.kind === 'stroke' && item.points && item.points.length > 1) {
      const [r, g, b] = hexToRgbTuple(item.color || '#2563EB');
      for (let i = 1; i < item.points.length; i++) {
        const p1 = item.points[i - 1];
        const p2 = item.points[i];
        page.drawLine({
          start: { x: p1.x * width, y: height - p1.y * height },
          end: { x: p2.x * width, y: height - p2.y * height },
          thickness: Math.max(1.5, (item.fontSize || 3) * 0.7),
          color: rgb(r, g, b),
          opacity: item.opacity ?? 1,
        });
      }
    } else if (item.kind === 'image' && item.imageDataUrl) {
      const base64 = item.imageDataUrl.split(',')[1];
      if (!base64) continue;
      const bin = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const embedded = item.imageDataUrl.includes('image/png')
        ? await doc.embedPng(bin)
        : await doc.embedJpg(bin);
      const iw = (item.w || 0.26) * width;
      const ih = item.h ? item.h * height : iw * (embedded.height / embedded.width);
      const ix = item.x * width;
      const iy = height - item.y * height - ih;
      page.drawImage(embedded, {
        x: ix,
        y: iy,
        width: iw,
        height: ih,
        opacity: item.opacity ?? 1,
      });
    }
  }

  return new Blob([(await doc.save()) as BlobPart], { type: 'application/pdf' });
}

// ============================================================================
// 4. SECURITY TOOLS: REDACT (PERMANENT), PROTECT, UNLOCK, FLATTEN, FORMS, METADATA
// ============================================================================

export async function redactPdfPermanently(
  bytes: Uint8Array,
  boxes: PdfRedactionBox[],
  onProgress?: (current: number, total: number) => void
): Promise<Blob> {
  if (boxes.length === 0) throw new Error('Draw at least one redaction box to apply.');
  const boxesByPage = new Map<number, PdfRedactionBox[]>();
  boxes.forEach((b) => {
    const arr = boxesByPage.get(b.pageIndex) || [];
    arr.push(b);
    boxesByPage.set(b.pageIndex, arr);
  });

  // Render affected pages to flattened pixels with solid burn bars so underlying text is permanently gone
  const pdf = await getCachedPdfDocument(bytes);
  let outDoc: jsPDF | null = null;

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const baseVp = page.getViewport({ scale: 1 });
    const renderVp = page.getViewport({ scale: 1.8 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(renderVp.width));
    canvas.height = Math.max(1, Math.floor(renderVp.height));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: renderVp, canvas }).promise;

    const pageBoxes = boxesByPage.get(i - 1) || [];
    for (const box of pageBoxes) {
      ctx.fillStyle = box.color || '#000000';
      ctx.fillRect(
        box.x * canvas.width,
        box.y * canvas.height,
        box.w * canvas.width,
        box.h * canvas.height
      );
    }

    const jpgData = canvas.toDataURL('image/jpeg', 0.92);
    releaseCanvas(canvas);
    const orient = baseVp.width >= baseVp.height ? 'l' : 'p';
    if (!outDoc) {
      outDoc = new jsPDF({
        orientation: orient,
        unit: 'pt',
        format: [baseVp.width, baseVp.height],
        compress: true,
      });
    } else {
      outDoc.addPage([baseVp.width, baseVp.height], orient);
    }
    outDoc.addImage(jpgData, 'JPEG', 0, 0, baseVp.width, baseVp.height);
    onProgress?.(i, pdf.numPages);
    await yieldToMain();
  }

  if (!outDoc) throw new Error('Redaction failed.');
  return outDoc.output('blob');
}

export async function protectPdfWithPassword(
  bytes: Uint8Array,
  userPassword: string,
  ownerPassword: string,
  allowPrinting: boolean,
  allowCopy: boolean,
  onProgress?: (current: number, total: number) => void
): Promise<Blob> {
  if (!userPassword.trim()) {
    throw new Error('Enter a password to encrypt this PDF.');
  }
  const pdf = await getCachedPdfDocument(bytes);
  const userPermissions: Array<'print' | 'modify' | 'copy' | 'annot-forms'> = [];
  if (allowPrinting) userPermissions.push('print');
  if (allowCopy) userPermissions.push('copy');

  let outDoc: jsPDF | null = null;
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const baseVp = page.getViewport({ scale: 1 });
    const renderVp = page.getViewport({ scale: 1.75 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(renderVp.width));
    canvas.height = Math.max(1, Math.floor(renderVp.height));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: renderVp, canvas }).promise;

    const jpgData = canvas.toDataURL('image/jpeg', 0.9);
    releaseCanvas(canvas);
    const orient = baseVp.width >= baseVp.height ? 'l' : 'p';
    if (!outDoc) {
      outDoc = new jsPDF({
        orientation: orient,
        unit: 'pt',
        format: [baseVp.width, baseVp.height],
        compress: true,
        encryption: {
          userPassword: userPassword.trim(),
          ownerPassword: (ownerPassword || userPassword).trim(),
          userPermissions,
        },
      });
    } else {
      outDoc.addPage([baseVp.width, baseVp.height], orient);
    }
    outDoc.addImage(jpgData, 'JPEG', 0, 0, baseVp.width, baseVp.height);
    onProgress?.(i, pdf.numPages);
    await yieldToMain();
  }

  if (!outDoc) throw new Error('Unable to encrypt PDF.');
  return outDoc.output('blob');
}

export async function unlockPdfWithPassword(
  bytes: Uint8Array,
  password: string,
  onProgress?: (current: number, total: number) => void
): Promise<Blob> {
  // First try stripping owner restrictions directly via pdf-lib
  try {
    const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
    if (!src.isEncrypted) {
      return new Blob([(await src.save()) as BlobPart], { type: 'application/pdf' });
    }
  } catch {
    // password-locked user stream requires pdf.js password decryption
  }

  const pdf = await getCachedPdfDocument(bytes, password || undefined);
  let outDoc: jsPDF | null = null;

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const baseVp = page.getViewport({ scale: 1 });
    const renderVp = page.getViewport({ scale: 1.85 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(renderVp.width));
    canvas.height = Math.max(1, Math.floor(renderVp.height));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: renderVp, canvas }).promise;

    const jpgData = canvas.toDataURL('image/jpeg', 0.92);
    releaseCanvas(canvas);
    const orient = baseVp.width >= baseVp.height ? 'l' : 'p';
    if (!outDoc) {
      outDoc = new jsPDF({
        orientation: orient,
        unit: 'pt',
        format: [baseVp.width, baseVp.height],
        compress: true,
      });
    } else {
      outDoc.addPage([baseVp.width, baseVp.height], orient);
    }
    outDoc.addImage(jpgData, 'JPEG', 0, 0, baseVp.width, baseVp.height);
    onProgress?.(i, pdf.numPages);
    await yieldToMain();
  }

  if (!outDoc) throw new Error('Unable to unlock PDF.');
  return outDoc.output('blob');
}

export async function flattenPdfDocument(bytes: Uint8Array): Promise<Blob> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  try {
    const form = doc.getForm();
    if (form.getFields().length > 0) {
      form.flatten();
    }
  } catch {
    // ignore if no AcroForm
  }
  return new Blob([(await doc.save()) as BlobPart], { type: 'application/pdf' });
}

export async function inspectPdfForms(bytes: Uint8Array): Promise<PdfFormFieldSpec[]> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const form = doc.getForm();
  return form.getFields().map((field) => {
    const name = field.getName();
    const ctor = field.constructor.name;
    if (ctor.includes('Text')) {
      const tf = form.getTextField(name);
      return { name, type: 'text', value: tf.getText() || '', readOnly: tf.isReadOnly() };
    }
    if (ctor.includes('CheckBox')) {
      const cb = form.getCheckBox(name);
      return { name, type: 'checkbox', value: cb.isChecked() ? 'true' : 'false', checked: cb.isChecked() };
    }
    if (ctor.includes('Dropdown')) {
      const dd = form.getDropdown(name);
      return {
        name,
        type: 'dropdown',
        value: dd.getSelected()[0] || '',
        options: dd.getOptions(),
      };
    }
    return { name, type: 'other', value: '' };
  });
}

export async function applyPdfFormChanges(
  bytes: Uint8Array,
  updates: PdfFormFieldSpec[],
  newFields: PdfNewFormField[],
  flattenOnSave: boolean
): Promise<Blob> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const form = doc.getForm();
  const pages = doc.getPages();

  for (const item of updates) {
    try {
      if (item.type === 'text') {
        form.getTextField(item.name).setText(item.value);
      } else if (item.type === 'checkbox') {
        const cb = form.getCheckBox(item.name);
        if (item.checked) cb.check();
        else cb.uncheck();
      } else if (item.type === 'dropdown' && item.value) {
        form.getDropdown(item.name).select(item.value);
      }
    } catch {
      // skip mismatched field
    }
  }

  for (const nf of newFields) {
    const page = pages[nf.pageIndex];
    if (!page) continue;
    const { width, height } = page.getSize();
    const fx = nf.x * width;
    const fw = Math.max(24, nf.w * width);
    const fh = Math.max(18, nf.h * height);
    const fy = Math.max(10, height - nf.y * height - fh);
    const safeName = nf.name.trim() || `field_${nf.id.slice(0, 6)}`;

    if (nf.type === 'checkbox') {
      const cb = form.createCheckBox(safeName);
      cb.addToPage(page, { x: fx, y: fy, width: Math.min(24, fw), height: Math.min(24, fh) });
    } else if (nf.type === 'dropdown') {
      const dd = form.createDropdown(safeName);
      dd.addOptions(nf.options && nf.options.length > 0 ? nf.options : ['Option A', 'Option B']);
      if (nf.defaultValue) dd.select(nf.defaultValue);
      dd.addToPage(page, { x: fx, y: fy, width: fw, height: fh });
    } else {
      const tf = form.createTextField(safeName);
      if (nf.defaultValue) tf.setText(nf.defaultValue);
      tf.addToPage(page, { x: fx, y: fy, width: fw, height: fh });
    }
  }

  if (flattenOnSave && form.getFields().length > 0) {
    form.flatten();
  }
  return new Blob([(await doc.save()) as BlobPart], { type: 'application/pdf' });
}

export async function readPdfMetadata(bytes: Uint8Array): Promise<PdfMetadataInfo> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  return {
    title: doc.getTitle() || '',
    author: doc.getAuthor() || '',
    subject: doc.getSubject() || '',
    keywords: doc.getKeywords() || '',
    creator: doc.getCreator() || '',
    producer: doc.getProducer() || '',
    pageCount: doc.getPageCount(),
    fileSizeBytes: bytes.byteLength,
  };
}

export async function updateOrStripPdfMetadata(
  bytes: Uint8Array,
  info: Partial<PdfMetadataInfo>,
  stripAll: boolean
): Promise<Blob> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: !stripAll });
  if (stripAll) {
    doc.setTitle('');
    doc.setAuthor('');
    doc.setSubject('');
    doc.setKeywords([]);
    doc.setCreator('');
    doc.setProducer('');
  } else {
    if (info.title !== undefined) doc.setTitle(info.title);
    if (info.author !== undefined) doc.setAuthor(info.author);
    if (info.subject !== undefined) doc.setSubject(info.subject);
    if (info.keywords !== undefined) {
      doc.setKeywords(
        info.keywords
          .split(',')
          .map((k) => k.trim())
          .filter(Boolean)
      );
    }
    if (info.creator !== undefined) doc.setCreator(info.creator);
    if (info.producer !== undefined) doc.setProducer(info.producer);
  }
  return new Blob([(await doc.save()) as BlobPart], { type: 'application/pdf' });
}

// ============================================================================
// 5. CONVERSION TOOLS: PDF <-> IMAGES, HTML, WORD, EXCEL, PPTX, MARKDOWN
// ============================================================================

export async function pdfToImagesZipOrSingle(
  bytes: Uint8Array,
  baseName: string,
  format: 'jpg' | 'png' | 'webp',
  scale = 1.8,
  onProgress?: (current: number, total: number) => void
): Promise<{ blob: Blob; fileName: string; count: number; previewDataUrls: string[] }> {
  const pdf = await getCachedPdfDocument(bytes);
  const safeBase = stripPdfExtension(baseName) || 'page';
  const mime = format === 'png' ? 'image/png' : format === 'webp' ? 'image/webp' : 'image/jpeg';
  const entries: Array<{ name: string; data: Uint8Array }> = [];
  const previewDataUrls: string[] = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const vp = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(vp.width));
    canvas.height = Math.max(1, Math.floor(vp.height));
    const ctx = canvas.getContext('2d')!;
    if (format === 'jpg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
    const blob = await new Promise<Blob>((resolve) =>
      canvas.toBlob((b) => resolve(b ?? new Blob()), mime, 0.92)
    );
    const data = new Uint8Array(await blob.arrayBuffer());
    entries.push({
      name: `${safeBase}_page_${String(i).padStart(2, '0')}.${format}`,
      data,
    });
    if (previewDataUrls.length < 6) {
      previewDataUrls.push(canvas.toDataURL(mime, 0.8));
    }
    releaseCanvas(canvas);
    onProgress?.(i, pdf.numPages);
    await yieldToMain();
  }

  if (entries.length === 1) {
    return {
      blob: new Blob([entries[0].data as BlobPart], { type: mime }),
      fileName: entries[0].name,
      count: 1,
      previewDataUrls,
    };
  }
  return {
    blob: buildZipBlob(entries, 'application/zip'),
    fileName: `${safeBase}_images.zip`,
    count: entries.length,
    previewDataUrls,
  };
}

export async function imagesOrScansToPdf(
  files: Array<{ name: string; dataUrl: string }>,
  opts: {
    pageSize: 'a4' | 'letter' | 'fit';
    orientation: 'auto' | 'portrait' | 'landscape';
    marginPt: number;
    scanFilter?: 'original' | 'enhanced' | 'bw';
  },
  onProgress?: (current: number, total: number) => void
): Promise<Blob> {
  if (files.length === 0) throw new Error('Add at least one image or scan.');
  let doc: jsPDF | null = null;

  for (let idx = 0; idx < files.length; idx++) {
    const item = files[idx];
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Unable to read ${item.name}`));
      el.src = item.dataUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || 1200;
    canvas.height = img.naturalHeight || 1600;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    // Deterministic cross-browser pixel processing (works on iOS Safari WebKit as well as Chrome/Desktop)
    if (opts.scanFilter === 'enhanced' || opts.scanFilter === 'bw') {
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = imgData.data;
      if (opts.scanFilter === 'bw') {
        for (let p = 0; p < d.length; p += 4) {
          const lum = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
          const v = Math.max(0, Math.min(255, Math.round((lum - 128) * 1.48 + 136)));
          d[p] = v;
          d[p + 1] = v;
          d[p + 2] = v;
        }
      } else {
        for (let p = 0; p < d.length; p += 4) {
          d[p] = Math.max(0, Math.min(255, Math.round((d[p] - 128) * 1.22 + 134)));
          d[p + 1] = Math.max(0, Math.min(255, Math.round((d[p + 1] - 128) * 1.22 + 134)));
          d[p + 2] = Math.max(0, Math.min(255, Math.round((d[p + 2] - 128) * 1.22 + 134)));
        }
      }
      ctx.putImageData(imgData, 0, 0);
    }

    const encoded = canvas.toDataURL('image/jpeg', 0.92);
    const imgW = canvas.width * 0.75;
    const imgH = canvas.height * 0.75;
    releaseCanvas(canvas);

    let pageW = 595.28;
    let pageH = 841.89;
    if (opts.pageSize === 'letter') {
      pageW = 612;
      pageH = 792;
    } else if (opts.pageSize === 'fit') {
      pageW = imgW + opts.marginPt * 2;
      pageH = imgH + opts.marginPt * 2;
    }

    const isLand =
      opts.orientation === 'landscape' ||
      (opts.orientation === 'auto' && imgW > imgH);
    if (opts.pageSize !== 'fit' && isLand && pageH > pageW) {
      [pageW, pageH] = [pageH, pageW];
    } else if (opts.pageSize !== 'fit' && opts.orientation === 'portrait' && pageW > pageH) {
      [pageW, pageH] = [pageH, pageW];
    }

    const orient = pageW >= pageH ? 'l' : 'p';
    if (!doc) {
      doc = new jsPDF({ orientation: orient, unit: 'pt', format: [pageW, pageH], compress: true });
    } else {
      doc.addPage([pageW, pageH], orient);
    }

    const availW = Math.max(40, pageW - opts.marginPt * 2);
    const availH = Math.max(40, pageH - opts.marginPt * 2);
    const ratio = Math.min(availW / imgW, availH / imgH);
    const drawW = imgW * ratio;
    const drawH = imgH * ratio;
    const drawX = (pageW - drawW) / 2;
    const drawY = (pageH - drawH) / 2;
    doc.addImage(encoded, 'JPEG', drawX, drawY, drawW, drawH);
    onProgress?.(idx + 1, files.length);
    await yieldToMain();
  }

  if (!doc) throw new Error('Unable to create PDF.');
  return doc.output('blob');
}

export async function extractStructuredPdfPages(
  bytes: Uint8Array,
  password?: string
): Promise<Array<{ pageNumber: number; lines: Array<{ text: string; fontSize: number; x: number; y: number }>; plainText: string }>> {
  const pdf = await getCachedPdfDocument(bytes, password);
  const pagesOut: Array<{
    pageNumber: number;
    lines: Array<{ text: string; fontSize: number; x: number; y: number }>;
    plainText: string;
  }> = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    type RawItem = { str: string; x: number; y: number; h: number };
    const items: RawItem[] = [];

    for (const raw of content.items) {
      if (!('str' in raw) || typeof raw.str !== 'string') continue;
      const text = raw.str;
      if (!text.trim()) continue;
      const tr = Array.isArray(raw.transform) ? raw.transform : [1, 0, 0, 1, 0, 0];
      items.push({
        str: text,
        x: Number(tr[4]) || 0,
        y: Number(tr[5]) || 0,
        h: Math.abs(Number(tr[0]) || Number(tr[3]) || 11),
      });
    }

    // Group items by Y baseline (tolerance 4pt)
    items.sort((a, b) => (Math.abs(b.y - a.y) > 4 ? b.y - a.y : a.x - b.x));
    const lines: Array<{ text: string; fontSize: number; x: number; y: number }> = [];
    for (const item of items) {
      const prev = lines[lines.length - 1];
      if (prev && Math.abs(prev.y - item.y) <= 4) {
        prev.text = `${prev.text} ${item.str}`.replace(/\s+/g, ' ').trim();
        prev.fontSize = Math.max(prev.fontSize, item.h);
      } else {
        lines.push({
          text: item.str.trim(),
          fontSize: item.h,
          x: item.x,
          y: item.y,
        });
      }
    }

    pagesOut.push({
      pageNumber: i,
      lines,
      plainText: lines.map((l) => l.text).join('\n'),
    });
    if (i % 4 === 0) await yieldToMain();
  }

  return pagesOut;
}

export async function pdfToWordDocx(bytes: Uint8Array): Promise<Blob> {
  const pages = await extractStructuredPdfPages(bytes);
  const children: Paragraph[] = [];

  pages.forEach((p, pageIdx) => {
    if (pageIdx > 0) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
    }
    if (p.lines.length === 0) {
      children.push(new Paragraph({ children: [new TextRun({ text: '' })] }));
      return;
    }
    const avgSize =
      p.lines.reduce((sum, l) => sum + l.fontSize, 0) / Math.max(1, p.lines.length);

    // Group wrapped lines into coherent paragraphs
    const grouped: Array<{ text: string; isHeading: boolean; isBullet: boolean; y: number; x: number; fontSize: number }> = [];
    for (const line of p.lines) {
      const isHeading = line.fontSize >= avgSize * 1.32 && line.text.length < 140;
      const isBullet = /^([-•*]|\d+[.)])\s+/.test(line.text);
      const prev = grouped[grouped.length - 1];
      const yGap = prev ? Math.abs(prev.y - line.y) : 999;
      const canMerge =
        prev &&
        !isHeading &&
        !prev.isHeading &&
        !isBullet &&
        yGap <= Math.max(18, prev.fontSize * 1.85) &&
        Math.abs(prev.x - line.x) <= 30 &&
        prev.text.length < 480;

      if (canMerge) {
        prev.text = `${prev.text} ${line.text}`.replace(/\s+/g, ' ').trim();
        prev.y = line.y;
      } else {
        grouped.push({
          text: line.text,
          isHeading,
          isBullet,
          y: line.y,
          x: line.x,
          fontSize: line.fontSize,
        });
      }
    }

    for (const blk of grouped) {
      children.push(
        new Paragraph({
          heading: blk.isHeading ? HeadingLevel.HEADING_2 : undefined,
          spacing: { after: blk.isHeading ? 160 : blk.isBullet ? 75 : 110 },
          children: [
            new TextRun({
              text: blk.text,
              bold: blk.isHeading,
              size: blk.isHeading ? 28 : 22,
            }),
          ],
        })
      );
    }
  });

  const doc = new Document({
    sections: [{ children }],
  });
  return Packer.toBlob(doc);
}

export function pdfPagesToMarkdownText(
  pages: Array<{ pageNumber: number; lines: Array<{ text: string; fontSize: number }> }>
): string {
  const chunks: string[] = [];
  for (const p of pages) {
    if (pages.length > 1) chunks.push(`<!-- Page ${p.pageNumber} -->`);
    const avg = p.lines.reduce((s, l) => s + l.fontSize, 0) / Math.max(1, p.lines.length);
    for (const line of p.lines) {
      if (line.fontSize >= avg * 1.45 && line.text.length < 120) {
        chunks.push(`# ${line.text}`);
      } else if (line.fontSize >= avg * 1.25 && line.text.length < 120) {
        chunks.push(`## ${line.text}`);
      } else if (/^[-•*]\s+/.test(line.text)) {
        chunks.push(`- ${line.text.replace(/^[-•*]\s+/, '')}`);
      } else {
        chunks.push(line.text);
      }
    }
    chunks.push('');
  }
  return chunks.join('\n').trim();
}

async function extractPdfTableRows(bytes: Uint8Array): Promise<string[][]> {
  const pdf = await getCachedPdfDocument(bytes);
  const rows: string[][] = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    type CellItem = { str: string; x: number; y: number };
    const cells: CellItem[] = [];
    for (const raw of content.items) {
      if (!('str' in raw) || typeof raw.str !== 'string' || !raw.str.trim()) continue;
      const tr = Array.isArray(raw.transform) ? raw.transform : [1, 0, 0, 1, 0, 0];
      cells.push({ str: raw.str.trim(), x: Number(tr[4]) || 0, y: Number(tr[5]) || 0 });
    }
    cells.sort((a, b) => (Math.abs(b.y - a.y) > 4 ? b.y - a.y : a.x - b.x));

    let curY: number | null = null;
    let curRow: CellItem[] = [];
    const flushRow = () => {
      if (curRow.length === 0) return;
      curRow.sort((a, b) => a.x - b.x);
      const mergedCells: string[] = [];
      let lastX = -999;
      for (const c of curRow) {
        if (mergedCells.length > 0 && c.x - lastX < 18) {
          mergedCells[mergedCells.length - 1] += ` ${c.str}`;
        } else {
          mergedCells.push(c.str);
        }
        lastX = c.x + c.str.length * 4;
      }
      rows.push(mergedCells);
      curRow = [];
    };

    for (const cell of cells) {
      if (curY === null || Math.abs(curY - cell.y) <= 4.5) {
        curY = curY ?? cell.y;
        curRow.push(cell);
      } else {
        flushRow();
        curY = cell.y;
        curRow.push(cell);
      }
    }
    flushRow();
    if (i % 4 === 0) await yieldToMain();
  }

  return rows;
}

export async function extractPdfTablePreview(
  bytes: Uint8Array,
  maxRows = 25
): Promise<string[][]> {
  const rows = await extractPdfTableRows(bytes);
  return rows.slice(0, maxRows);
}

export async function pdfToExcelExport(
  bytes: Uint8Array,
  format: 'xlsx' | 'csv'
): Promise<Blob> {
  const rows = await extractPdfTableRows(bytes);
  if (rows.length === 0) rows.push(['No tabular text detected in this PDF']);

  if (format === 'csv') {
    const csv = rows
      .map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(','))
      .join('\n');
    return new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
  }

  // Build valid minimal .xlsx OOXML archive
  const escapeXml = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const colLetter = (idx: number) => {
    let n = idx + 1;
    let res = '';
    while (n > 0) {
      const rem = (n - 1) % 26;
      res = String.fromCharCode(65 + rem) + res;
      n = Math.floor((n - 1) / 26);
    }
    return res;
  };

  const sheetRowsXml = rows
    .map((r, rIdx) => {
      const cellsXml = r
        .map(
          (val, cIdx) =>
            `<c r="${colLetter(cIdx)}${rIdx + 1}" t="inlineStr"><is><t>${escapeXml(val)}</t></is></c>`
        )
        .join('');
      return `<row r="${rIdx + 1}">${cellsXml}</row>`;
    })
    .join('');

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="PDF Data" sheetId="1" r:id="rId1"/></sheets>
</workbook>`;
  const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>`;
  const sheet1 = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${sheetRowsXml}</sheetData>
</worksheet>`;

  const zipped = zipSync({
    '[Content_Types].xml': strToU8(contentTypes),
    '_rels/.rels': strToU8(rels),
    'xl/workbook.xml': strToU8(workbook),
    'xl/_rels/workbook.xml.rels': strToU8(wbRels),
    'xl/worksheets/sheet1.xml': strToU8(sheet1),
  });
  return new Blob([zipped as BlobPart], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

export async function pdfToPowerPointPptx(
  bytes: Uint8Array,
  onProgress?: (current: number, total: number) => void
): Promise<Blob> {
  const pdf = await getCachedPdfDocument(bytes);
  const files: Record<string, Uint8Array> = {};
  const slideOverrides: string[] = [];
  const presRels: string[] = [];
  const slideIdList: string[] = [];
  const totalSlides = Math.min(pdf.numPages, 40);

  for (let i = 1; i <= totalSlides; i++) {
    const page = await pdf.getPage(i);
    const vp = page.getViewport({ scale: 1.5 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(vp.width));
    canvas.height = Math.max(1, Math.floor(vp.height));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;

    const cw = canvas.width;
    const ch = canvas.height;
    const imgBlob = await new Promise<Blob>((r) => canvas.toBlob((b) => r(b ?? new Blob()), 'image/png'));
    releaseCanvas(canvas);
    files[`ppt/media/slide${i}.png`] = new Uint8Array(await imgBlob.arrayBuffer());

    const cx = 12192000;
    const cy = 6858000;
    const aspect = cw / Math.max(1, ch);
    const fitW = aspect > cx / cy ? cx : Math.round(cy * aspect);
    const fitH = aspect > cx / cy ? Math.round(cx / aspect) : cy;
    const offX = Math.round((cx - fitW) / 2);
    const offY = Math.round((cy - fitH) / 2);

    files[`ppt/slides/slide${i}.xml`] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree>
    <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
    <p:grpSpPr/>
    <p:pic>
      <p:nvPicPr><p:cNvPr id="2" name="Page ${i}"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr>
      <p:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>
      <p:spPr><a:xfrm><a:off x="${offX}" y="${offY}"/><a:ext cx="${fitW}" cy="${fitH}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>
    </p:pic>
  </p:spTree></p:cSld>
</p:sld>`);

    files[`ppt/slides/_rels/slide${i}.xml.rels`] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/slide${i}.png"/>
</Relationships>`);

    slideOverrides.push(
      `<Override PartName="/ppt/slides/slide${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`
    );
    presRels.push(
      `<Relationship Id="rId${i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i}.xml"/>`
    );
    slideIdList.push(`<p:sldId id="${255 + i}" r:id="rId${i}"/>`);
    onProgress?.(i, totalSlides);
    await yieldToMain();
  }

  files['[Content_Types].xml'] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  ${slideOverrides.join('')}
</Types>`);
  files['_rels/.rels'] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`);
  files['ppt/_rels/presentation.xml.rels'] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${presRels.join('')}</Relationships>`);
  files['ppt/presentation.xml'] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldIdLst>${slideIdList.join('')}</p:sldIdLst>
  <p:sldSz cx="12192000" cy="6858000"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`);

  const zipped = zipSync(files);
  return new Blob([zipped as BlobPart], {
    type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  });
}

export async function renderParagraphsToPdfBlob(
  blocks: Array<{ text: string; heading?: boolean; pageBreakBefore?: boolean }>,
  title: string,
  landscape = false
): Promise<Blob> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(title);
  const pageW = landscape ? 841.89 : 595.28;
  const pageH = landscape ? 595.28 : 841.89;
  const margin = 44;
  let page = pdfDoc.addPage([pageW, pageH]);
  let cursorY = pageH - margin;

  for (const blk of blocks) {
    if (blk.pageBreakBefore) {
      page = pdfDoc.addPage([pageW, pageH]);
      cursorY = pageH - margin;
    }
    const fontSize = blk.heading ? 15 : 10.5;
    const estLines = Math.max(1, Math.ceil((blk.text.length * fontSize * 0.52) / (pageW - margin * 2)));
    const blockH = estLines * fontSize * 1.42 + (blk.heading ? 10 : 6);
    if (cursorY - blockH < margin) {
      page = pdfDoc.addPage([pageW, pageH]);
      cursorY = pageH - margin;
    }
    await drawTextSmart(pdfDoc, page, blk.text, {
      x: margin,
      y: cursorY - fontSize,
      size: fontSize,
      colorHex: blk.heading ? '#0F172A' : '#334155',
      maxWidth: pageW - margin * 2,
    });
    cursorY -= blockH;
  }

  return new Blob([(await pdfDoc.save()) as BlobPart], { type: 'application/pdf' });
}

export async function wordDocxFileToPdf(file: File): Promise<Blob> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const lower = file.name.toLowerCase();
  const blocks: Array<{ text: string; heading?: boolean }> = [];

  if (lower.endsWith('.docx')) {
    const entries = unzipSync(bytes);
    const docXmlBytes = entries['word/document.xml'];
    if (!docXmlBytes) throw new Error('Invalid DOCX structure.');
    const xmlStr = strFromU8(docXmlBytes);
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlStr, 'application/xml');
    const body = xmlDoc.getElementsByTagName('w:body')[0];
    const children = body ? Array.from(body.children) : [];

    for (const node of children) {
      if (node.tagName === 'w:p') {
        const styleEl = node.getElementsByTagName('w:pStyle')[0];
        const styleVal = styleEl?.getAttribute('w:val') || '';
        const isHeading = /heading|title/i.test(styleVal);
        const runs = Array.from(node.getElementsByTagName('w:t'));
        const text = runs.map((r) => r.textContent || '').join('').trim();
        if (text) blocks.push({ text, heading: isHeading });
      } else if (node.tagName === 'w:tbl') {
        const rows = Array.from(node.getElementsByTagName('w:tr'));
        rows.forEach((tr, rowIdx) => {
          const cells = Array.from(tr.getElementsByTagName('w:tc')).map((tc) =>
            Array.from(tc.getElementsByTagName('w:t'))
              .map((t) => t.textContent || '')
              .join(' ')
              .replace(/\s+/g, ' ')
              .trim()
          );
          const rowText = cells.filter(Boolean).join('   |   ');
          if (rowText) blocks.push({ text: rowText, heading: rowIdx === 0 });
        });
      }
    }

    if (blocks.length === 0) {
      const paras = Array.from(xmlDoc.getElementsByTagName('w:p'));
      for (const p of paras) {
        const styleEl = p.getElementsByTagName('w:pStyle')[0];
        const styleVal = styleEl?.getAttribute('w:val') || '';
        const isHeading = /heading|title/i.test(styleVal);
        const runs = Array.from(p.getElementsByTagName('w:t'));
        const text = runs.map((r) => r.textContent || '').join('').trim();
        if (text) blocks.push({ text, heading: isHeading });
      }
    }
  } else {
    const txt = new TextDecoder().decode(bytes);
    txt.split(/\r?\n/).forEach((line) => {
      if (line.trim()) blocks.push({ text: line.trim() });
    });
  }

  if (blocks.length === 0) blocks.push({ text: file.name, heading: true });
  return renderParagraphsToPdfBlob(blocks, stripPdfExtension(file.name));
}

export async function powerPointFileToPdf(file: File): Promise<Blob> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const entries = unzipSync(bytes);
  const slideNames = Object.keys(entries)
    .filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k))
    .sort((a, b) => {
      const na = Number(a.match(/(\d+)/)?.[1] || 0);
      const nb = Number(b.match(/(\d+)/)?.[1] || 0);
      return na - nb;
    });

  if (slideNames.length === 0) throw new Error('No slides found inside PPTX archive.');

  const parser = new DOMParser();
  const blocks: Array<{ text: string; heading?: boolean; pageBreakBefore?: boolean }> = [];
  slideNames.forEach((name, idx) => {
    const xml = parser.parseFromString(strFromU8(entries[name]), 'application/xml');
    const paras = Array.from(xml.getElementsByTagName('a:p'));
    const texts = paras
      .map((p) =>
        Array.from(p.getElementsByTagName('a:t'))
          .map((t) => t.textContent || '')
          .join('')
          .trim()
      )
      .filter(Boolean);

    blocks.push({
      text: texts[0] || `Slide ${idx + 1}`,
      heading: true,
      pageBreakBefore: idx > 0,
    });
    texts.slice(1).forEach((t) => blocks.push({ text: t }));
  });

  return renderParagraphsToPdfBlob(blocks, stripPdfExtension(file.name), true);
}

function parseCsvLine(line: string, sep: string): string[] {
  if (sep === '\t') {
    return line.split('\t').map((cell) => cell.trim());
  }
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === sep && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

export async function excelFileToPdf(file: File): Promise<Blob> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const lower = file.name.toLowerCase();
  const rows: string[][] = [];

  if (lower.endsWith('.xlsx')) {
    const entries = unzipSync(bytes);
    const parser = new DOMParser();
    const sharedStrings: string[] = [];
    if (entries['xl/sharedStrings.xml']) {
      const ssXml = parser.parseFromString(strFromU8(entries['xl/sharedStrings.xml']), 'application/xml');
      Array.from(ssXml.getElementsByTagName('si')).forEach((si) => {
        const text = Array.from(si.getElementsByTagName('t'))
          .map((t) => t.textContent || '')
          .join('');
        sharedStrings.push(text);
      });
    }
    const sheetKey = Object.keys(entries).find((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k));
    if (!sheetKey) throw new Error('No worksheet found inside XLSX file.');
    const sheetXml = parser.parseFromString(strFromU8(entries[sheetKey]), 'application/xml');
    Array.from(sheetXml.getElementsByTagName('row')).forEach((rowEl) => {
      const rowVals: string[] = [];
      Array.from(rowEl.getElementsByTagName('c')).forEach((cEl) => {
        const t = cEl.getAttribute('t');
        if (t === 'inlineStr') {
          rowVals.push(cEl.getElementsByTagName('t')[0]?.textContent || '');
        } else {
          const v = cEl.getElementsByTagName('v')[0]?.textContent || '';
          rowVals.push(t === 's' ? sharedStrings[Number(v)] || '' : v);
        }
      });
      if (rowVals.some(Boolean)) rows.push(rowVals);
    });
  } else {
    const text = new TextDecoder().decode(bytes);
    const sep = lower.endsWith('.tsv') ? '\t' : ',';
    text.split(/\r?\n/).forEach((line) => {
      if (!line.trim()) return;
      rows.push(parseCsvLine(line, sep));
    });
  }

  const blocks = rows.map((r, idx) => ({
    text: r.join('   |   '),
    heading: idx === 0,
  }));
  if (blocks.length === 0) blocks.push({ text: file.name, heading: true });
  return renderParagraphsToPdfBlob(blocks, stripPdfExtension(file.name), true);
}

export function buildSanitizedHtmlSvgDataUrl(
  htmlSnippet: string,
  cssSnippet: string,
  pageSize: 'a4' | 'letter' = 'a4',
  orientation: 'portrait' | 'landscape' = 'portrait'
): { svgUrl: string; width: number; height: number } {
  const cleanedHtml = sanitizeHtmlMarkup(htmlSnippet);
  const parsed = new DOMParser().parseFromString(cleanedHtml, 'text/html');
  const serializer = new XMLSerializer();
  const safeHtml = Array.from(parsed.body.childNodes)
    .map((node) => serializer.serializeToString(node))
    .join('');
  const safeCss = sanitizeCssSnippet(cssSnippet)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;');

  const w = orientation === 'landscape' ? (pageSize === 'letter' ? 1056 : 1122) : pageSize === 'letter' ? 816 : 794;
  const h = orientation === 'landscape' ? (pageSize === 'letter' ? 816 : 794) : pageSize === 'letter' ? 1056 : 1122;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <foreignObject width="100%" height="100%">
      <div xmlns="http://www.w3.org/1999/xhtml" style="width:${w}px;height:${h}px;background:#ffffff;color:#0f172a;font-family:system-ui,-apple-system,sans-serif;overflow:hidden;">
        <style>${safeCss}</style>
        ${safeHtml}
      </div>
    </foreignObject>
  </svg>`;

  return {
    svgUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
    width: w,
    height: h,
  };
}

export async function htmlAndCssToPdfBlob(
  htmlSnippet: string,
  cssSnippet: string,
  pageSize: 'a4' | 'letter' = 'a4',
  orientation: 'portrait' | 'landscape' = 'portrait'
): Promise<Blob> {
  const { svgUrl, width: w, height: h } = buildSanitizedHtmlSvgDataUrl(
    htmlSnippet,
    cssSnippet,
    pageSize,
    orientation
  );

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('HTML contains external assets blocked from canvas SVG export. Simplify markup or paste clean HTML.'));
    el.src = svgUrl;
  });

  const canvas = document.createElement('canvas');
  canvas.width = w * 1.5;
  canvas.height = h * 1.5;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const doc = new jsPDF({
    orientation: orientation === 'landscape' ? 'l' : 'p',
    unit: 'pt',
    format: pageSize,
    compress: true,
  });
  const pdfW = doc.internal.pageSize.getWidth();
  const pdfH = doc.internal.pageSize.getHeight();
  doc.addImage(canvas.toDataURL('image/jpeg', 0.94), 'JPEG', 0, 0, pdfW, pdfH);
  releaseCanvas(canvas);
  return doc.output('blob');
}

export async function runPdfWorkflowPipeline(
  files: PdfInputFile[],
  steps: WorkflowStepAction[],
  opts: {
    watermarkText?: string;
    headerText?: string;
    footerText?: string;
    password?: string;
  }
): Promise<Blob> {
  if (files.length === 0) throw new Error('Upload at least one PDF to run workflow.');
  let currentBlob = files.length > 1 ? await mergePdfs(files) : new Blob([files[0].bytes as BlobPart], { type: 'application/pdf' });

  for (const step of steps) {
    const currentBytes = new Uint8Array(await currentBlob.arrayBuffer());
    if (step === 'rotate-90') {
      currentBlob = await rotatePdfPages(currentBytes, 90);
    } else if (step === 'rotate-180') {
      currentBlob = await rotatePdfPages(currentBytes, 180);
    } else if (step === 'page-numbers') {
      currentBlob = await addPdfPageNumbers(currentBytes, {
        position: 'bottom-center',
        startFrom: 1,
        format: 'page-of',
        fontSize: 10,
        colorHex: '#475569',
      });
    } else if (step === 'watermark') {
      currentBlob = await stampPdfWatermark(currentBytes, {
        mode: 'text',
        text: opts.watermarkText || 'FIKRALAB CONFIDENTIAL',
        opacity: 0.22,
        rotationDeg: 35,
        fontSize: 38,
        colorHex: '#2563EB',
        position: 'center',
      });
    } else if (step === 'header-footer') {
      currentBlob = await addPdfHeaderFooter(currentBytes, {
        headerLeft: opts.headerText || 'FikraLab Document',
        headerRight: new Date().toISOString().slice(0, 10),
        footerLeft: opts.footerText || 'Processed by FikraLab PDF Studio',
        footerRight: 'Page {page} / {total}',
        fontSize: 9.5,
        colorHex: '#64748B',
      });
    } else if (step === 'grayscale') {
      currentBlob = await grayscalePdf(currentBytes);
    } else if (step === 'compress') {
      currentBlob = await compressPdf(currentBytes, 'recommended');
    } else if (step === 'pdf-to-pdfa') {
      currentBlob = await convertToPdfA(currentBytes);
    } else if (step === 'flatten') {
      currentBlob = await flattenPdfDocument(currentBytes);
    } else if (step === 'strip-metadata') {
      currentBlob = await updateOrStripPdfMetadata(currentBytes, {}, true);
    } else if (step === 'protect') {
      currentBlob = await protectPdfWithPassword(
        currentBytes,
        opts.password || 'fikralab2026',
        opts.password || 'fikralab2026',
        true,
        false
      );
    }
  }

  return currentBlob;
}

export function buildExtractiveOfflineSummary(text: string): string {
  const sentences = text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!؟?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 25);

  if (sentences.length === 0) {
    return 'No extractable text layer was detected in this PDF. Try running OCR PDF first if this is a scanned document.';
  }

  const picked = sentences.slice(0, 6);
  return [
    '## Quick Offline Summary',
    '',
    picked[0],
    '',
    '### Key Extracted Statements',
    ...picked.slice(1).map((s) => `- ${s}`),
  ].join('\n');
}
