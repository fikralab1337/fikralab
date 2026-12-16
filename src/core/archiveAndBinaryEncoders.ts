/**
 * Pure TypeScript offline encoders for raster, vector, archive, document, audio, CAD, and video formats.
 */

// ============================================================================
// CRC32 + PURE TS ZIP BUILDER (Supports .zip, .cbz, .jar, .epub)
// ============================================================================

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export interface ArchiveEntry {
  name: string;
  data: Uint8Array;
}

export function buildZipBlob(entries: ArchiveEntry[], mime = 'application/zip'): Blob {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = entry.data;
    const crc = crc32(data);

    // Local File Header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // STORE (0)
    lv.setUint16(10, 0, true); // mod time
    lv.setUint16(12, 0x5421, true); // mod date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, data);

    // Central Directory Header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  let centralSize = 0;
  for (const part of centralParts) centralSize += part.length;

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...localParts, ...centralParts, eocd] as BlobPart[], { type: mime });
}

// ============================================================================
// POSIX USTAR .TAR & .TAR.GZ BUILDER
// ============================================================================

export function buildTarBytes(entries: ArchiveEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const blocks: Uint8Array[] = [];

  for (const entry of entries) {
    const header = new Uint8Array(512);
    const nameBytes = encoder.encode(entry.name.slice(0, 99));
    header.set(nameBytes, 0);
    header.set(encoder.encode('0000644\0'), 100);
    header.set(encoder.encode('0000000\0'), 108);
    header.set(encoder.encode('0000000\0'), 116);
    const sizeOct = entry.data.length.toString(8).padStart(11, '0') + '\0';
    header.set(encoder.encode(sizeOct), 124);
    const mtimeOct = Math.floor(Date.now() / 1000).toString(8).padStart(11, '0') + '\0';
    header.set(encoder.encode(mtimeOct), 136);
    // Checksum placeholder spaces
    for (let i = 148; i < 156; i++) header[i] = 32;
    header[156] = 48; // '0' regular file
    header.set(encoder.encode('ustar\0'), 257);
    header.set(encoder.encode('00'), 263);

    let sum = 0;
    for (let i = 0; i < 512; i++) sum += header[i];
    const cksumOct = sum.toString(8).padStart(6, '0') + '\0 ';
    header.set(encoder.encode(cksumOct), 148);

    blocks.push(header);
    blocks.push(entry.data);
    const rem = entry.data.length % 512;
    if (rem !== 0) {
      blocks.push(new Uint8Array(512 - rem));
    }
  }

  blocks.push(new Uint8Array(1024));
  let totalLen = 0;
  for (const b of blocks) totalLen += b.length;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const b of blocks) {
    out.set(b, pos);
    pos += b.length;
  }
  return out;
}

export async function gzipBytes(bytes: Uint8Array): Promise<Uint8Array> {
  if (typeof CompressionStream === 'undefined') {
    return bytes;
  }
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream('gzip'));
  const ab = await new Response(stream).arrayBuffer();
  return new Uint8Array(ab);
}

// ============================================================================
// RASTER BINARY ENCODERS: BMP, TGA, TIFF, PSD, PPM/PGM/PBM, XBM
// ============================================================================

export function encodeBmpBlob(canvas: HTMLCanvasElement): Blob {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d')!;
  const rgba = ctx.getImageData(0, 0, w, h).data;
  const rowSize = Math.floor((24 * w + 31) / 32) * 4;
  const pixelBytes = rowSize * h;
  const fileSize = 54 + pixelBytes;
  const out = new Uint8Array(fileSize);
  const view = new DataView(out.buffer);

  out[0] = 0x42; // 'B'
  out[1] = 0x4d; // 'M'
  view.setUint32(2, fileSize, true);
  view.setUint32(10, 54, true);
  view.setUint32(14, 40, true); // DIB header size
  view.setInt32(18, w, true);
  view.setInt32(22, h, true);
  view.setUint16(26, 1, true); // planes
  view.setUint16(28, 24, true); // 24bpp
  view.setUint32(34, pixelBytes, true);

  for (let y = 0; y < h; y++) {
    const srcY = h - 1 - y; // BMP bottom-up
    const rowOff = 54 + y * rowSize;
    for (let x = 0; x < w; x++) {
      const sOff = (srcY * w + x) * 4;
      const dOff = rowOff + x * 3;
      out[dOff] = rgba[sOff + 2]; // B
      out[dOff + 1] = rgba[sOff + 1]; // G
      out[dOff + 2] = rgba[sOff]; // R
    }
  }
  return new Blob([out], { type: 'image/bmp' });
}

