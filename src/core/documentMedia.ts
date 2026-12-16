import { generateId } from './quoteUtils';
import { FIELD_LIMITS, type QuoteAttachment, type SessionAttachment } from './types';

const utf8Encoder = new TextEncoder();

export function getUtf8ByteLength(text: string): number {
  return utf8Encoder.encode(text).length;
}

function getBase64DecodedByteLength(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return getUtf8ByteLength(dataUrl);
  const payload = dataUrl.slice(commaIdx + 1).trim();
  const padding = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((payload.length * 3) / 4) - padding);
}

export function validateHttpsUrl(
  rawUrl: string,
  maxLength: number = FIELD_LIMITS.maxAttachmentUrlChars
): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > maxLength) return null;
  if (/[\s\u0000-\u001F\u007F]/.test(trimmed)) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username !== '' || parsed.password !== '') return null;
    const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
    if (!host || !host.includes('.') || host.startsWith('.') || host.endsWith('.')) {
      return null;
    }
    const normalized = parsed.toString();
    if (normalized.length > maxLength) return null;
    return normalized;
  } catch {
    return null;
  }
}

export function isSafeLegacyDataUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('data:')) return false;
  if (/^data:text\/html/i.test(trimmed)) return false;
  return /^data:[a-z0-9.+-]+\/[a-z0-9.+-]+(?:;[a-z0-9.+-]+=[^;,]+)*;base64,[a-z0-9+/=\s]+$/i.test(
    trimmed
  );
}

export function isSafePersistedLogoUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('blob:')) return false;
  if (validateHttpsUrl(trimmed, FIELD_LIMITS.maxLogoChars)) return true;
  if (/^data:image\/(jpeg|webp|png|gif|svg\+xml);base64,/i.test(trimmed)) {
    return getUtf8ByteLength(trimmed) <= 300000;
  }
  return false;
}

export function getDisplayHostFromUrl(rawUrl: string): string | null {
  const safe = validateHttpsUrl(rawUrl);
  if (!safe) return null;
  try {
    return new URL(safe).hostname;
  } catch {
    return null;
  }
}

function isImageFile(file: File): boolean {
  if (file.type.startsWith('image/')) return true;
  return /\.(png|jpe?g|webp|gif|svg|bmp|ico|avif)$/i.test(file.name);
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('INVALID_IMAGE_TYPE'));
    };
    img.src = objectUrl;
  });
}

/**
 * Compresses any local logo image client-side strictly to WebP or JPEG data URL,
 * enforcing a maximum size of 200 KB without using Firebase Storage.
 */
export async function compressLogoToDataUrl(file: File): Promise<string> {
  if (!isImageFile(file)) {
    throw new Error('INVALID_IMAGE_TYPE');
  }
  if (file.size > FIELD_LIMITS.maxLogoInputBytes) {
    throw new Error('LOGO_TOO_LARGE');
  }

  const img = await loadImageFromFile(file);
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;
  if (!srcWidth || !srcHeight) {
    throw new Error('INVALID_IMAGE_TYPE');
  }

  const maxWidth = 480;
  const maxHeight = 200;
  let scale = Math.min(1, maxWidth / srcWidth, maxHeight / srcHeight);

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('CANVAS_UNAVAILABLE');
  }

  const candidateFormats: Array<{ mime: 'image/webp' | 'image/jpeg'; quality: number }> = [
    { mime: 'image/webp', quality: 0.88 },
    { mime: 'image/webp', quality: 0.76 },
    { mime: 'image/jpeg', quality: 0.85 },
    { mime: 'image/webp', quality: 0.62 },
    { mime: 'image/jpeg', quality: 0.7 },
    { mime: 'image/jpeg', quality: 0.52 },
    { mime: 'image/jpeg', quality: 0.38 },
  ];

  for (let step = 0; step < 6; step++) {
    const w = Math.max(40, Math.round(srcWidth * scale));
    const h = Math.max(40, Math.round(srcHeight * scale));
    canvas.width = w;
    canvas.height = h;

    for (const fmt of candidateFormats) {
      if (fmt.mime === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
      } else {
        ctx.clearRect(0, 0, w, h);
      }
      ctx.drawImage(img, 0, 0, w, h);

      const dataUrl = canvas.toDataURL(fmt.mime, fmt.quality);
      // Guard against browsers that silently fall back to image/png for unsupported encoders
      if (!dataUrl.startsWith(`data:${fmt.mime};`)) {
        continue;
      }

      if (
        getUtf8ByteLength(dataUrl) <= FIELD_LIMITS.maxLogoDataBytes &&
        getBase64DecodedByteLength(dataUrl) <= FIELD_LIMITS.maxLogoDataBytes
      ) {
        return dataUrl;
      }
    }

    scale *= 0.72;
  }

  throw new Error('LOGO_TOO_LARGE');
}

export function createHttpsAttachment(params: {
  name: string;
  url: string;
}): QuoteAttachment {
  const safeUrl = validateHttpsUrl(params.url);
  if (!safeUrl) {
    throw new Error('INVALID_HTTPS_URL');
  }

  const trimmedName = params.name.trim();
  let resolvedName = trimmedName;
  if (!resolvedName) {
    try {
      const parsed = new URL(safeUrl);
      const lastSeg = parsed.pathname.split('/').filter(Boolean).pop();
      resolvedName = lastSeg ? decodeURIComponent(lastSeg) : parsed.hostname;
    } catch {
      resolvedName = safeUrl;
    }
  }

  return {
    id: generateId('att'),
    name: resolvedName.slice(0, 200),
    size: 0,
    contentType: 'text/uri-list',
    storagePath: '',
    downloadUrl: safeUrl,
    uploadedAt: new Date().toISOString(),
  };
}

export function createSessionAttachment(file: File): SessionAttachment {
  return {
    id: generateId('tmpatt'),
    name: (file.name || 'file').slice(0, 200),
    size: Number(file.size) || 0,
    contentType: file.type || 'application/octet-stream',
    objectUrl: URL.createObjectURL(file),
    addedAt: new Date().toISOString(),
  };
}

/**
 * Estimates the serialized Firestore document size in bytes (including field names,
 * UTF-8 strings, primitives, nested arrays/maps, and Firestore document overhead).
 */
export function estimateFirestoreValueBytes(value: unknown): number {
  if (value === null || value === undefined) return 1;
  if (typeof value === 'boolean') return 1;
  if (typeof value === 'number') return 8;
  if (typeof value === 'string') return getUtf8ByteLength(value) + 1;
  if (value instanceof Date) return 8;
  if (Array.isArray(value)) {
    let total = 0;
    for (const item of value) {
      total += estimateFirestoreValueBytes(item);
    }
    return total;
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    // Firestore FieldValue sentinels (e.g. serverTimestamp) serialize as 8-byte timestamps
    if ('_methodName' in record) {
      return 8;
    }
    let total = 0;
    for (const [k, v] of Object.entries(record)) {
      total += getUtf8ByteLength(k) + 1 + estimateFirestoreValueBytes(v);
    }
    return total;
  }
  return 16;
}

export function estimateFirestoreDocumentBytes(
  documentPath: string,
  fields: Record<string, unknown>
): number {
  const pathSegments = documentPath.split('/').filter(Boolean);
  let pathBytes = 16;
  for (const seg of pathSegments) {
    pathBytes += getUtf8ByteLength(seg) + 1;
  }
  return pathBytes + 32 + estimateFirestoreValueBytes(fields);
}
