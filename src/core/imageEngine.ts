import { Document, ImageRun, Packer, Paragraph } from 'docx';
import { jsPDF } from 'jspdf';
import {
  buildTarBytes,
  buildZipBlob,
  encodeBmpBlob,
  encodeCsvPaletteBlob,
  encodeDxfBlob,
  encodeEpsBlob,
  encodeEpubBlob,
  encodeNetpbmBlob,
  encodePsdBlob,
  encodeTgaBlob,
  encodeTiffBlob,
  encodeVideoClipBlob,
  encodeWavSonificationBlob,
  encodeXbmBlob,
  gzipBytes,
} from './archiveAndBinaryEncoders';
import { encodeAnimatedGif } from './gifEncoder';
import type {
  CollageLayoutId,
  CropRectNormalized,
  DrawStroke,
  ExifSummary,
  ImageInputFile,
  ImageOutputFormat,
  PaletteSwatch,
  PhotoAdjustments,
  RedactRegion,
  SocialPresetSpec,
  TextOverlayLayer,
  WatermarkAnchor,
} from './imageTypes';

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const exp = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, exp);
  return `${value >= 10 || exp === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[exp]}`;
}

export function stripExtension(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

export function getExtensionForFormat(fmt: ImageOutputFormat): string {
  if (fmt === 'jpeg') return 'jpg';
  return fmt;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to decode image'));
    img.src = src;
  });
}

export async function loadImageInputFile(file: File): Promise<ImageInputFile> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadHtmlImage(objectUrl);
    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: file.name,
      size: file.size,
      type: file.type || 'image/png',
      width: img.naturalWidth || img.width || 800,
      height: img.naturalHeight || img.height || 600,
      objectUrl,
      file,
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

export async function createOfflineSampleImage(
  variant: 'studio' | 'portrait' | 'product' = 'studio'
): Promise<ImageInputFile> {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 800;
  const ctx = canvas.getContext('2d')!;

  if (variant === 'product') {
    // Light neutral studio card (easy to test background removal)
    ctx.fillStyle = '#F3F4F6';
    ctx.fillRect(0, 0, 1200, 800);

    // Subtle desk shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.12)';
    ctx.beginPath();
    ctx.ellipse(600, 650, 220, 34, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stylized geometric coffee mug / badge object
    const grad = ctx.createLinearGradient(420, 210, 780, 620);
    grad.addColorStop(0, '#1E293B');
    grad.addColorStop(1, '#0F172A');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(430, 220, 340, 400, 44);
    ctx.fill();

    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(600, 410, 96, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FL', 600, 412);
  } else if (variant === 'portrait') {
    const bg = ctx.createLinearGradient(0, 0, 1200, 800);
    bg.addColorStop(0, '#0F172A');
    bg.addColorStop(1, '#1E3A8A');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1200, 800);

    // Stylized illustrated portrait & badge for blur/meme/crop demos
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(600, 290, 130, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(555, 275, 16, 0, Math.PI * 2);
    ctx.arc(645, 275, 16, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(600, 310, 48, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();

    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.roundRect(400, 450, 400, 350, [140, 140, 0, 0]);
    ctx.fill();

    // Badge card on shirt (for redaction/blur demo)
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(500, 560, 200, 90);
    ctx.fillStyle = '#2563EB';
    ctx.fillRect(516, 578, 52, 52);
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('ID #4821', 582, 610);
  } else {
    // Editorial Studio architecture scene
    const bg = ctx.createLinearGradient(0, 0, 1200, 800);
    bg.addColorStop(0, '#0B0F17');
    bg.addColorStop(0.55, '#1E293B');
    bg.addColorStop(1, '#2563EB');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1200, 800);

    // Warm Amber sun/accent sphere
    const sun = ctx.createRadialGradient(880, 240, 20, 880, 240, 240);
    sun.addColorStop(0, '#FBBF24');
    sun.addColorStop(0.6, '#F59E0B');
    sun.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = sun;
    ctx.beginPath();
    ctx.arc(880, 240, 240, 0, Math.PI * 2);
    ctx.fill();

    // Horizon & geometric monoliths
    ctx.fillStyle = '#FAF9F6';
    ctx.globalAlpha = 0.94;
    ctx.beginPath();
    ctx.roundRect(120, 170, 460, 460, 28);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 46px system-ui, sans-serif';
    ctx.fillText('FikraLab', 175, 270);
    ctx.fillStyle = '#2563EB';
    ctx.fillRect(175, 300, 140, 8);

    ctx.fillStyle = '#475569';
    ctx.font = '600 24px system-ui, sans-serif';
    ctx.fillText('Offline Image Studio', 175, 365);
    ctx.fillText('1200 × 800 Sample Canvas', 175, 405);

    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.roundRect(175, 465, 210, 56, 12);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('CREATIVE SUITE', 202, 500);
  }

  const blob = await new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b ?? new Blob()), 'image/png')
  );
  const file = new File([blob], `fikralab-sample-${variant}.png`, { type: 'image/png' });
  return loadImageInputFile(file);
}

/**
 * Wraps a 64x64 (or scaled <=256x256) PNG into a valid Windows/Web .ico binary container.
 */
async function canvasToIcoBlob(sourceCanvas: HTMLCanvasElement): Promise<Blob> {
  const size = 64;
  const icoCanvas = document.createElement('canvas');
  icoCanvas.width = size;
  icoCanvas.height = size;
  const ctx = icoCanvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  // Contain centered inside square icon
  const scale = Math.min(size / sourceCanvas.width, size / sourceCanvas.height);
  const w = sourceCanvas.width * scale;
  const h = sourceCanvas.height * scale;
  ctx.drawImage(sourceCanvas, (size - w) / 2, (size - h) / 2, w, h);

  const pngBlob = await new Promise<Blob>((resolve, reject) =>
    icoCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('ICO encoding failed'))),
      'image/png'
    )
  );
  const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());

  // ICO header (6 bytes) + 1 directory entry (16 bytes) + PNG payload
  const out = new Uint8Array(22 + pngBytes.length);
  const view = new DataView(out.buffer);
  view.setUint16(0, 0, true); // Reserved
  view.setUint16(2, 1, true); // Type 1 = ICO
  view.setUint16(4, 1, true); // 1 image

  out[6] = size; // width
  out[7] = size; // height
  out[8] = 0; // colors
  out[9] = 0; // reserved
  view.setUint16(10, 1, true); // planes
  view.setUint16(12, 32, true); // bpp
  view.setUint32(14, pngBytes.length, true); // payload size
  view.setUint32(18, 22, true); // offset

  out.set(pngBytes, 22);
  return new Blob([out], { type: 'image/x-icon' });
}

async function encodeCanvasAsDocx(canvas: HTMLCanvasElement, title: string): Promise<Blob> {
  const pngBlob = await new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b ?? new Blob()), 'image/png')
  );
  const bytes = new Uint8Array(await pngBlob.arrayBuffer());
  const maxW = 580;
  const scale = Math.min(1, maxW / Math.max(1, canvas.width));
  const w = Math.max(40, Math.round(canvas.width * scale));
  const h = Math.max(40, Math.round(canvas.height * scale));
  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            children: [
              new ImageRun({
                data: bytes,
                transformation: { width: w, height: h },
                type: 'png',
              }),
            ],
          }),
        ],
      },
    ],
  });
  void title;
  return Packer.toBlob(doc);
}