export function encodeTgaBlob(canvas: HTMLCanvasElement): Blob {
  const w = canvas.width;
  const h = canvas.height;
  const rgba = canvas.getContext('2d')!.getImageData(0, 0, w, h).data;
  const out = new Uint8Array(18 + w * h * 4);
  const view = new DataView(out.buffer);
  out[2] = 2; // uncompressed true-color
  view.setUint16(12, w, true);
  view.setUint16(14, h, true);
  out[16] = 32; // 32-bit BGRA
  out[17] = 0x28; // top-down origin + 8 alpha bits

  for (let i = 0; i < w * h; i++) {
    const s = i * 4;
    const d = 18 + s;
    out[d] = rgba[s + 2];
    out[d + 1] = rgba[s + 1];
    out[d + 2] = rgba[s];
    out[d + 3] = rgba[s + 3];
  }
  return new Blob([out], { type: 'image/x-tga' });
}

export function encodeTiffBlob(canvas: HTMLCanvasElement): Blob {
  const w = canvas.width;
  const h = canvas.height;
  const rgba = canvas.getContext('2d')!.getImageData(0, 0, w, h).data;
  const rgbLen = w * h * 3;
  const ifdEntries = 9;
  const headerSize = 8;
  const pixelOffset = headerSize;
  const bpsOffset = pixelOffset + rgbLen;
  const ifdOffset = bpsOffset + 6;
  const totalSize = ifdOffset + 2 + ifdEntries * 12 + 4;

  const out = new Uint8Array(totalSize);
  const view = new DataView(out.buffer);

  // Little-endian TIFF header "II" + 42
  out[0] = 0x49;
  out[1] = 0x49;
  view.setUint16(2, 42, true);
  view.setUint32(4, ifdOffset, true);

  for (let i = 0; i < w * h; i++) {
    const s = i * 4;
    const d = pixelOffset + i * 3;
    out[d] = rgba[s];
    out[d + 1] = rgba[s + 1];
    out[d + 2] = rgba[s + 2];
  }

  // BitsPerSample [8,8,8]
  view.setUint16(bpsOffset, 8, true);
  view.setUint16(bpsOffset + 2, 8, true);
  view.setUint16(bpsOffset + 4, 8, true);

  view.setUint16(ifdOffset, ifdEntries, true);
  let pos = ifdOffset + 2;
  const writeTag = (tag: number, type: number, count: number, val: number) => {
    view.setUint16(pos, tag, true);
    view.setUint16(pos + 2, type, true);
    view.setUint32(pos + 4, count, true);
    view.setUint32(pos + 8, val, true);
    pos += 12;
  };
  writeTag(256, 4, 1, w); // ImageWidth
  writeTag(257, 4, 1, h); // ImageLength
  writeTag(258, 3, 3, bpsOffset); // BitsPerSample
  writeTag(259, 3, 1, 1); // Compression = None
  writeTag(262, 3, 1, 2); // Photometric = RGB
  writeTag(273, 4, 1, pixelOffset); // StripOffsets
  writeTag(277, 3, 1, 3); // SamplesPerPixel
  writeTag(278, 4, 1, h); // RowsPerStrip
  writeTag(279, 4, 1, rgbLen); // StripByteCounts
  view.setUint32(pos, 0, true); // Next IFD = 0

  return new Blob([out], { type: 'image/tiff' });
}

