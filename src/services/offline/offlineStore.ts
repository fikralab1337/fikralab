import { getDesktopBridge } from '../../core/platform';
import {
  loadSavedQrCodes,
  replaceSavedQrCodesSilent,
  setQrVaultMirror,
} from '../../core/qrStorage';
import type { QrStudioConfig } from '../../core/qrTypes';
import {
  loadUserResumes,
  replaceUserResumesSilent,
  setResumeVaultMirror,
} from '../../core/resumeStorage';
import type { ResumeDocument } from '../../core/resumeTypes';
import {
  DEFAULT_TOOLS,
  type ClientRecord,
  type InvoiceDocument,
  type MicroTool,
  type PaymentRecord,
  type QuoteDocument,
  type ReusableItem,
  type UserPreferences,
  type UserProfile,
} from '../../core/types';

export type OfflineEntityType =
  | 'client'
  | 'libraryItem'
  | 'quote'
  | 'invoice'
  | 'payment'
  | 'dynamicQr'
  | 'preferences';

export type OfflineOpAction = 'create' | 'update' | 'delete';

export interface PendingOfflineOp {
  opId: string;
  entity: OfflineEntityType;
  action: OfflineOpAction;
  docId: string;
  payload?: unknown;
  queuedAt: string;
}

export interface OfflineUserVault {
  version: 1;
  uid: string;
  profile: UserProfile | null;
  quotes: QuoteDocument[];
  invoices: InvoiceDocument[];
  payments: PaymentRecord[];
  clients: ClientRecord[];
  libraryItems: ReusableItem[];
  dynamicQrs: QrStudioConfig[];
  staticQrs: QrStudioConfig[];
  resumes: ResumeDocument[];
  tools: MicroTool[];
  pendingOps: PendingOfflineOp[];
  lastSyncedAt: string | null;
}

const VAULT_STORAGE_PREFIX = 'fikralab.offlineVault.v1.';

const vaultCache = new Map<string, OfflineUserVault>();
const diskWriteQueue = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();
let activeOfflineUid: string | null = null;
let mirrorsRegistered = false;

function createEmptyVault(uid: string): OfflineUserVault {
  return {
    version: 1,
    uid,
    profile: null,
    quotes: [],
    invoices: [],
    payments: [],
    clients: [],
    libraryItems: [],
    dynamicQrs: [],
    staticQrs: [],
    resumes: [],
    tools: DEFAULT_TOOLS,
    pendingOps: [],
    lastSyncedAt: null,
  };
}

function normalizeVault(uid: string, raw: unknown): OfflineUserVault {
  const base = createEmptyVault(uid);
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<OfflineUserVault>;
  return {
    version: 1,
    uid,
    profile: obj.profile && typeof obj.profile === 'object' ? (obj.profile as UserProfile) : null,
    quotes: Array.isArray(obj.quotes) ? obj.quotes : [],
    invoices: Array.isArray(obj.invoices) ? obj.invoices : [],
    payments: Array.isArray(obj.payments) ? obj.payments : [],
    clients: Array.isArray(obj.clients) ? obj.clients : [],
    libraryItems: Array.isArray(obj.libraryItems) ? obj.libraryItems : [],
    dynamicQrs: Array.isArray(obj.dynamicQrs) ? obj.dynamicQrs : [],
    staticQrs: Array.isArray(obj.staticQrs) ? obj.staticQrs : [],
    resumes: Array.isArray(obj.resumes) ? obj.resumes : [],
    tools: Array.isArray(obj.tools) && obj.tools.length > 0 ? obj.tools : DEFAULT_TOOLS,
    pendingOps: Array.isArray(obj.pendingOps) ? obj.pendingOps : [],
    lastSyncedAt: typeof obj.lastSyncedAt === 'string' ? obj.lastSyncedAt : null,
  };
}

function sortDescByUpdated<T extends { updatedAt?: string; createdAt?: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const ta = new Date(a.updatedAt || a.createdAt || 0).getTime();
    const tb = new Date(b.updatedAt || b.createdAt || 0).getTime();
    return tb - ta;
  });
}

