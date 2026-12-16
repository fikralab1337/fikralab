import {
  createDefaultQrConfig,
  createDefaultQrFields,
  getDynamicQrBaseUrl,
  normalizeQrType,
} from './qrEngine';
import type { CustomSocialLink, QrStudioConfig } from './qrTypes';

const STORAGE_KEY_PREFIX = 'fikralab.qrCodes.v1.';
const MAX_SAVED_QRS = 50;
const LOGO_INPUT_MAX_BYTES = 10 * 1024 * 1024;

type QrVaultMirror = (uid: string, items: QrStudioConfig[]) => void;
let qrVaultMirror: QrVaultMirror | null = null;

export function setQrVaultMirror(mirror: QrVaultMirror | null): void {
  qrVaultMirror = mirror;
}

export function normalizeLoadedQrConfig(raw: Partial<QrStudioConfig>): QrStudioConfig {
  const base = createDefaultQrConfig();
  const normalizedType = raw.type ? normalizeQrType(raw.type) : base.type;
  const rawCustomLinks = Array.isArray(raw.fields?.socialCustomLinks)
    ? raw.fields.socialCustomLinks
        .filter((item): item is CustomSocialLink => Boolean(item && typeof item === 'object'))
        .slice(0, 15)
        .map((item, idx) => ({
          id: typeof item.id === 'string' && item.id.trim() ? item.id.slice(0, 64) : `custom_${idx}`,
          label: typeof item.label === 'string' ? item.label.slice(0, 60) : '',
          url: typeof item.url === 'string' ? item.url.slice(0, 500) : '',
        }))
    : [];
  return {
    ...base,
    ...raw,
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id : base.id,
    type: normalizedType,
    isDynamic: Boolean(raw.isDynamic),
    active: raw.active !== false,
    dynamicBaseUrl: raw.dynamicBaseUrl || getDynamicQrBaseUrl(),
    fields: {
      ...createDefaultQrFields(),
      ...(raw.fields ?? {}),
      socialCustomLinks: rawCustomLinks,
    },
    colors: {
      ...base.colors,
      ...(raw.colors ?? {}),
    },
    logo: {
      ...base.logo,
      ...(raw.logo ?? {}),
    },
    design: {
      ...base.design,
      ...(raw.design ?? {}),
    },
    sizePx: typeof raw.sizePx === 'number' ? raw.sizePx : base.sizePx,
    updatedAt: raw.updatedAt || base.updatedAt,
  };
}

export function loadSavedQrCodes(uid: string): QrStudioConfig[] {
  if (!uid || typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => normalizeLoadedQrConfig(item as Partial<QrStudioConfig>));
  } catch {
    return [];
  }
}

export function replaceSavedQrCodesSilent(uid: string, items: QrStudioConfig[]): QrStudioConfig[] {
  if (!uid || typeof localStorage === 'undefined') return items;
  const normalized = items
    .map((item) => normalizeLoadedQrConfig(item))
    .slice(0, MAX_SAVED_QRS);
  try {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}${uid}`, JSON.stringify(normalized));
  } catch {
    // ignore quota errors
  }
  return normalized;
}

export function saveQrCodeToLibrary(uid: string, item: QrStudioConfig): QrStudioConfig[] {
  if (!uid || typeof localStorage === 'undefined') return [];
  const current = loadSavedQrCodes(uid);
  const updatedItem: QrStudioConfig = {
    ...item,
    updatedAt: new Date().toISOString(),
  };
  const exists = current.some((q) => q.id === updatedItem.id);
  const next = exists
    ? current.map((q) => (q.id === updatedItem.id ? updatedItem : q))
    : [updatedItem, ...current];
  const capped = next.slice(0, MAX_SAVED_QRS);
  try {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}${uid}`, JSON.stringify(capped));
  } catch {
    // ignore quota errors
  }
  qrVaultMirror?.(uid, capped);
  return capped;
}

export function deleteQrCodeFromLibrary(uid: string, id: string): QrStudioConfig[] {
  if (!uid || typeof localStorage === 'undefined') return [];
  const next = loadSavedQrCodes(uid).filter((q) => q.id !== id);
  try {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}${uid}`, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  qrVaultMirror?.(uid, next);
  return next;
}

export function compressQrLogoToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const validTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
    if (!validTypes.includes(file.type)) {
      reject(new Error('LOGO_INVALID_TYPE'));
      return;
    }
    if (file.size > LOGO_INPUT_MAX_BYTES) {
      reject(new Error('LOGO_TOO_LARGE'));
      return;
    }

    if (file.type === 'image/svg+xml') {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          reject(new Error('LOGO_INVALID_TYPE'));
        }
      };
      reader.onerror = () => reject(new Error('LOGO_INVALID_TYPE'));
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 280;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w >= h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('LOGO_INVALID_TYPE'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('LOGO_INVALID_TYPE'));
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      } else {
        reject(new Error('LOGO_INVALID_TYPE'));
      }
    };
    reader.onerror = () => reject(new Error('LOGO_INVALID_TYPE'));
    reader.readAsDataURL(file);
  });
}