export function encodePsdBlob(canvas: HTMLCanvasElement): Blob {
  // Adobe Photoshop PSD (Version 1, 3-channel RGB planar uncompressed composite)
  const w = canvas.width;
  const h = canvas.height;
  const rgba = canvas.getContext('2d')!.getImageData(0, 0, w, h).data;
  const planePixels = w * h;
  // 26 header + 4 colorModeLen + 4 imgResourcesLen + 4 layerMaskLen + 2 compression(0) + 3*planePixels
  const out = new Uint8Array(26 + 4 + 4 + 4 + 2 + planePixels * 3);
  const view = new DataView(out.buffer);
  out.set([0x38, 0x42, 0x50, 0x53], 0); // "8BPS"
  view.setUint16(4, 1, false); // version 1
  view.setUint16(12, 3, false); // 3 channels (R,G,B)
  view.setUint32(14, h, false);
  view.setUint32(18, w, false);
  view.setUint16(22, 8, false); // depth 8-bit
  view.setUint16(24, 3, false); // RGB color mode
  // lengths at 26, 30, 34 already 0; compression at 38 already 0 (raw)
  const start = 40;
  for (let i = 0; i < planePixels; i++) {
    const s = i * 4;
    out[start + i] = rgba[s];
    out[start + planePixels + i] = rgba[s + 1];
    out[start + planePixels * 2 + i] = rgba[s + 2];
  }
  return new Blob([out], { type: 'image/vnd.adobe.photoshop' });
}

export function encodeNetpbmBlob(
  canvas: HTMLCanvasElement,
  kind: 'ppm' | 'pgm' | 'pbm' | 'pnm' | 'pam'
): Blob {
  const w = canvas.width;
  const h = canvas.height;
  const rgba = canvas.getContext('2d')!.getImageData(0, 0, w, h).data;
  const enc = new TextEncoder();

  if (kind === 'pgm') {
    const hdr = enc.encode(`P5\n${w} ${h}\n255\n`);
    const body = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const s = i * 4;
      body[i] = Math.round(0.299 * rgba[s] + 0.587 * rgba[s + 1] + 0.114 * rgba[s + 2]);
    }
    return new Blob([hdr, body], { type: 'image/x-portable-graymap' });
  }

  if (kind === 'pbm') {
    const lines = [`P1\n${w} ${h}\n`];
    for (let y = 0; y < h; y++) {
      const row: string[] = [];
      for (let x = 0; x < w; x++) {
        const s = (y * w + x) * 4;
        const lum = 0.299 * rgba[s] + 0.587 * rgba[s + 1] + 0.114 * rgba[s + 2];
        row.push(lum < 128 ? '1' : '0');
      }
      lines.push(row.join(' ') + '\n');
    }
    return new Blob(lines, { type: 'image/x-portable-bitmap' });
  }

  if (kind === 'pam') {
    const hdr = enc.encode(
      `P7\nWIDTH ${w}\nHEIGHT ${h}\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n`
    );
    return new Blob([hdr, rgba], { type: 'image/x-portable-arbitrarymap' });
  }

  const hdr = enc.encode(`P6\n${w} ${h}\n255\n`);
  const body = new Uint8Array(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    const s = i * 4;
    const d = i * 3;
    body[d] = rgba[s];
    body[d + 1] = rgba[s + 1];
    body[d + 2] = rgba[s + 2];
  }
  return new Blob([hdr, body], { type: 'image/x-portable-pixmap' });
}

export function encodeXbmBlob(canvas: HTMLCanvasElement): Blob {
  const w = Math.min(256, canvas.width);
  const h = Math.min(256, canvas.height);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d')!.drawImage(canvas, 0, 0, w, h);
  const rgba = c.getContext('2d')!.getImageData(0, 0, w, h).data;
  const bytesPerRow = Math.ceil(w / 8);
  const hexVals: string[] = [];

  for (let y = 0; y < h; y++) {
    for (let bx = 0; bx < bytesPerRow; bx++) {
      let byte = 0;
      for (let bit = 0; bit < 8; bit++) {
        const x = bx * 8 + bit;
        if (x < w) {
          const s = (y * w + x) * 4;
          const lum = 0.299 * rgba[s] + 0.587 * rgba[s + 1] + 0.114 * rgba[s + 2];
          if (lum < 128) byte |= 1 << bit;
        }
      }
      hexVals.push(`0x${byte.toString(16).padStart(2, '0')}`);
    }
  }

  const xbm = `#define fikralab_width ${w}\n#define fikralab_height ${h}\nstatic unsigned char fikralab_bits[] = {\n  ${hexVals.join(', ')}\n};\n`;
  return new Blob([xbm], { type: 'image/x-xbitmap' });
}

// ============================================================================
// POSTSCRIPT (.eps / .ps), CAD (.dxf), AUDIO (.wav), SPREADSHEET (.csv), VIDEO
// ============================================================================