function mergeByUpdatedAt<T extends { id: string; updatedAt?: string; createdAt?: string }>(
  primary: T[],
  secondary: T[]
): T[] {
  const map = new Map<string, T>();
  for (const item of secondary) {
    if (item && typeof item.id === 'string') {
      map.set(item.id, item);
    }
  }
  for (const item of primary) {
    if (!item || typeof item.id !== 'string') continue;
    const prev = map.get(item.id);
    if (!prev) {
      map.set(item.id, item);
      continue;
    }
    const prevTime = new Date(prev.updatedAt || prev.createdAt || 0).getTime();
    const nextTime = new Date(item.updatedAt || item.createdAt || 0).getTime();
    map.set(item.id, nextTime >= prevTime ? item : prev);
  }
  return sortDescByUpdated(Array.from(map.values()));
}

function readLocalVault(uid: string): OfflineUserVault | null {
  if (!uid || typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${VAULT_STORAGE_PREFIX}${uid}`);
    if (!raw) return null;
    return normalizeVault(uid, JSON.parse(raw));
  } catch {
    return null;
  }
}

function notifyListeners(): void {
  for (const cb of listeners) {
    try {
      cb();
    } catch {
      // ignore subscriber errors
    }
  }
}

function persistVault(vault: OfflineUserVault): void {
  vaultCache.set(vault.uid, vault);
  const serialized = JSON.stringify(vault);

  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(`${VAULT_STORAGE_PREFIX}${vault.uid}`, serialized);
    } catch {
      // localStorage quota exceeded; desktop disk vault still persists full copy
    }
  }

  const bridge = getDesktopBridge();
  if (bridge?.writeOfflineVault) {
    const prev = diskWriteQueue.get(vault.uid) ?? Promise.resolve();
    const next = prev
      .catch(() => undefined)
      .then(() => bridge.writeOfflineVault!(vault.uid, serialized))
      .then(() => undefined)
      .catch(() => undefined);
    diskWriteQueue.set(vault.uid, next);
  }

  notifyListeners();
}

function ensureStorageMirrorsRegistered(): void {
  if (mirrorsRegistered) return;
  mirrorsRegistered = true;

  setResumeVaultMirror((uid, resumes) => {
    const current = getVaultSync(uid);
    persistVault({
      ...current,
      resumes,
    });
  });

  setQrVaultMirror((uid, items) => {
    const current = getVaultSync(uid);
    persistVault({
      ...current,
      staticQrs: items,
    });
  });
}

export function getActiveOfflineUid(): string | null {
  return activeOfflineUid;
}

export function setActiveOfflineUid(uid: string | null): void {
  activeOfflineUid = uid;
}

export function getVaultSync(uid: string): OfflineUserVault {
  ensureStorageMirrorsRegistered();
  const cached = vaultCache.get(uid);
  if (cached) return cached;
  const local = readLocalVault(uid);
  if (local) {
    vaultCache.set(uid, local);
    return local;
  }
  const fresh = createEmptyVault(uid);
  vaultCache.set(uid, fresh);
  return fresh;
}

export async function initOfflineVaultForUser(uid: string): Promise<OfflineUserVault> {
  ensureStorageMirrorsRegistered();
  activeOfflineUid = uid;

  const localVault = vaultCache.get(uid) ?? readLocalVault(uid);
  let diskVault: OfflineUserVault | null = null;

  const bridge = getDesktopBridge();
  if (bridge?.readOfflineVault) {
    try {
      const rawDisk = await bridge.readOfflineVault(uid);
      if (rawDisk) {
        diskVault = normalizeVault(uid, JSON.parse(rawDisk));
      }
    } catch {
      diskVault = null;
    }
  }

  let chosen: OfflineUserVault;
  if (diskVault && localVault) {
    const localSyncTime = new Date(localVault.lastSyncedAt || 0).getTime();
    const diskSyncTime = new Date(diskVault.lastSyncedAt || 0).getTime();
    const useLocalPrimary =
      localVault.pendingOps.length > diskVault.pendingOps.length ||
      localSyncTime > diskSyncTime;
    const primary = useLocalPrimary ? localVault : diskVault;
    const secondary = useLocalPrimary ? diskVault : localVault;
    chosen = {
      ...primary,
      profile: primary.profile ?? secondary.profile,
      quotes: mergeByUpdatedAt(primary.quotes, secondary.quotes),
      invoices: mergeByUpdatedAt(primary.invoices, secondary.invoices),
      payments: mergeByUpdatedAt(primary.payments, secondary.payments),
      clients: mergeByUpdatedAt(primary.clients, secondary.clients),
      libraryItems: mergeByUpdatedAt(primary.libraryItems, secondary.libraryItems),
      dynamicQrs: mergeByUpdatedAt(primary.dynamicQrs, secondary.dynamicQrs),
      staticQrs: mergeByUpdatedAt(primary.staticQrs, secondary.staticQrs),
      resumes: mergeByUpdatedAt(primary.resumes, secondary.resumes),
      tools: primary.tools.length > 0 ? primary.tools : secondary.tools,
      pendingOps: primary.pendingOps.length >= secondary.pendingOps.length
        ? primary.pendingOps
        : secondary.pendingOps,
      lastSyncedAt: primary.lastSyncedAt ?? secondary.lastSyncedAt,
    };
  } else {
    chosen = diskVault ?? localVault ?? createEmptyVault(uid);
  }

  const localResumes = loadUserResumes(uid);
  const mergedResumes = mergeByUpdatedAt(localResumes, chosen.resumes);
  if (mergedResumes.length > 0) {
    replaceUserResumesSilent(uid, mergedResumes);
  }

  const localQrs = loadSavedQrCodes(uid);
  const mergedStaticQrs = mergeByUpdatedAt(localQrs, chosen.staticQrs);
  if (mergedStaticQrs.length > 0) {
    replaceSavedQrCodesSilent(uid, mergedStaticQrs);
  }

  const finalized: OfflineUserVault = {
    ...chosen,
    resumes: mergedResumes,
    staticQrs: mergedStaticQrs,
  };
  persistVault(finalized);
  return finalized;
}

export function subscribeOfflineStore(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPendingOpsCount(uid: string | null | undefined): number {
  if (!uid) return 0;
  return getVaultSync(uid).pendingOps.length;
}

export function getPendingOps(uid: string): PendingOfflineOp[] {
  return [...getVaultSync(uid).pendingOps];
}

export function getCachedUserProfile(uid: string): UserProfile | null {
  return getVaultSync(uid).profile;
}

export function setCachedUserProfile(profile: UserProfile): void {
  const current = getVaultSync(profile.uid);
  persistVault({
    ...current,
    profile,
  });
}

export function setCachedProfilePreferences(uid: string, preferences: UserPreferences): void {
  const current = getVaultSync(uid);
  if (!current.profile) return;
  persistVault({
    ...current,
    profile: {
      ...current.profile,
      preferences,
      updatedAt: new Date().toISOString(),
    },
  });
}

export function enqueuePendingOp(
  uid: string,
  op: Omit<PendingOfflineOp, 'opId' | 'queuedAt'>
): void {
  const current = getVaultSync(uid);
  const existingIdx = current.pendingOps.findIndex(
    (item) => item.entity === op.entity && item.docId === op.docId
  );

  const nextOps = [...current.pendingOps];
  const nowIso = new Date().toISOString();

  if (existingIdx >= 0) {
    const existing = nextOps[existingIdx];
    if (op.action === 'delete') {
      if (existing.action === 'create') {
        nextOps.splice(existingIdx, 1);
      } else {
        nextOps[existingIdx] = {
          ...existing,
          action: 'delete',
          payload: undefined,
          queuedAt: nowIso,
        };
      }
    } else if (op.action === 'update') {
      nextOps[existingIdx] = {
        ...existing,
        action: existing.action === 'create' ? 'create' : 'update',
        payload: op.payload,
        queuedAt: nowIso,
      };
    } else {
      nextOps[existingIdx] = {
        ...existing,
        action: 'create',
        payload: op.payload,
        queuedAt: nowIso,
      };
    }
  } else {
    nextOps.push({
      opId: `op_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      entity: op.entity,
      action: op.action,
      docId: op.docId,
      payload: op.payload,
      queuedAt: nowIso,
    });
  }

  persistVault({
    ...current,
    pendingOps: nextOps,
  });
}

