export type PdfCategory =
  | 'all'
  | 'workflows'
  | 'organize'
  | 'optimize'
  | 'convert'
  | 'edit'
  | 'security'
  | 'intelligence';

export type PdfToolId =
  | 'merge'
  | 'split'
  | 'compress'
  | 'pdf-to-word'
  | 'pdf-to-powerpoint'
  | 'pdf-to-excel'
  | 'word-to-pdf'
  | 'powerpoint-to-pdf'
  | 'excel-to-pdf'
  | 'edit-pdf'
  | 'pdf-to-jpg'
  | 'jpg-to-pdf'
  | 'sign-pdf'
  | 'watermark'
  | 'rotate'
  | 'html-to-pdf'
  | 'unlock-pdf'
  | 'protect-pdf'
  | 'organize'
  | 'pdf-to-pdfa'
  | 'repair'
  | 'page-numbers'
  | 'scan-to-pdf'
  | 'ocr-pdf'
  | 'compare-pdf'
  | 'redact-pdf'
  | 'crop-pdf'
  | 'pdf-forms'
  | 'ai-summarizer'
  | 'translate-pdf'
  | 'pdf-to-markdown'
  | 'extract-pages'
  | 'remove-pages'
  | 'flatten-pdf'
  | 'header-footer'
  | 'pdf-metadata'
  | 'grayscale-pdf'
  | 'workflow-builder';

export interface PdfToolMeta {
  id: PdfToolId;
  category: Exclude<PdfCategory, 'all'>;
  isNew?: boolean;
  accepts: 'pdf-multi' | 'pdf-single' | 'pdf-pair' | 'images' | 'word' | 'powerpoint' | 'excel' | 'html' | 'camera-or-images';
}

export const PDF_STUDIO_TOOLS: PdfToolMeta[] = [
  // Exact 31 tools from specification order
  { id: 'merge', category: 'organize', accepts: 'pdf-multi' },
  { id: 'split', category: 'organize', accepts: 'pdf-single' },
  { id: 'compress', category: 'optimize', accepts: 'pdf-single' },
  { id: 'pdf-to-word', category: 'convert', accepts: 'pdf-single' },
  { id: 'pdf-to-powerpoint', category: 'convert', accepts: 'pdf-single' },
  { id: 'pdf-to-excel', category: 'convert', accepts: 'pdf-single' },
  { id: 'word-to-pdf', category: 'convert', accepts: 'word' },
  { id: 'powerpoint-to-pdf', category: 'convert', accepts: 'powerpoint' },
  { id: 'excel-to-pdf', category: 'convert', accepts: 'excel' },
  { id: 'edit-pdf', category: 'edit', accepts: 'pdf-single' },
  { id: 'pdf-to-jpg', category: 'convert', accepts: 'pdf-single' },
  { id: 'jpg-to-pdf', category: 'convert', accepts: 'images' },
  { id: 'sign-pdf', category: 'security', accepts: 'pdf-single' },
  { id: 'watermark', category: 'edit', accepts: 'pdf-single' },
  { id: 'rotate', category: 'organize', accepts: 'pdf-single' },
  { id: 'html-to-pdf', category: 'convert', accepts: 'html' },
  { id: 'unlock-pdf', category: 'security', accepts: 'pdf-single' },
  { id: 'protect-pdf', category: 'security', accepts: 'pdf-single' },
  { id: 'organize', category: 'organize', accepts: 'pdf-single' },
  { id: 'pdf-to-pdfa', category: 'optimize', accepts: 'pdf-single' },
  { id: 'repair', category: 'optimize', accepts: 'pdf-single' },
  { id: 'page-numbers', category: 'edit', accepts: 'pdf-single' },
  { id: 'scan-to-pdf', category: 'optimize', accepts: 'camera-or-images' },
  { id: 'ocr-pdf', category: 'optimize', accepts: 'pdf-single' },
  { id: 'compare-pdf', category: 'edit', accepts: 'pdf-pair' },
  { id: 'redact-pdf', category: 'security', accepts: 'pdf-single' },
  { id: 'crop-pdf', category: 'edit', accepts: 'pdf-single' },
  { id: 'pdf-forms', category: 'edit', isNew: true, accepts: 'pdf-single' },
  { id: 'ai-summarizer', category: 'intelligence', isNew: true, accepts: 'pdf-single' },
  { id: 'translate-pdf', category: 'intelligence', isNew: true, accepts: 'pdf-single' },
  { id: 'pdf-to-markdown', category: 'convert', isNew: true, accepts: 'pdf-single' },
  // 6 additional high-utility PDF tools
  { id: 'extract-pages', category: 'organize', isNew: true, accepts: 'pdf-single' },
  { id: 'remove-pages', category: 'organize', isNew: true, accepts: 'pdf-single' },
  { id: 'flatten-pdf', category: 'security', isNew: true, accepts: 'pdf-single' },
  { id: 'header-footer', category: 'edit', isNew: true, accepts: 'pdf-single' },
  { id: 'pdf-metadata', category: 'security', isNew: true, accepts: 'pdf-single' },
  { id: 'grayscale-pdf', category: 'optimize', isNew: true, accepts: 'pdf-single' },
];

export interface PdfInputFile {
  id: string;
  name: string;
  size: number;
  bytes: Uint8Array;
  pageCount: number;
  file?: File;
}

export interface PdfPageThumb {
  pageIndex: number; // 0-based
  pageNumber: number; // 1-based
  dataUrl: string;
  width: number;
  height: number;
}

export interface OrganizePageSlot {
  id: string;
  sourcePageIndex: number; // -1 for blank inserted page
  rotation: 0 | 90 | 180 | 270;
  isBlank?: boolean;
}

export interface PdfAnnotationItem {
  id: string;
  pageIndex: number;
  kind: 'text' | 'rect' | 'stroke' | 'image';
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  w?: number; // normalized
  h?: number; // normalized
  text?: string;
  fontSize?: number; // pt
  color?: string;
  opacity?: number;
  points?: Array<{ x: number; y: number }>;
  imageDataUrl?: string;
}

export interface PdfRedactionBox {
  id: string;
  pageIndex: number;
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0..1
  h: number; // 0..1
  color: string;
}

export interface PdfFormFieldSpec {
  name: string;
  type: 'text' | 'checkbox' | 'dropdown' | 'other';
  value: string;
  checked?: boolean;
  options?: string[];
  readOnly?: boolean;
}

export interface PdfNewFormField {
  id: string;
  pageIndex: number;
  name: string;
  type: 'text' | 'checkbox' | 'dropdown';
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  w: number; // normalized 0..1
  h: number; // normalized 0..1
  defaultValue?: string;
  options?: string[];
}

export interface PdfMetadataInfo {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
  pageCount: number;
  fileSizeBytes: number;
}

export type WorkflowStepAction =
  | 'rotate-90'
  | 'rotate-180'
  | 'page-numbers'
  | 'watermark'
  | 'header-footer'
  | 'grayscale'
  | 'compress'
  | 'pdf-to-pdfa'
  | 'flatten'
  | 'strip-metadata'
  | 'protect';

export interface SavedPdfWorkflow {
  id: string;
  name: string;
  steps: WorkflowStepAction[];
  watermarkText?: string;
  headerText?: string;
  footerText?: string;
  password?: string;
}