export function encodeEpsBlob(canvas: HTMLCanvasElement): Blob {
  const maxDim = 640;
  const scale = Math.min(1, maxDim / Math.max(canvas.width, canvas.height));
  const w = Math.max(1, Math.round(canvas.width * scale));
  const h = Math.max(1, Math.round(canvas.height * scale));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(canvas, 0, 0, w, h);
  const rgba = ctx.getImageData(0, 0, w, h).data;

  const lines: string[] = [
    '%!PS-Adobe-3.0 EPSF-3.0',
    `%%BoundingBox: 0 0 ${w} ${h}`,
    '%%Creator: FikraLab Image Studio',
    'gsave',
    `${w} ${h} scale`,
    `${w} ${h} 8 [${w} 0 0 -${h} 0 ${h}]`,
    '{ currentfile 3 string readhexstring pop } false 3 colorimage',
  ];

  let rowHex = '';
  for (let i = 0; i < w * h; i++) {
    const s = i * 4;
    rowHex +=
      rgba[s].toString(16).padStart(2, '0') +
      rgba[s + 1].toString(16).padStart(2, '0') +
      rgba[s + 2].toString(16).padStart(2, '0');
    if (rowHex.length >= 72) {
      lines.push(rowHex);
      rowHex = '';
    }
  }
  if (rowHex) lines.push(rowHex);
  lines.push('grestore', 'showpage', '%%EOF');
  return new Blob([lines.join('\n')], { type: 'application/postscript' });
}

export function encodeDxfBlob(canvas: HTMLCanvasElement): Blob {
  const w = canvas.width;
  const h = canvas.height;
  // Vectorize outer bounding box + quantized brightness contour rectangles
  const gridW = 32;
  const gridH = Math.max(8, Math.round((gridW * h) / Math.max(1, w)));
  const c = document.createElement('canvas');
  c.width = gridW;
  c.height = gridH;
  c.getContext('2d')!.drawImage(canvas, 0, 0, gridW, gridH);
  const rgba = c.getContext('2d')!.getImageData(0, 0, gridW, gridH).data;

  const entities: string[] = [];
  const addLine = (x1: number, y1: number, x2: number, y2: number, layer = 'OUTLINE') => {
    entities.push(
      '0', 'LINE', '8', layer,
      '10', x1.toFixed(2), '20', y1.toFixed(2),
      '11', x2.toFixed(2), '21', y2.toFixed(2)
    );
  };

  // Frame border
  addLine(0, 0, w, 0, 'FRAME');
  addLine(w, 0, w, h, 'FRAME');
  addLine(w, h, 0, h, 'FRAME');
  addLine(0, h, 0, 0, 'FRAME');

  const cellW = w / gridW;
  const cellH = h / gridH;
  for (let y = 0; y < gridH; y++) {
    for (let x = 0; x < gridW; x++) {
      const s = (y * gridW + x) * 4;
      const lum = 0.299 * rgba[s] + 0.587 * rgba[s + 1] + 0.114 * rgba[s + 2];
      if (lum < 140) {
        const px = x * cellW;
        const py = (gridH - 1 - y) * cellH;
        addLine(px, py, px + cellW, py, 'CONTOUR');
        addLine(px + cellW, py, px + cellW, py + cellH, 'CONTOUR');
      }
    }
  }

  const dxf = [
    '0', 'SECTION', '2', 'HEADER', '0', 'ENDSEC',
    '0', 'SECTION', '2', 'ENTITIES',
    ...entities,
    '0', 'ENDSEC', '0', 'EOF',
  ].join('\n');
  return new Blob([dxf], { type: 'application/dxf' });
}