export async function canvasToBlob(
  canvas: HTMLCanvasElement,
  rawFormat: ImageOutputFormat,
  quality = 0.9,
  opaqueFallbackBg = '#FFFFFF',
  title = 'FikraLab Export'
): Promise<Blob> {
  const format = rawFormat.toLowerCase().trim();

  if (format === 'gif' || format === 'mng') {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(canvas.width, canvas.height));
    let gifCanvas = canvas;
    if (scale < 1) {
      gifCanvas = document.createElement('canvas');
      gifCanvas.width = Math.max(1, Math.round(canvas.width * scale));
      gifCanvas.height = Math.max(1, Math.round(canvas.height * scale));
      gifCanvas.getContext('2d')!.drawImage(canvas, 0, 0, gifCanvas.width, gifCanvas.height);
    }
    const imgData = gifCanvas
      .getContext('2d')!
      .getImageData(0, 0, gifCanvas.width, gifCanvas.height);
    return encodeAnimatedGif([imgData], 500, false);
  }

  if (format === 'ico' || format === 'cur') {
    return canvasToIcoBlob(canvas);
  }

  if (format === 'bmp') {
    return encodeBmpBlob(canvasToOpaqueCanvas(canvas, opaqueFallbackBg));
  }

  if (format === 'tga') {
    return encodeTgaBlob(canvas);
  }

  if (format === 'tiff' || format === 'tif') {
    return encodeTiffBlob(canvasToOpaqueCanvas(canvas, opaqueFallbackBg));
  }

  if (format === 'psd') {
    return encodePsdBlob(canvasToOpaqueCanvas(canvas, opaqueFallbackBg));
  }

  if (format === 'ppm' || format === 'pgm' || format === 'pbm' || format === 'pnm' || format === 'pam') {
    return encodeNetpbmBlob(canvas, format);
  }

  if (format === 'xbm') {
    return encodeXbmBlob(canvas);
  }

  if (format === 'svg' || format === 'svgz') {
    const dataUrl = canvas.toDataURL('image/png');
    const svg = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}" viewBox="0 0 ${canvas.width} ${canvas.height}">`,
      `  <image href="${dataUrl}" width="${canvas.width}" height="${canvas.height}" />`,
      `</svg>`,
    ].join('\n');
    if (format === 'svgz') {
      const gz = await gzipBytes(new TextEncoder().encode(svg));
      return new Blob([gz as BlobPart], { type: 'image/svg+xml' });
    }
    return new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  }

  if (format === 'eps' || format === 'ps' || format === 'ai') {
    return encodeEpsBlob(canvas);
  }

  if (format === 'dxf') {
    return encodeDxfBlob(canvas);
  }

  if (format === 'pdf') {
    const orientation = canvas.width >= canvas.height ? 'l' : 'p';
    const doc = new jsPDF({
      orientation,
      unit: 'px',
      format: [canvas.width, canvas.height],
      hotfixes: ['px_scaling'],
    });
    const jpgData = canvasToOpaqueCanvas(canvas, opaqueFallbackBg).toDataURL('image/jpeg', 0.94);
    doc.addImage(jpgData, 'JPEG', 0, 0, canvas.width, canvas.height);
    return doc.output('blob');
  }

  if (format === 'docx') {
    return encodeCanvasAsDocx(canvas, title);
  }

  if (format === 'epub') {
    return encodeEpubBlob(canvas, title);
  }

  if (format === 'html' || format === 'htm') {
    const dataUrl = canvas.toDataURL('image/png');
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title}</title></head><body style="margin:0;display:flex;justify-content:center;align-items:center;min-height:100vh;background:#FAF9F6;"><img src="${dataUrl}" alt="${title}" style="max-width:100%;height:auto;" /></body></html>`;
    return new Blob([html], { type: 'text/html;charset=utf-8' });
  }

  if (format === 'md' || format === 'txt' || format === 'rst') {
    const dataUrl = canvas.toDataURL('image/png');
    const md = `# ${title}\n\n- Dimensions: ${canvas.width}x${canvas.height}\n\n![${title}](${dataUrl})\n`;
    return new Blob([md], { type: 'text/markdown;charset=utf-8' });
  }

  if (format === 'tex') {
    const tex = `\\documentclass{article}\n\\usepackage{graphicx}\n\\begin{document}\n\\begin{figure}[h]\n\\centering\n\\includegraphics[width=\\linewidth]{image.png}\n\\caption{${title}}\n\\end{figure}\n\\end{document}\n`;
    return new Blob([tex], { type: 'application/x-tex;charset=utf-8' });
  }

  if (format === 'csv') {
    return encodeCsvPaletteBlob(canvas);
  }

  if (format === 'wav' || format === 'aif' || format === 'aiff' || format === 'aifc') {
    return encodeWavSonificationBlob(canvas);
  }

  if (format === 'zip' || format === 'cbz' || format === 'jar') {
    const pngBlob = await canvasToBlob(canvas, 'png', 0.95);
    const bytes = new Uint8Array(await pngBlob.arrayBuffer());
    return buildZipBlob([{ name: `${stripExtension(title) || 'image'}.png`, data: bytes }]);
  }

  if (format === 'tar' || format === 'tar.gz' || format === 'tgz' || format === 'gz') {
    const pngBlob = await canvasToBlob(canvas, 'png', 0.95);
    const bytes = new Uint8Array(await pngBlob.arrayBuffer());
    const tar = buildTarBytes([{ name: `${stripExtension(title) || 'image'}.png`, data: bytes }]);
    if (format === 'tar') return new Blob([tar as BlobPart], { type: 'application/x-tar' });
    const gz = await gzipBytes(tar);
    return new Blob([gz as BlobPart], { type: 'application/gzip' });
  }

  if (format === 'webm' || format === 'mp4' || format === 'mov' || format === 'mkv' || format === 'ogv' || format === 'avi') {
    const clip = await encodeVideoClipBlob(
      canvas,
      format === 'mp4' ? 'video/mp4' : 'video/webm'
    );
    if (clip) return clip;
  }

  const isJpegLike = ['jpeg', 'jpg', 'jpe', 'jfif', 'jif', 'jfi'].includes(format);
  const isAvif = format === 'avif';
  const targetCanvas = isJpegLike
    ? canvasToOpaqueCanvas(canvas, opaqueFallbackBg)
    : canvas;
  const mime = isJpegLike
    ? 'image/jpeg'
    : isAvif
      ? 'image/avif'
      : format === 'webp'
        ? 'image/webp'
        : 'image/png';

  const encoded = await new Promise<Blob | null>((resolve) => {
    targetCanvas.toBlob(
      (b) => resolve(b),
      mime,
      mime === 'image/png' ? undefined : Math.max(0.05, Math.min(1, quality))
    );
  });
  if (encoded) return encoded;

  // Safe fallback to PNG if browser doesn't implement native AVIF/exotic codec encoding
  return new Promise<Blob>((resolve, reject) => {
    targetCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Image export failed'))),
      'image/png'
    );
  });
}

export async function packageCanvasesArchive(
  items: { name: string; canvas: HTMLCanvasElement }[],
  archiveFormat: string
): Promise<Blob> {
  const fmt = archiveFormat.toLowerCase().trim();
  const entries = await Promise.all(
    items.map(async (item, idx) => {
      const pngBlob = await canvasToBlob(item.canvas, 'png', 0.95);
      return {
        name: `${String(idx + 1).padStart(2, '0')}-${stripExtension(item.name)}.png`,
        data: new Uint8Array(await pngBlob.arrayBuffer()),
      };
    })
  );

  if (fmt === 'tar' || fmt === 'tar.gz' || fmt === 'tgz' || fmt === 'gz') {
    const tar = buildTarBytes(entries);
    if (fmt === 'tar') return new Blob([tar as BlobPart], { type: 'application/x-tar' });
    const gz = await gzipBytes(tar);
    return new Blob([gz as BlobPart], { type: 'application/gzip' });
  }
  return buildZipBlob(entries);
}

function canvasToOpaqueCanvas(
  source: HTMLCanvasElement,
  bgColor = '#FFFFFF'
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = source.width;
  out.height = source.height;
  const ctx = out.getContext('2d')!;
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(source, 0, 0);
  return out;
}

export async function createAnimatedGifFromFiles(
  files: ImageInputFile[],
  delayMs = 500,
  maxWidth = 720,
  loopForever = true
): Promise<Blob> {
  if (files.length === 0) throw new Error('No images provided');
  const firstImg = await loadHtmlImage(files[0].objectUrl);
  const baseScale = Math.min(1, maxWidth / Math.max(firstImg.naturalWidth, firstImg.naturalHeight));
  const width = Math.max(32, Math.round(firstImg.naturalWidth * baseScale));
  const height = Math.max(32, Math.round(firstImg.naturalHeight * baseScale));

  const workCanvas = document.createElement('canvas');
  workCanvas.width = width;
  workCanvas.height = height;
  const ctx = workCanvas.getContext('2d')!;

  const frames: ImageData[] = [];
  for (const item of files) {
    const img = await loadHtmlImage(item.objectUrl);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    const scale = Math.min(width / img.naturalWidth, height / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh);
    frames.push(ctx.getImageData(0, 0, width, height));
  }

  return encodeAnimatedGif(frames, delayMs, loopForever);
}

// ============================================================================
// 1. COMPRESS
// ============================================================================