export function removePendingOp(uid: string, opId: string): void {
  const current = getVaultSync(uid);
  const nextOps = current.pendingOps.filter((item) => item.opId !== opId);
  if (nextOps.length === current.pendingOps.length) return;
  persistVault({
    ...current,
    pendingOps: nextOps,
  });
}

export function markVaultSyncedNow(uid: string): void {
  const current = getVaultSync(uid);
  persistVault({
    ...current,
    lastSyncedAt: new Date().toISOString(),
  });
}

export function applyPendingOpsToCollection<T extends { id: string; updatedAt?: string; createdAt?: string }>(
  uid: string,
  entity: Exclude<OfflineEntityType, 'preferences'>,
  remoteItems: T[]
): T[] {
  const ops = getVaultSync(uid).pendingOps.filter((op) => op.entity === entity);
  if (ops.length === 0) return sortDescByUpdated(remoteItems);

  const deletedIds = new Set(ops.filter((op) => op.action === 'delete').map((op) => op.docId));
  const map = new Map<string, T>();

  for (const item of remoteItems) {
    if (!deletedIds.has(item.id)) {
      map.set(item.id, item);
    }
  }

  for (const op of ops) {
    if (op.action === 'delete') continue;
    if (op.payload && typeof op.payload === 'object') {
      map.set(op.docId, op.payload as T);
    }
  }

  return sortDescByUpdated(Array.from(map.values()));
}