export function encodeWavSonificationBlob(canvas: HTMLCanvasElement): Blob {
  // Generates a crisp 2-second PCM WAV representing the image's column-by-column luminance spectrum
  const sampleRate = 22050;
  const durationSec = 2;
  const totalSamples = sampleRate * durationSec;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 32;
  c.getContext('2d')!.drawImage(canvas, 0, 0, 128, 32);
  const rgba = c.getContext('2d')!.getImageData(0, 0, 128, 32).data;

  const colLums: number[] = [];
  for (let x = 0; x < 128; x++) {
    let sum = 0;
    for (let y = 0; y < 32; y++) {
      const s = (y * 128 + x) * 4;
      sum += 0.299 * rgba[s] + 0.587 * rgba[s + 1] + 0.114 * rgba[s + 2];
    }
    colLums.push(sum / (32 * 255));
  }

  const dataLen = totalSamples * 2;
  const out = new Uint8Array(44 + dataLen);
  const view = new DataView(out.buffer);
  const enc = new TextEncoder();
  out.set(enc.encode('RIFF'), 0);
  view.setUint32(4, 36 + dataLen, true);
  out.set(enc.encode('WAVE'), 8);
  out.set(enc.encode('fmt '), 12);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  out.set(enc.encode('data'), 36);
  view.setUint32(40, dataLen, true);

  let phase = 0;
  for (let i = 0; i < totalSamples; i++) {
    const colIdx = Math.min(127, Math.floor((i / totalSamples) * 128));
    const freq = 220 + colLums[colIdx] * 660;
    phase += (2 * Math.PI * freq) / sampleRate;
    const sample = Math.round(Math.sin(phase) * 0.35 * 32767);
    view.setInt16(44 + i * 2, sample, true);
  }
  return new Blob([out], { type: 'audio/wav' });
}

export function encodeCsvPaletteBlob(canvas: HTMLCanvasElement): Blob {
  const w = 16;
  const h = 16;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d')!.drawImage(canvas, 0, 0, w, h);
  const rgba = c.getContext('2d')!.getImageData(0, 0, w, h).data;
  const rows = ['x,y,r,g,b,a,hex'];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const s = (y * w + x) * 4;
      const r = rgba[s];
      const g = rgba[s + 1];
      const b = rgba[s + 2];
      const a = rgba[s + 3];
      const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
      rows.push(`${x},${y},${r},${g},${b},${a},${hex}`);
    }
  }
  return new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' });
}

export async function encodeEpubBlob(canvas: HTMLCanvasElement, title: string): Promise<Blob> {
  const pngBlob = await new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b ?? new Blob()), 'image/png')
  );
  const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
  const enc = new TextEncoder();
  const safeTitle = title.replace(/[<>&"']/g, '');

  const containerXml = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`;

  const contentOpf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="uid">fikralab-image-${Date.now()}</dc:identifier>
    <dc:title>${safeTitle}</dc:title>
    <dc:language>en</dc:language>
  </metadata>
  <manifest>
    <item id="page1" href="page.xhtml" media-type="application/xhtml+xml"/>
    <item id="img1" href="image.png" media-type="image/png"/>
  </manifest>
  <spine>
    <itemref idref="page1"/>
  </spine>
</package>`;

  const pageXhtml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml">
<head><title>${safeTitle}</title></head>
<body style="margin:0;padding:16px;text-align:center;">
  <img src="image.png" alt="${safeTitle}" style="max-width:100%;height:auto;" />
</body>
</html>`;

  return buildZipBlob(
    [
      { name: 'mimetype', data: enc.encode('application/epub+zip') },
      { name: 'META-INF/container.xml', data: enc.encode(containerXml) },
      { name: 'OEBPS/content.opf', data: enc.encode(contentOpf) },
      { name: 'OEBPS/page.xhtml', data: enc.encode(pageXhtml) },
      { name: 'OEBPS/image.png', data: pngBytes },
    ],
    'application/epub+zip'
  );
}

export async function encodeVideoClipBlob(
  canvas: HTMLCanvasElement,
  mimeType: string
): Promise<Blob | null> {
  if (
    typeof MediaRecorder === 'undefined' ||
    typeof canvas.captureStream !== 'function'
  ) {
    return null;
  }
  const preferred = MediaRecorder.isTypeSupported(mimeType)
    ? mimeType
    : MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : MediaRecorder.isTypeSupported('video/webm')
        ? 'video/webm'
        : '';
  if (!preferred) return null;

  return new Promise<Blob>((resolve) => {
    const stream = canvas.captureStream(15);
    const recorder = new MediaRecorder(stream, { mimeType: preferred });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      resolve(new Blob(chunks, { type: preferred }));
    };
    recorder.start();
    // Redraw subtly to emit frames cleanly for ~900ms
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.save();
      ctx.fillRect(0, 0, 0.01, 0.01);
      ctx.restore();
    }
    window.setTimeout(() => {
      if (recorder.state !== 'inactive') recorder.stop();
    }, 850);
  });
}