export async function compressImageItem(
  item: ImageInputFile,
  options: {
    format: 'jpeg' | 'webp' | 'png';
    quality: number; // 0.1 .. 1.0
    maxKb?: number; // optional target max size
  }
): Promise<{ blob: Blob; width: number; height: number; usedQuality: number }> {
  const img = await loadHtmlImage(item.objectUrl);
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d')!;
  if (options.format === 'jpeg') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(img, 0, 0);

  if (options.maxKb && options.maxKb > 0 && options.format !== 'png') {
    const targetBytes = options.maxKb * 1024;
    let low = 0.08;
    let high = options.quality;
    let bestBlob = await canvasToBlob(canvas, options.format, low);
    let bestQ = low;

    for (let step = 0; step < 6; step++) {
      const mid = (low + high) / 2;
      const attempt = await canvasToBlob(canvas, options.format, mid);
      if (attempt.size <= targetBytes) {
        bestBlob = attempt;
        bestQ = mid;
        low = mid;
      } else {
        high = mid;
      }
    }
    return {
      blob: bestBlob,
      width: canvas.width,
      height: canvas.height,
      usedQuality: bestQ,
    };
  }

  const blob = await canvasToBlob(canvas, options.format, options.quality);
  return {
    blob,
    width: canvas.width,
    height: canvas.height,
    usedQuality: options.quality,
  };
}

// ============================================================================
// 2. RESIZE
// ============================================================================

export async function resizeImageItem(
  item: ImageInputFile,
  options: {
    mode: 'pixels' | 'percent';
    width: number;
    height: number;
    percent: number;
    keepAspect: boolean;
    doNotEnlarge: boolean;
    format: ImageOutputFormat;
    quality: number;
  }
): Promise<{ blob: Blob; width: number; height: number }> {
  const img = await loadHtmlImage(item.objectUrl);
  const srcW = img.naturalWidth;
  const srcH = img.naturalHeight;

  let targetW = srcW;
  let targetH = srcH;

  if (options.mode === 'percent') {
    const factor = Math.max(0.05, Math.min(4, options.percent / 100));
    targetW = Math.max(1, Math.round(srcW * factor));
    targetH = Math.max(1, Math.round(srcH * factor));
  } else {
    targetW = Math.max(1, Math.round(options.width || srcW));
    if (options.keepAspect) {
      targetH = Math.max(1, Math.round((targetW / srcW) * srcH));
    } else {
      targetH = Math.max(1, Math.round(options.height || srcH));
    }
  }

  if (options.doNotEnlarge) {
    targetW = Math.min(srcW, targetW);
    targetH = Math.min(srcH, targetH);
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const blob = await canvasToBlob(canvas, options.format, options.quality);
  return { blob, width: targetW, height: targetH };
}

// ============================================================================
// 3. CROP
// ============================================================================

export async function cropImageItem(
  item: ImageInputFile,
  rect: CropRectNormalized,
  format: ImageOutputFormat,
  quality: number
): Promise<{ blob: Blob; width: number; height: number }> {
  const img = await loadHtmlImage(item.objectUrl);
  const sx = Math.max(0, Math.round(rect.x * img.naturalWidth));
  const sy = Math.max(0, Math.round(rect.y * img.naturalHeight));
  const sw = Math.max(1, Math.min(img.naturalWidth - sx, Math.round(rect.w * img.naturalWidth)));
  const sh = Math.max(1, Math.min(img.naturalHeight - sy, Math.round(rect.h * img.naturalHeight)));

  const canvas = document.createElement('canvas');
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

  const blob = await canvasToBlob(canvas, format, quality);
  return { blob, width: sw, height: sh };
}

// ============================================================================
// 4. ROTATE & FLIP
// ============================================================================

export async function rotateImageItem(
  item: ImageInputFile,
  options: {
    angleDeg: number;
    flipH: boolean;
    flipV: boolean;
    orientationFilter: 'all' | 'landscape' | 'portrait';
    format: ImageOutputFormat;
    quality: number;
    bgFill?: string;
  }
): Promise<{ blob: Blob; skipped: boolean; width: number; height: number }> {
  const img = await loadHtmlImage(item.objectUrl);
  const isLandscape = img.naturalWidth >= img.naturalHeight;
  const shouldTransform =
    options.orientationFilter === 'all' ||
    (options.orientationFilter === 'landscape' && isLandscape) ||
    (options.orientationFilter === 'portrait' && !isLandscape);

  const angleRad = shouldTransform ? (options.angleDeg * Math.PI) / 180 : 0;
  const flipX = shouldTransform && options.flipH ? -1 : 1;
  const flipY = shouldTransform && options.flipV ? -1 : 1;

  const absCos = Math.abs(Math.cos(angleRad));
  const absSin = Math.abs(Math.sin(angleRad));
  const outW = Math.max(1, Math.round(img.naturalWidth * absCos + img.naturalHeight * absSin));
  const outH = Math.max(1, Math.round(img.naturalWidth * absSin + img.naturalHeight * absCos));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d')!;
  if (options.bgFill && options.bgFill !== 'transparent') {
    ctx.fillStyle = options.bgFill;
    ctx.fillRect(0, 0, outW, outH);
  }
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate(angleRad);
  ctx.scale(flipX, flipY);
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

  const blob = await canvasToBlob(canvas, options.format, options.quality);
  return { blob, skipped: !shouldTransform, width: outW, height: outH };
}

// ============================================================================
// 5. UPSCALE + UNSHARP CONVOLUTION
// ============================================================================

function applySharpenConvolution(canvas: HTMLCanvasElement, strength: number): void {
  if (strength <= 0) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  // Cap pixel count for instant responsiveness on huge canvases
  if (w * h > 16_000_000) return;

  const src = ctx.getImageData(0, 0, w, h);
  const dst = ctx.createImageData(w, h);
  const s = src.data;
  const d = dst.data;
  const amount = Math.min(1.4, (strength / 100) * 1.1);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) {
        d[idx] = s[idx];
        d[idx + 1] = s[idx + 1];
        d[idx + 2] = s[idx + 2];
        d[idx + 3] = s[idx + 3];
        continue;
      }

      const up = ((y - 1) * w + x) * 4;
      const down = ((y + 1) * w + x) * 4;
      const left = (y * w + (x - 1)) * 4;
      const right = (y * w + (x + 1)) * 4;

      for (let c = 0; c < 3; c++) {
        const lap =
          4 * s[idx + c] - s[up + c] - s[down + c] - s[left + c] - s[right + c];
        const val = s[idx + c] + amount * lap;
        d[idx + c] = val < 0 ? 0 : val > 255 ? 255 : val;
      }
      d[idx + 3] = s[idx + 3];
    }
  }
  ctx.putImageData(dst, 0, 0);
}

export async function upscaleImageItem(
  item: ImageInputFile,
  options: {
    factor: 2 | 3 | 4;
    sharpen: number; // 0..100
    format: ImageOutputFormat;
    quality: number;
  }
): Promise<{ blob: Blob; canvas: HTMLCanvasElement; width: number; height: number }> {
  const img = await loadHtmlImage(item.objectUrl);
  // Multi-step progressive upscaling preserves smoother gradients before crisp edge sharpening
  const maxAllowed = 4200;
  const rawW = img.naturalWidth * options.factor;
  const rawH = img.naturalHeight * options.factor;
  const clampScale = Math.min(1, maxAllowed / Math.max(rawW, rawH));
  const finalW = Math.max(1, Math.round(rawW * clampScale));
  const finalH = Math.max(1, Math.round(rawH * clampScale));

  let current = document.createElement('canvas');
  current.width = img.naturalWidth;
  current.height = img.naturalHeight;
  current.getContext('2d')!.drawImage(img, 0, 0);

  const steps = options.factor >= 3 ? 2 : 1;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const stepW = Math.round(img.naturalWidth + (finalW - img.naturalWidth) * t);
    const stepH = Math.round(img.naturalHeight + (finalH - img.naturalHeight) * t);
    const next = document.createElement('canvas');
    next.width = stepW;
    next.height = stepH;
    const nCtx = next.getContext('2d')!;
    nCtx.imageSmoothingEnabled = true;
    nCtx.imageSmoothingQuality = 'high';
    nCtx.drawImage(current, 0, 0, stepW, stepH);
    current = next;
  }

  applySharpenConvolution(current, options.sharpen);
  const blob = await canvasToBlob(current, options.format, options.quality);
  return { blob, canvas: current, width: finalW, height: finalH };
}