export function setCachedCollection<
  K extends
    | 'clients'
    | 'libraryItems'
    | 'quotes'
    | 'invoices'
    | 'payments'
    | 'dynamicQrs'
    | 'tools'
>(uid: string, key: K, items: OfflineUserVault[K]): void {
  const current = getVaultSync(uid);
  persistVault({
    ...current,
    [key]: items,
  });
}

export function upsertCachedEntity<
  K extends 'clients' | 'libraryItems' | 'quotes' | 'invoices' | 'payments' | 'dynamicQrs',
  T extends { id: string; updatedAt?: string; createdAt?: string }
>(uid: string, key: K, item: T): void {
  const current = getVaultSync(uid);
  const list = current[key] as unknown as T[];
  const exists = list.some((entry) => entry.id === item.id);
  const next = sortDescByUpdated(
    exists ? list.map((entry) => (entry.id === item.id ? item : entry)) : [item, ...list]
  );
  persistVault({
    ...current,
    [key]: next as unknown as OfflineUserVault[K],
  });
}

export function deleteCachedEntity<
  K extends 'clients' | 'libraryItems' | 'quotes' | 'invoices' | 'payments' | 'dynamicQrs'
>(uid: string, key: K, docId: string): void {
  const current = getVaultSync(uid);
  const list = current[key] as unknown as { id: string }[];
  const next = list.filter((entry) => entry.id !== docId);
  persistVault({
    ...current,
    [key]: next as unknown as OfflineUserVault[K],
  });
}

export async function clearOfflineVaultForUser(uid: string): Promise<void> {
  if (!uid) return;
  vaultCache.delete(uid);
  const pendingDisk = diskWriteQueue.get(uid);
  if (pendingDisk) {
    await pendingDisk.catch(() => undefined);
    diskWriteQueue.delete(uid);
  }
  if (activeOfflineUid === uid) {
    activeOfflineUid = null;
  }

  if (typeof localStorage !== 'undefined') {
    const keysToRemove = [
      `${VAULT_STORAGE_PREFIX}${uid}`,
      `fikralab.resumes.v1.${uid}`,
      `fikralab.resume.hideAutosaveNotice.v1.${uid}`,
      `fikralab.qrCodes.v1.${uid}`,
      'fikralab.lastSession.v1',
    ];
    for (const key of keysToRemove) {
      try {
        localStorage.removeItem(key);
      } catch {
        // ignore storage errors
      }
    }
  }

  const bridge = getDesktopBridge();
  if (bridge?.deleteOfflineVault) {
    await bridge.deleteOfflineVault(uid).catch(() => undefined);
  } else if (bridge?.setOfflineSession) {
    await bridge.setOfflineSession(null).catch(() => undefined);
  }

  notifyListeners();
}