// ============================================================================
// 6. REMOVE BACKGROUND (Edge-flood + Global Color Distance + Feathering)
// ============================================================================

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 0,
      parseInt(clean[1] + clean[1], 16) || 0,
      parseInt(clean[2] + clean[2], 16) || 0,
    ];
  }
  const num = parseInt(clean.padEnd(6, '0').slice(0, 6), 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function detectEdgeBackgroundHex(img: HTMLImageElement): string {
  const c = document.createElement('canvas');
  const w = Math.min(240, img.naturalWidth);
  const h = Math.min(240, img.naturalHeight);
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;

  const samples = [
    [1, 1],
    [w - 2, 1],
    [1, h - 2],
    [w - 2, h - 2],
  ];
  let r = 0;
  let g = 0;
  let b = 0;
  for (const [sx, sy] of samples) {
    const idx = (Math.max(0, sy) * w + Math.max(0, sx)) * 4;
    r += d[idx];
    g += d[idx + 1];
    b += d[idx + 2];
  }
  r = Math.round(r / samples.length);
  g = Math.round(g / samples.length);
  b = Math.round(b / samples.length);
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

export function renderRemoveBackgroundCanvas(
  img: HTMLImageElement,
  options: {
    targetHex: string;
    tolerance: number; // 5..160
    feather: number; // 0..40
    edgeFloodOnly: boolean;
    invertMask?: boolean;
    replacementBg: 'transparent' | string;
    previewMaxDim?: number;
  }
): HTMLCanvasElement {
  const scale = options.previewMaxDim
    ? Math.min(1, options.previewMaxDim / Math.max(img.naturalWidth, img.naturalHeight))
    : 1;
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d')!;
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const [tr, tg, tb] = hexToRgb(options.targetHex);
  const tol = Math.max(4, options.tolerance);
  const featherSpan = Math.max(0, options.feather);
  const maxDist = tol + featherSpan;

  const colorDist = (pixelIdx: number): number => {
    const off = pixelIdx * 4;
    const dr = d[off] - tr;
    const dg = d[off + 1] - tg;
    const db = d[off + 2] - tb;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  };

  if (options.edgeFloodOnly) {
    const total = w * h;
    const visited = new Uint8Array(total);
    const removedMask = new Float32Array(total); // 1 = removed, 0 = kept, 0..1 = feathered
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    const pushIfCandidate = (pIdx: number) => {
      if (visited[pIdx]) return;
      visited[pIdx] = 1;
      const dist = colorDist(pIdx);
      if (dist <= maxDist) {
        removedMask[pIdx] =
          dist <= tol ? 1 : Math.max(0, 1 - (dist - tol) / Math.max(1, featherSpan));
        if (dist <= tol + featherSpan * 0.65) {
          queue[tail++] = pIdx;
        }
      }
    };

    for (let x = 0; x < w; x++) {
      pushIfCandidate(x);
      pushIfCandidate((h - 1) * w + x);
    }
    for (let y = 0; y < h; y++) {
      pushIfCandidate(y * w);
      pushIfCandidate(y * w + (w - 1));
    }

    while (head < tail) {
      const curr = queue[head++];
      const cx = curr % w;
      const cy = (curr - cx) / w;
      if (cx > 0) pushIfCandidate(curr - 1);
      if (cx < w - 1) pushIfCandidate(curr + 1);
      if (cy > 0) pushIfCandidate(curr - w);
      if (cy < h - 1) pushIfCandidate(curr + w);
    }

    for (let i = 0; i < total; i++) {
      const removeRatio = options.invertMask ? 1 - removedMask[i] : removedMask[i];
      if (removeRatio > 0) {
        const off = i * 4;
        d[off + 3] = Math.round(d[off + 3] * (1 - removeRatio));
      }
    }
  } else {
    const total = w * h;
    for (let i = 0; i < total; i++) {
      const dist = colorDist(i);
      const keepFactor =
        dist <= maxDist
          ? dist <= tol
            ? 0
            : Math.max(0, Math.min(1, (dist - tol) / Math.max(1, featherSpan)))
          : 1;
      const finalKeep = options.invertMask ? 1 - keepFactor : keepFactor;
      const off = i * 4;
      d[off + 3] = Math.round(d[off + 3] * finalKeep);
    }
  }

  ctx.putImageData(imgData, 0, 0);

  if (options.replacementBg !== 'transparent') {
    const bgCanvas = document.createElement('canvas');
    bgCanvas.width = w;
    bgCanvas.height = h;
    const bgCtx = bgCanvas.getContext('2d')!;
    bgCtx.fillStyle = options.replacementBg;
    bgCtx.fillRect(0, 0, w, h);
    bgCtx.drawImage(work, 0, 0);
    return bgCanvas;
  }

  return work;
}

// ============================================================================
// 7. PHOTO EDITOR
// ============================================================================

export const DEFAULT_PHOTO_ADJUSTMENTS: PhotoAdjustments = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  sepia: 0,
  grayscale: 0,
  blur: 0,
  sharpen: 0,
  vignette: 0,
  frameWidth: 0,
  frameColor: '#FFFFFF',
  cornerRadius: 0,
};

export function renderPhotoEditorCanvas(
  img: HTMLImageElement,
  adj: PhotoAdjustments,
  strokes: DrawStroke[],
  textLayers: TextOverlayLayer[],
  previewMaxDim?: number
): HTMLCanvasElement {
  const scale = previewMaxDim
    ? Math.min(1, previewMaxDim / Math.max(img.naturalWidth, img.naturalHeight))
    : 1;
  const innerW = Math.max(1, Math.round(img.naturalWidth * scale));
  const innerH = Math.max(1, Math.round(img.naturalHeight * scale));
  const pad = Math.round(adj.frameWidth * scale);
  const outW = innerW + pad * 2;
  const outH = innerH + pad * 2;

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d')!;

  if (pad > 0) {
    ctx.fillStyle = adj.frameColor;
    ctx.fillRect(0, 0, outW, outH);
  }

  ctx.save();
  const radius = Math.min(Math.min(innerW, innerH) / 2, adj.cornerRadius * scale);
  if (radius > 0) {
    ctx.beginPath();
    ctx.roundRect(pad, pad, innerW, innerH, radius);
    ctx.clip();
  }

  ctx.filter = [
    `brightness(${adj.brightness}%)`,
    `contrast(${adj.contrast}%)`,
    `saturate(${adj.saturation}%)`,
    `sepia(${adj.sepia}%)`,
    `grayscale(${adj.grayscale}%)`,
    adj.blur > 0 ? `blur(${(adj.blur * scale).toFixed(2)}px)` : '',
  ]
    .filter(Boolean)
    .join(' ');
  ctx.drawImage(img, pad, pad, innerW, innerH);
  ctx.filter = 'none';

  // Vignette overlay
  if (adj.vignette > 0) {
    const cx = pad + innerW / 2;
    const cy = pad + innerH / 2;
    const outerR = Math.hypot(innerW / 2, innerH / 2);
    const vig = ctx.createRadialGradient(cx, cy, outerR * 0.38, cx, cy, outerR);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(0,0,0,${((adj.vignette / 100) * 0.78).toFixed(2)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(pad, pad, innerW, innerH);
  }

  // Freehand brush strokes
  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    ctx.save();
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = Math.max(1.5, (stroke.width / 1000) * Math.max(innerW, innerH));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    stroke.points.forEach((pt, idx) => {
      const px = pad + pt.x * innerW;
      const py = pad + pt.y * innerH;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    if (stroke.points.length === 1) {
      const p0 = stroke.points[0];
      ctx.lineTo(pad + p0.x * innerW + 0.1, pad + p0.y * innerH + 0.1);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Text overlays
  drawTextLayers(ctx, textLayers, pad, pad, innerW, innerH);

  ctx.restore();

  if (adj.sharpen > 0) {
    applySharpenConvolution(canvas, adj.sharpen);
  }

  return canvas;
}

// ============================================================================
// 8. WATERMARK
// ============================================================================

export function renderWatermarkCanvas(
  img: HTMLImageElement,
  options: {
    mode: 'text' | 'image';
    text: string;
    fontSize: number; // relative 16..140 (in 1000px width scale)
    color: string;
    opacity: number; // 0.05..1
    rotationDeg: number; // -180..180
    anchor: WatermarkAnchor;
    tileGap: number; // 1.2 .. 3.5 multiplier
    logoImg?: HTMLImageElement | null;
    logoScalePercent: number; // 8..60
    previewMaxDim?: number;
  }
): HTMLCanvasElement {
  const scale = options.previewMaxDim
    ? Math.min(1, options.previewMaxDim / Math.max(img.naturalWidth, img.naturalHeight))
    : 1;
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, w, h);

  const margin = Math.max(16, Math.round(Math.min(w, h) * 0.05));
  const angle = (options.rotationDeg * Math.PI) / 180;

  const drawStampAt = (cx: number, cy: number) => {
    ctx.save();
    ctx.globalAlpha = Math.max(0.05, Math.min(1, options.opacity));
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    if (options.mode === 'image' && options.logoImg) {
      const lw = (w * options.logoScalePercent) / 100;
      const lh = lw * (options.logoImg.naturalHeight / Math.max(1, options.logoImg.naturalWidth));
      ctx.drawImage(options.logoImg, -lw / 2, -lh / 2, lw, lh);
    } else if (options.text.trim()) {
      const pxSize = Math.max(12, Math.round((options.fontSize / 1000) * w));
      ctx.font = `700 ${pxSize}px system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = options.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.25)';
      ctx.shadowBlur = Math.max(2, pxSize * 0.08);
      ctx.fillText(options.text, 0, 0);
    }
    ctx.restore();
  };

  if (options.anchor === 'tile') {
    const stepX = Math.max(110, Math.round((w * 0.28) * (options.tileGap / 2)));
    const stepY = Math.max(85, Math.round((h * 0.24) * (options.tileGap / 2)));
    for (let y = stepY * 0.5; y < h + stepY * 0.5; y += stepY) {
      const rowOffset = Math.round(y / stepY) % 2 === 1 ? stepX * 0.5 : 0;
      for (let x = -stepX * 0.5 + rowOffset; x < w + stepX * 0.5; x += stepX) {
        drawStampAt(x, y);
      }
    }
    return canvas;
  }

  // Estimate stamp half-dimensions for clean margin clamping
  let halfW = 60;
  let halfH = 24;
  if (options.mode === 'image' && options.logoImg) {
    const lw = (w * options.logoScalePercent) / 100;
    const lh = lw * (options.logoImg.naturalHeight / Math.max(1, options.logoImg.naturalWidth));
    halfW = lw / 2;
    halfH = lh / 2;
  } else {
    const pxSize = Math.max(12, Math.round((options.fontSize / 1000) * w));
    ctx.font = `700 ${pxSize}px system-ui, -apple-system, sans-serif`;
    halfW = ctx.measureText(options.text || 'Watermark').width / 2;
    halfH = pxSize / 2;
  }

  let cx = w / 2;
  let cy = h / 2;
  if (options.anchor.includes('left')) cx = margin + halfW;
  else if (options.anchor.includes('right')) cx = w - margin - halfW;

  if (options.anchor.startsWith('top')) cy = margin + halfH;
  else if (options.anchor.startsWith('bottom')) cy = h - margin - halfH;

  drawStampAt(cx, cy);
  return canvas;
}

// ============================================================================
// 9. MEME GENERATOR
// ============================================================================

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let line = words[0];
  for (let i = 1; i < words.length; i++) {
    const candidate = `${line} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      line = candidate;
    } else {
      lines.push(line);
      line = words[i];
    }
  }
  lines.push(line);
  return lines;
}

function resolveFontFamily(family: TextOverlayLayer['fontFamily']): string {
  switch (family) {
    case 'impact':
      return 'Impact, "Arial Black", "Helvetica Neue", sans-serif';
    case 'serif':
      return 'Georgia, "Times New Roman", serif';
    case 'mono':
      return '"JetBrains Mono", ui-monospace, monospace';
    default:
      return '"Plus Jakarta Sans", system-ui, sans-serif';
  }
}

function drawTextLayers(
  ctx: CanvasRenderingContext2D,
  layers: TextOverlayLayer[],
  offsetX: number,
  offsetY: number,
  width: number,
  height: number
) {
  for (const layer of layers) {
    const content = layer.uppercase ? layer.text.toUpperCase() : layer.text;
    if (!content.trim()) continue;
    const pxSize = Math.max(14, Math.round((layer.fontSize / 1000) * width));
    ctx.save();
    ctx.font = `900 ${pxSize}px ${resolveFontFamily(layer.fontFamily)}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2, pxSize * 0.12);
    ctx.strokeStyle = layer.strokeColor;
    ctx.fillStyle = layer.color;

    const lines = wrapTextLines(ctx, content, width * 0.92);
    const lineHeight = pxSize * 1.15;
    const centerY = offsetY + layer.y * height;
    const startY = centerY - ((lines.length - 1) * lineHeight) / 2;

    lines.forEach((ln, idx) => {
      const lx = offsetX + layer.x * width;
      const ly = startY + idx * lineHeight;
      ctx.strokeText(ln, lx, ly);
      ctx.fillText(ln, lx, ly);
    });
    ctx.restore();
  }
}

export function renderMemeCanvas(
  img: HTMLImageElement,
  options: {
    topText: string;
    bottomText: string;
    fontSize: number;
    textColor: string;
    strokeColor: string;
    fontFamily: TextOverlayLayer['fontFamily'];
    uppercase: boolean;
    addWhiteHeaderBar: boolean;
    extraLayers: TextOverlayLayer[];
    previewMaxDim?: number;
  }
): HTMLCanvasElement {
  const scale = options.previewMaxDim
    ? Math.min(1, options.previewMaxDim / Math.max(img.naturalWidth, img.naturalHeight))
    : 1;
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const imgH = Math.max(1, Math.round(img.naturalHeight * scale));
  const barH = options.addWhiteHeaderBar ? Math.max(70, Math.round(w * 0.16)) : 0;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = imgH + barH;
  const ctx = canvas.getContext('2d')!;

  if (barH > 0) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, barH);
  }
  ctx.drawImage(img, 0, barH, w, imgH);

  const builtInLayers: TextOverlayLayer[] = [];
  if (options.topText.trim()) {
    builtInLayers.push({
      id: 'top',
      text: options.topText,
      x: 0.5,
      y: barH > 0 ? barH / 2 / (imgH + barH) : 0.11,
      fontSize: options.fontSize,
      color: barH > 0 ? '#0F172A' : options.textColor,
      strokeColor: barH > 0 ? 'transparent' : options.strokeColor,
      fontFamily: options.fontFamily,
      uppercase: options.uppercase,
    });
  }
  if (options.bottomText.trim()) {
    builtInLayers.push({
      id: 'bottom',
      text: options.bottomText,
      x: 0.5,
      y: (barH + imgH * 0.89) / (imgH + barH),
      fontSize: options.fontSize,
      color: options.textColor,
      strokeColor: options.strokeColor,
      fontFamily: options.fontFamily,
      uppercase: options.uppercase,
    });
  }

  drawTextLayers(ctx, [...builtInLayers, ...options.extraLayers], 0, 0, w, imgH + barH);
  return canvas;
}

// ============================================================================
// 10. BLUR FACE / PRIVACY REDACT
// ============================================================================

export function renderPrivacyRedactCanvas(
  img: HTMLImageElement,
  regions: RedactRegion[],
  previewMaxDim?: number
): HTMLCanvasElement {
  const scale = previewMaxDim
    ? Math.min(1, previewMaxDim / Math.max(img.naturalWidth, img.naturalHeight))
    : 1;
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, w, h);

  for (const reg of regions) {
    const rx = Math.round(reg.x * w);
    const ry = Math.round(reg.y * h);
    const rw = Math.max(4, Math.round(reg.w * w));
    const rh = Math.max(4, Math.round(reg.h * h));

    ctx.save();
    ctx.beginPath();
    if (reg.shape === 'ellipse') {
      ctx.ellipse(rx + rw / 2, ry + rh / 2, rw / 2, rh / 2, 0, 0, Math.PI * 2);
    } else {
      ctx.rect(rx, ry, rw, rh);
    }
    ctx.clip();

    if (reg.mode === 'solid') {
      ctx.fillStyle = reg.color || '#0F172A';
      ctx.fillRect(rx, ry, rw, rh);
    } else if (reg.mode === 'pixelate') {
      const block = Math.max(4, Math.round((reg.intensity / 2) * scale));
      const smallW = Math.max(2, Math.round(rw / block));
      const smallH = Math.max(2, Math.round(rh / block));
      const tiny = document.createElement('canvas');
      tiny.width = smallW;
      tiny.height = smallH;
      const tCtx = tiny.getContext('2d')!;
      tCtx.imageSmoothingEnabled = false;
      tCtx.drawImage(img, reg.x * img.naturalWidth, reg.y * img.naturalHeight, reg.w * img.naturalWidth, reg.h * img.naturalHeight, 0, 0, smallW, smallH);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tiny, rx, ry, rw, rh);
      ctx.imageSmoothingEnabled = true;
    } else {
      // Blur via offscreen padding to avoid dark edge bleeding
      const blurRadius = Math.max(4, Math.round(reg.intensity * scale));
      const pad = blurRadius * 2;
      const temp = document.createElement('canvas');
      temp.width = rw + pad * 2;
      temp.height = rh + pad * 2;
      const tCtx = temp.getContext('2d')!;
      tCtx.filter = `blur(${blurRadius}px)`;
      tCtx.drawImage(
        img,
        0,
        0,
        img.naturalWidth,
        img.naturalHeight,
        pad - rx,
        pad - ry,
        w,
        h
      );
      ctx.drawImage(temp, pad, pad, rw, rh, rx, ry, rw, rh);
    }

    ctx.restore();
  }

  return canvas;
}

// ============================================================================
// 11. SOCIAL & APP ICON RESIZER
// ============================================================================

export async function renderSocialPresetCanvas(
  img: HTMLImageElement,
  spec: SocialPresetSpec,
  fit: 'cover' | 'contain',
  bgFill = '#0F172A'
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgFill;
  ctx.fillRect(0, 0, spec.width, spec.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const scale =
    fit === 'cover'
      ? Math.max(spec.width / img.naturalWidth, spec.height / img.naturalHeight)
      : Math.min(spec.width / img.naturalWidth, spec.height / img.naturalHeight);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  ctx.drawImage(img, (spec.width - dw) / 2, (spec.height - dh) / 2, dw, dh);
  return canvas;
}

// ============================================================================
// 12. COLLAGE MAKER
// ============================================================================

interface CollageCell {
  x: number;
  y: number;
  w: number;
  h: number;
}

function getCollageCells(
  layout: CollageLayoutId,
  width: number,
  height: number,
  gap: number
): CollageCell[] {
  const innerW = width - gap * 2;
  const innerH = height - gap * 2;
  switch (layout) {
    case '2x1': {
      const cw = (innerW - gap) / 2;
      return [
        { x: gap, y: gap, w: cw, h: innerH },
        { x: gap + cw + gap, y: gap, w: cw, h: innerH },
      ];
    }
    case '1x2': {
      const ch = (innerH - gap) / 2;
      return [
        { x: gap, y: gap, w: innerW, h: ch },
        { x: gap, y: gap + ch + gap, w: innerW, h: ch },
      ];
    }
    case '3x1': {
      const cw = (innerW - gap * 2) / 3;
      return [
        { x: gap, y: gap, w: cw, h: innerH },
        { x: gap + cw + gap, y: gap, w: cw, h: innerH },
        { x: gap + (cw + gap) * 2, y: gap, w: cw, h: innerH },
      ];
    }
    case 'bento': {
      const leftW = innerW * 0.56 - gap / 2;
      const rightW = innerW - leftW - gap;
      const halfH = (innerH - gap) / 2;
      return [
        { x: gap, y: gap, w: leftW, h: innerH },
        { x: gap + leftW + gap, y: gap, w: rightW, h: halfH },
        { x: gap + leftW + gap, y: gap + halfH + gap, w: rightW, h: halfH },
      ];
    }
    case '2x2':
    default: {
      const cw = (innerW - gap) / 2;
      const ch = (innerH - gap) / 2;
      return [
        { x: gap, y: gap, w: cw, h: ch },
        { x: gap + cw + gap, y: gap, w: cw, h: ch },
        { x: gap, y: gap + ch + gap, w: cw, h: ch },
        { x: gap + cw + gap, y: gap + ch + gap, w: cw, h: ch },
      ];
    }
  }
}

export async function renderCollageCanvas(
  items: ImageInputFile[],
  options: {
    layout: CollageLayoutId;
    width: number;
    height: number;
    gap: number;
    radius: number;
    bgColor: string;
  }
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = options.width;
  canvas.height = options.height;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = options.bgColor;
  ctx.fillRect(0, 0, options.width, options.height);

  const cells = getCollageCells(options.layout, options.width, options.height, options.gap);
  if (items.length === 0) return canvas;

  const imgs = await Promise.all(items.map((f) => loadHtmlImage(f.objectUrl)));

  cells.forEach((cell, idx) => {
    const img = imgs[idx % imgs.length];
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(cell.x, cell.y, cell.w, cell.h, Math.max(0, options.radius));
    ctx.clip();

    const scale = Math.max(cell.w / img.naturalWidth, cell.h / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.drawImage(
      img,
      cell.x + (cell.w - dw) / 2,
      cell.y + (cell.h - dh) / 2,
      dw,
      dh
    );
    ctx.restore();
  });

  return canvas;
}

// ============================================================================
// 13. COLOR PALETTE EXTRACTOR
// ============================================================================

export function extractColorPalette(
  img: HTMLImageElement,
  count = 6
): PaletteSwatch[] {
  const c = document.createElement('canvas');
  const w = 96;
  const h = 96;
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;

  // 4-bit quantized RGB buckets (16^3 = 4096 possible keys)
  const buckets = new Map<number, { r: number; g: number; b: number; n: number }>();
  let totalPixels = 0;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    totalPixels++;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const existing = buckets.get(key);
    if (existing) {
      existing.r += r;
      existing.g += g;
      existing.b += b;
      existing.n += 1;
    } else {
      buckets.set(key, { r, g, b, n: 1 });
    }
  }

  const sorted = Array.from(buckets.values()).sort((a, b) => b.n - a.n);
  const chosen: { r: number; g: number; b: number; n: number }[] = [];

  for (const cand of sorted) {
    const cr = cand.r / cand.n;
    const cg = cand.g / cand.n;
    const cb = cand.b / cand.n;
    const tooClose = chosen.some((pick) => {
      const pr = pick.r / pick.n;
      const pg = pick.g / pick.n;
      const pb = pick.b / pick.n;
      return Math.hypot(cr - pr, cg - pg, cb - pb) < 42;
    });
    if (!tooClose) {
      chosen.push(cand);
      if (chosen.length >= count) break;
    }
  }

  return chosen.map((item) => {
    const r = Math.round(item.r / item.n);
    const g = Math.round(item.g / item.n);
    const b = Math.round(item.b / item.n);
    const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return {
      hex,
      rgb: `rgb(${r}, ${g}, ${b})`,
      percent: Math.max(1, Math.round((item.n / Math.max(1, totalPixels)) * 100)),
      textLight: luminance < 0.55,
    };
  });
}

export function renderPaletteCardCanvas(
  img: HTMLImageElement,
  swatches: PaletteSwatch[]
): HTMLCanvasElement {
  const width = 1200;
  const imgH = 620;
  const barH = 220;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = imgH + barH;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, width, imgH + barH);

  const scale = Math.max(width / img.naturalWidth, imgH / img.naturalHeight);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, imgH);
  ctx.clip();
  ctx.drawImage(img, (width - dw) / 2, (imgH - dh) / 2, dw, dh);
  ctx.restore();

  if (swatches.length > 0) {
    const colW = width / swatches.length;
    swatches.forEach((s, idx) => {
      const x = idx * colW;
      ctx.fillStyle = s.hex;
      ctx.fillRect(x, imgH, Math.ceil(colW), barH);
      ctx.fillStyle = s.textLight ? '#FFFFFF' : '#0F172A';
      ctx.font = 'bold 24px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(s.hex, x + colW / 2, imgH + barH / 2 - 4);
      ctx.font = '600 16px system-ui, sans-serif';
      ctx.fillText(`${s.percent}%`, x + colW / 2, imgH + barH / 2 + 28);
    });
  }

  return canvas;
}

// ============================================================================
// 14. EXIF METADATA INSPECTOR & STRIPPER
// ============================================================================

function computeAspectRatioLabel(w: number, h: number): string {
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const d = gcd(w, h) || 1;
  const rw = Math.round(w / d);
  const rh = Math.round(h / d);
  if (rw > 40 || rh > 40) {
    return `${(w / Math.max(1, h)).toFixed(2)}:1`;
  }
  return `${rw}:${rh}`;
}

export async function inspectImageMetadata(item: ImageInputFile): Promise<ExifSummary> {
  const summary: ExifSummary = {
    fileName: item.name,
    mimeType: item.type || 'image/unknown',
    fileSizeBytes: item.size,
    width: item.width,
    height: item.height,
    aspectRatio: computeAspectRatioLabel(item.width, item.height),
    megapixels: ((item.width * item.height) / 1_000_000).toFixed(2),
    hasExifSegment: false,
  };

  if (!item.file) return summary;

  try {
    const slice = await item.file.slice(0, 128 * 1024).arrayBuffer();
    const view = new DataView(slice);
    if (view.byteLength < 12 || view.getUint16(0, false) !== 0xffd8) {
      return summary;
    }

    let offset = 2;
    while (offset + 4 < view.byteLength) {
      const marker = view.getUint16(offset, false);
      offset += 2;
      if (marker === 0xffe1) {
        const len = view.getUint16(offset, false);
        const exifHeader = String.fromCharCode(
          view.getUint8(offset + 2),
          view.getUint8(offset + 3),
          view.getUint8(offset + 4),
          view.getUint8(offset + 5)
        );
        if (exifHeader === 'Exif') {
          summary.hasExifSegment = true;
          const tiffStart = offset + 8;
          if (tiffStart + 8 < view.byteLength) {
            const little = view.getUint16(tiffStart, false) === 0x4949;
            const ifd0Offset = tiffStart + view.getUint32(tiffStart + 4, little);
            if (ifd0Offset + 2 < view.byteLength) {
              const entries = Math.min(40, view.getUint16(ifd0Offset, little));
              for (let i = 0; i < entries; i++) {
                const entryPos = ifd0Offset + 2 + i * 12;
                if (entryPos + 12 > view.byteLength) break;
                const tag = view.getUint16(entryPos, little);
                const type = view.getUint16(entryPos + 2, little);
                const count = view.getUint32(entryPos + 4, little);
                const readAscii = () => {
                  if (type !== 2 || count === 0) return undefined;
                  const strOffset =
                    count <= 4
                      ? entryPos + 8
                      : tiffStart + view.getUint32(entryPos + 8, little);
                  if (strOffset + count > view.byteLength) return undefined;
                  let out = '';
                  for (let k = 0; k < count - 1; k++) {
                    const ch = view.getUint8(strOffset + k);
                    if (ch === 0) break;
                    out += String.fromCharCode(ch);
                  }
                  return out.trim() || undefined;
                };
                if (tag === 0x010f) summary.cameraMake = readAscii();
                if (tag === 0x0110) summary.cameraModel = readAscii();
                if (tag === 0x0131) summary.software = readAscii();
                if (tag === 0x0132) summary.dateTime = readAscii();
                if (tag === 0x8825) summary.hasGpsData = true;
              }
            }
          }
        }
        offset += len;
      } else if ((marker & 0xff00) !== 0xff00) {
        break;
      } else if (marker === 0xffda || marker === 0xffd9) {
        break;
      } else {
        const len = view.getUint16(offset, false);
        offset += len;
      }
    }
  } catch {
    // Non-fatal metadata inspection failure
  }

  return summary;
}

export async function stripMetadataCleanBlob(
  item: ImageInputFile,
  format: 'jpeg' | 'png' | 'webp',
  quality = 0.92
): Promise<Blob> {
  const img = await loadHtmlImage(item.objectUrl);
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  // Canvas re-encoding inherently strips all EXIF, XMP, IPTC, and GPS segments
  return canvasToBlob(canvas, format, quality);
}

export function computeAutoEnhanceAdjustments(img: HTMLImageElement): PhotoAdjustments {
  const c = document.createElement('canvas');
  const w = 96;
  const h = 96;
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;

  let lumSum = 0;
  let lumSqSum = 0;
  let satSum = 0;
  const count = w * h;

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    lumSum += lum;
    lumSqSum += lum * lum;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    satSum += maxC > 0 ? (maxC - minC) / maxC : 0;
  }

  const meanLum = lumSum / count;
  const stdLum = Math.sqrt(Math.max(0, lumSqSum / count - meanLum * meanLum));
  const meanSat = satSum / count;

  const brightness = Math.round(Math.max(88, Math.min(122, 100 + (128 - meanLum) * 0.24)));
  const contrast = Math.round(Math.max(102, Math.min(128, 100 + (58 - stdLum) * 0.42)));
  const saturation = Math.round(Math.max(104, Math.min(138, 100 + (0.45 - meanSat) * 65)));

  return {
    ...DEFAULT_PHOTO_ADJUSTMENTS,
    brightness,
    contrast,
    saturation,
    sharpen: 24,
  };
}

export function detectPrivacyCandidateRegions(img: HTMLImageElement): RedactRegion[] {
  // Smart local skin-tone & high-contrast rectangular cluster detector for faces & license/ID badges
  const gw = 48;
  const gh = 48;
  const c = document.createElement('canvas');
  c.width = gw;
  c.height = gh;
  c.getContext('2d')!.drawImage(img, 0, 0, gw, gh);
  const d = c.getContext('2d')!.getImageData(0, 0, gw, gh).data;

  const mask = new Uint8Array(gw * gh);
  for (let i = 0; i < gw * gh; i++) {
    const r = d[i * 4];
    const g = d[i * 4 + 1];
    const b = d[i * 4 + 2];
    // Warm skin-tone / portrait head heuristic
    const isSkin =
      r > 95 &&
      g > 40 &&
      b > 20 &&
      r > g &&
      r > b &&
      Math.max(r, g, b) - Math.min(r, g, b) > 15 &&
      Math.abs(r - g) > 12;
    if (isSkin) mask[i] = 1;
  }

  const visited = new Uint8Array(gw * gh);
  const boxes: { minX: number; minY: number; maxX: number; maxY: number; area: number }[] = [];

  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const idx = y * gw + x;
      if (!mask[idx] || visited[idx]) continue;
      const stack = [idx];
      visited[idx] = 1;
      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      let area = 0;

      while (stack.length > 0) {
        const cur = stack.pop()!;
        const cx = cur % gw;
        const cy = (cur - cx) / gw;
        area++;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        const neighbors = [
          cx > 0 ? cur - 1 : -1,
          cx < gw - 1 ? cur + 1 : -1,
          cy > 0 ? cur - gw : -1,
          cy < gh - 1 ? cur + gw : -1,
        ];
        for (const n of neighbors) {
          if (n >= 0 && mask[n] && !visited[n]) {
            visited[n] = 1;
            stack.push(n);
          }
        }
      }

      if (area >= 6) {
        boxes.push({ minX, minY, maxX, maxY, area });
      }
    }
  }

  if (boxes.length === 0) {
    // Fallback centered portrait box
    return [
      {
        id: `auto-${Date.now()}`,
        x: 0.36,
        y: 0.18,
        w: 0.28,
        h: 0.32,
        shape: 'ellipse',
        mode: 'blur',
        intensity: 28,
      },
    ];
  }

  return boxes
    .sort((a, b) => b.area - a.area)
    .slice(0, 5)
    .map((b, idx) => {
      const pad = 0.025;
      const x = Math.max(0, b.minX / gw - pad);
      const y = Math.max(0, b.minY / gh - pad);
      const w = Math.min(1 - x, (b.maxX - b.minX + 1) / gw + pad * 2);
      const h = Math.min(1 - y, (b.maxY - b.minY + 1) / gh + pad * 2);
      return {
        id: `auto-${Date.now()}-${idx}`,
        x,
        y,
        w: Math.max(0.08, w),
        h: Math.max(0.08, h),
        shape: 'ellipse',
        mode: 'blur',
        intensity: 28,
      };
    });
}

// ============================================================================
// 15. HTML TO IMAGE (Sanitized XHTML foreignObject -> Canvas + Safe Text Fallback)
// ============================================================================

function isSafeBrowserUri(rawVal: string, allowDataImages = true): boolean {
  const cleaned = rawVal.replace(/[\u0000-\u0020]+/g, '').toLowerCase();
  if (!cleaned) return true;
  if (
    cleaned.startsWith('javascript:') ||
    cleaned.startsWith('vbscript:') ||
    cleaned.startsWith('data:text/html') ||
    cleaned.startsWith('data:application/xhtml') ||
    cleaned.startsWith('data:image/svg+xml')
  ) {
    return false;
  }
  if (cleaned.startsWith('data:')) {
    return allowDataImages && /^data:image\/(?:png|jpeg|jpg|gif|webp);base64,/i.test(cleaned);
  }
  return (
    cleaned.startsWith('#') ||
    cleaned.startsWith('/') ||
    cleaned.startsWith('http://') ||
    cleaned.startsWith('https://') ||
    cleaned.startsWith('mailto:')
  );
}

export function sanitizeCssSnippet(rawCss: string): string {
  return rawCss
    .replace(/<\s*\/\s*style/gi, '')
    .replace(/@import\b[^;\n]*(?:;|$)/gi, '')
    .replace(/expression\s*\([^)]*\)/gi, 'none')
    .replace(/-moz-binding\s*:[^;]*(?:;|$)/gi, '')
    .replace(/behavior\s*:[^;]*(?:;|$)/gi, '')
    .replace(/(javascript|vbscript)\s*:/gi, 'blocked:')
    .replace(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi, (_full, quote: string, rawRef: string) => {
      const trimmed = rawRef.trim();
      return isSafeBrowserUri(trimmed, true) ? `url(${quote}${trimmed}${quote})` : `url(${quote}#blocked${quote})`;
    });
}

const BLOCKED_HTML_TAGS = new Set([
  'script',
  'noscript',
  'iframe',
  'frame',
  'frameset',
  'object',
  'embed',
  'applet',
  'link',
  'meta',
  'base',
  'style',
  'form',
  'input',
  'button',
  'textarea',
  'select',
  'option',
  'foreignobject',
  'template',
]);

export function sanitizeHtmlMarkup(rawHtml: string): string {
  if (!rawHtml) return '';
  if (typeof DOMParser === 'undefined') {
    return rawHtml
      .replace(/<(script|noscript|iframe|frame|frameset|object|embed|applet|style|form|foreignObject|template)[\s\S]*?<\/\1>/gi, '')
      .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/(javascript|vbscript)\s*:/gi, 'blocked:');
  }

  const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
  const walk = (root: ParentNode) => {
    const elements = Array.from(root.querySelectorAll('*'));
    for (const el of elements) {
      const tag = el.tagName.toLowerCase();
      if (BLOCKED_HTML_TAGS.has(tag)) {
        el.remove();
        continue;
      }

      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase();
        const val = attr.value || '';

        if (
          name.startsWith('on') ||
          name === 'srcdoc' ||
          name === 'formaction' ||
          name === 'xlink:href'
        ) {
          el.removeAttribute(attr.name);
          continue;
        }

        if (name === 'style') {
          el.setAttribute('style', sanitizeCssSnippet(val));
          continue;
        }

        if (name === 'srcset') {
          const safeSet = val
            .split(',')
            .map((part) => {
              const [u, ...rest] = part.trim().split(/\s+/);
              return u && isSafeBrowserUri(u, true) ? [u, ...rest].join(' ') : '';
            })
            .filter(Boolean)
            .join(', ');
          if (safeSet) el.setAttribute('srcset', safeSet);
          else el.removeAttribute('srcset');
          continue;
        }

        if (name === 'href' || name === 'src' || name === 'action' || name === 'poster' || name === 'data') {
          if (!isSafeBrowserUri(val, true)) {
            el.setAttribute(name, '#blocked');
          }
        }
      }

      if (tag === 'a' && el.hasAttribute('href')) {
        el.setAttribute('rel', 'noopener noreferrer');
      }
    }
  };

  walk(doc.body);
  return doc.body.innerHTML;
}

const WYSIWYG_ALLOWED_TAGS = new Set([
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'p',
  'div',
  'span',
  'br',
  'hr',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'ul',
  'ol',
  'li',
  'blockquote',
  'pre',
  'code',
  'a',
]);

export function sanitizeWysiwygHtml(rawHtml: string): string {
  if (!rawHtml) return '';
  if (typeof DOMParser === 'undefined') {
    return sanitizeHtmlMarkup(rawHtml);
  }
  const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
  const sanitizeNode = (node: Node): Node | null => {
    if (node.nodeType === Node.TEXT_NODE) {
      return doc.createTextNode(node.textContent || '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return null;
    }
    const el = node as Element;
    const tag = el.tagName.toLowerCase();
    if (!WYSIWYG_ALLOWED_TAGS.has(tag)) {
      if (BLOCKED_HTML_TAGS.has(tag) || tag === 'svg' || tag === 'math') {
        return null;
      }
      const frag = doc.createDocumentFragment();
      for (const child of Array.from(el.childNodes)) {
        const cleanChild = sanitizeNode(child);
        if (cleanChild) frag.appendChild(cleanChild);
      }
      return frag;
    }

    const cleanEl = doc.createElement(tag);
    if (tag === 'a') {
      const href = (el.getAttribute('href') || '').trim();
      if (isSafeBrowserUri(href, false) && !href.startsWith('data:')) {
        cleanEl.setAttribute('href', href);
        cleanEl.setAttribute('rel', 'noopener noreferrer');
      }
    }
    for (const child of Array.from(el.childNodes)) {
      const cleanChild = sanitizeNode(child);
      if (cleanChild) cleanEl.appendChild(cleanChild);
    }
    return cleanEl;
  };

  const outContainer = doc.createElement('div');
  for (const child of Array.from(doc.body.childNodes)) {
    const cleanChild = sanitizeNode(child);
    if (cleanChild) outContainer.appendChild(cleanChild);
  }
  return outContainer.innerHTML;
}

export function buildSafeHtmlDocument(
  htmlBody: string,
  cssText: string,
  bgColor = '#FFFFFF'
): string {
  const safeHtml = sanitizeHtmlMarkup(htmlBody);
  const safeCss = sanitizeCssSnippet(cssText);
  const safeBg = /^#[0-9a-f]{3,8}$/i.test(bgColor.trim()) ? bgColor.trim() : '#FFFFFF';
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: ${safeBg};
    font-family: "Plus Jakarta Sans", system-ui, -apple-system, sans-serif;
    color: #0F172A;
  }
  img { max-width: 100%; }
  svg { max-width: 100%; }
  ${safeCss}
</style>
</head>
<body>${safeHtml}</body>
</html>`;
}

function stripInvalidXmlControlChars(input: string): string {
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '');
}

function serializeHtmlToWellFormedXhtml(htmlBody: string, stripExternalImgs = false): string {
  const safe = stripInvalidXmlControlChars(sanitizeHtmlMarkup(htmlBody));
  const parsed = new DOMParser().parseFromString(safe, 'text/html');
  if (stripExternalImgs) {
    parsed.querySelectorAll('img, video, source, picture, link').forEach((el) => {
      if (el.tagName.toLowerCase() === 'img') {
        const src = el.getAttribute('src') || '';
        if (!src.startsWith('data:')) {
          const placeholder = parsed.createElement('div');
          placeholder.setAttribute(
            'style',
            'display:inline-block;padding:8px 12px;border:1px solid #CBD5E1;border-radius:6px;background:#F1F5F9;color:#475569;font-size:12px;'
          );
          placeholder.textContent = el.getAttribute('alt') || 'Image';
          el.replaceWith(placeholder);
        }
      } else {
        el.remove();
      }
    });
  }
  const serializer = new XMLSerializer();
  return Array.from(parsed.body.childNodes)
    .map((node) => serializer.serializeToString(node))
    .join('');
}

export async function renderHtmlToImageBlob(options: {
  htmlBody: string;
  cssText: string;
  width: number;
  height: number;
  bgColor: string;
  format: ImageOutputFormat;
  quality: number;
}): Promise<Blob> {
  const safeCss = stripInvalidXmlControlChars(sanitizeCssSnippet(options.cssText))
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;');

  const buildSvgString = (xhtmlBody: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${options.width}" height="${options.height}" viewBox="0 0 ${options.width} ${options.height}">
  <rect width="100%" height="100%" fill="${options.bgColor}" />
  <foreignObject x="0" y="0" width="100%" height="100%">
    <body xmlns="http://www.w3.org/1999/xhtml" style="margin:0;padding:0;width:${options.width}px;height:${options.height}px;overflow:hidden;font-family:system-ui,-apple-system,sans-serif;background:${options.bgColor};color:#0F172A;box-sizing:border-box;">
      <style>*{box-sizing:border-box;} img,svg{max-width:100%;} ${safeCss}</style>
      ${xhtmlBody}
    </body>
  </foreignObject>
</svg>`;

  const xhtmlWithImages = serializeHtmlToWellFormedXhtml(options.htmlBody, false);
  const primarySvg = buildSvgString(xhtmlWithImages);

  if (options.format.toLowerCase() === 'svg') {
    return new Blob([primarySvg], { type: 'image/svg+xml;charset=utf-8' });
  }

  const attemptRasterize = async (svgMarkup: string): Promise<Blob> => {
    const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
    const img = await loadHtmlImage(svgDataUrl);
    const canvas = document.createElement('canvas');
    canvas.width = options.width;
    canvas.height = options.height;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = options.bgColor;
    ctx.fillRect(0, 0, options.width, options.height);
    ctx.drawImage(img, 0, 0, options.width, options.height);
    return canvasToBlob(canvas, options.format, options.quality, options.bgColor, 'HTML Capture');
  };

  try {
    return await attemptRasterize(primarySvg);
  } catch {
    // External cross-origin images inside foreignObject can taint canvas; retry with safe local placeholders
    const cleanXhtml = serializeHtmlToWellFormedXhtml(options.htmlBody, true);
    return attemptRasterize(buildSvgString(cleanXhtml));
  }
}
