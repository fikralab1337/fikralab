import { useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { triggerDesktopReload } from './bootReload';
import {
  getDesktopBridge,
  isElectronRuntime,
  type DesktopDistribution,
  type DesktopUpdaterState,
} from './platform';

declare const __APP_VERSION__: string | undefined;

export type AppRuntimeChannel =
  | DesktopDistribution
  | 'pwa'
  | 'web';

export type UnifiedUpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'ready'
  | 'up-to-date'
  | 'error';

export interface AppUpdateSnapshot {
  channel: AppRuntimeChannel;
  currentVersion: string;
  currentBuildId?: string;
  latestVersion?: string;
  latestBuildId?: string;
  isSameVersionUpdate?: boolean;
  publishedAt?: string;
  releaseNotes?: string;
  releaseUrl: string;
  downloadUrl?: string;
  downloadProgress?: number;
  status: UnifiedUpdateStatus;
  supportsNativeAutoUpdate: boolean;
  supportsInAppUpdate: boolean;
  autoDownload: boolean;
  offlineReady: boolean;
  checkedAt?: number;
  error?: string;
}

const RELEASES_LATEST_PAGE = 'https://github.com/fikralab1337/fikralab/releases/latest';
const AUTO_DOWNLOAD_STORAGE_KEY = 'fikralab.autoUpdate.autoDownload';
const WHATS_NEW_SEEN_KEY = 'fikralab.whatsNew.lastSeenBuildKey';
const WEB_UPDATE_CHECK_INTERVAL_MS = 15 * 60 * 1000;
export const OPEN_WHATS_NEW_EVENT = 'fikralab:open-whats-new';

export function openWhatsNewGuide(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_WHATS_NEW_EVENT));
}

export function buildVersionSeenKey(version: string, buildId?: string): string {
  const v = (version || '1.0.0').trim();
  const b = (buildId || '').trim();
  return b && b !== v ? `${v}|${b}` : v;
}

/**
 * Marks the current build key as seen and returns true only when upgrading
 * from a previously stored different version or build fingerprint.
 */
export function checkAndMarkWhatsNewOnUpdate(version: string, buildId?: string): boolean {
  if (typeof window === 'undefined') return false;
  const nextKey = buildVersionSeenKey(version, buildId);
  try {
    const prev = window.localStorage.getItem(WHATS_NEW_SEEN_KEY);
    if (!prev) {
      window.localStorage.setItem(WHATS_NEW_SEEN_KEY, nextKey);
      return false;
    }
    if (prev !== nextKey) {
      window.localStorage.setItem(WHATS_NEW_SEEN_KEY, nextKey);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function readEmbeddedVersion(): string {
  if (typeof __APP_VERSION__ === 'string' && __APP_VERSION__.trim()) {
    return __APP_VERSION__.trim();
  }
  const bridge = getDesktopBridge();
  return bridge?.appVersion || '1.0.0';
}

function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function loadAutoDownloadPref(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(AUTO_DOWNLOAD_STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

function saveAutoDownloadPref(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUTO_DOWNLOAD_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

function mapDesktopState(desktop: DesktopUpdaterState): AppUpdateSnapshot {
  const mappedStatus: UnifiedUpdateStatus =
    desktop.status === 'downloaded' ? 'ready' : desktop.status;
  const inferredInApp =
    desktop.supportsInAppUpdate ??
    (desktop.supportsNativeAutoUpdate ||
      desktop.distribution === 'win-portable' ||
      desktop.distribution === 'linux-deb');

  return {
    channel: desktop.distribution,
    currentVersion: desktop.currentVersion || readEmbeddedVersion(),
    currentBuildId: desktop.currentBuildId,
    latestVersion: desktop.latestVersion,
    latestBuildId: desktop.latestBuildId,
    isSameVersionUpdate: desktop.isSameVersionUpdate,
    publishedAt: desktop.publishedAt,
    releaseNotes: desktop.releaseNotes,
    releaseUrl: desktop.releaseUrl || RELEASES_LATEST_PAGE,
    downloadUrl: desktop.downloadUrl,
    downloadProgress: desktop.downloadProgress,
    status: mappedStatus,
    supportsNativeAutoUpdate: desktop.supportsNativeAutoUpdate,
    supportsInAppUpdate: Boolean(inferredInApp),
    autoDownload: desktop.autoDownload,
    offlineReady: true,
    checkedAt: desktop.checkedAt,
    error: desktop.error,
  };
}

let snapshot: AppUpdateSnapshot = {
  channel: isElectronRuntime() ? 'win-nsis' : isStandalonePwa() ? 'pwa' : 'web',
  currentVersion: readEmbeddedVersion(),
  releaseUrl: RELEASES_LATEST_PAGE,
  status: 'idle',
  supportsNativeAutoUpdate: isElectronRuntime(),
  supportsInAppUpdate: isElectronRuntime(),
  autoDownload: loadAutoDownloadPref(),
  offlineReady: isElectronRuntime(),
};

const listeners = new Set<(next: AppUpdateSnapshot) => void>();
let initialized = false;
let swRegistration: ServiceWorkerRegistration | null = null;
let swUpdateRunner: ((reloadPage?: boolean) => Promise<void>) | null = null;
let hadInitialController = false;

function emit(patch: Partial<AppUpdateSnapshot>): AppUpdateSnapshot {
  snapshot = { ...snapshot, ...patch };
  listeners.forEach((listener) => listener(snapshot));
  return snapshot;
}

export function getAppUpdateSnapshot(): AppUpdateSnapshot {
  return snapshot;
}

export function subscribeAppUpdater(listener: (next: AppUpdateSnapshot) => void): () => void {
  listeners.add(listener);
  listener(snapshot);
  return () => {
    listeners.delete(listener);
  };
}

export function initAppUpdater(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const bridge = getDesktopBridge();
  if (bridge?.isElectron) {
    const initialPref = loadAutoDownloadPref();
    void bridge.updaterSetAutoDownload?.(initialPref).catch(() => undefined);
    void bridge.updaterGetState?.().then((desktopState) => {
      if (desktopState) {
        snapshot = mapDesktopState(desktopState);
        listeners.forEach((l) => l(snapshot));
      }
    });
    bridge.onUpdaterStateChange?.((desktopState) => {
      snapshot = mapDesktopState(desktopState);
      listeners.forEach((l) => l(snapshot));
    });

    window.addEventListener('online', () => {
      if (snapshot.status === 'idle' || snapshot.status === 'error') {
        void bridge.updaterCheckNow?.(true).then((desktopState) => {
          if (desktopState) {
            snapshot = mapDesktopState(desktopState);
            listeners.forEach((l) => l(snapshot));
          }
        }).catch(() => undefined);
      }
    });
    return;
  }

  // Web & Installed PWA runtime (Service Worker auto-updates)
  emit({
    channel: isStandalonePwa() ? 'pwa' : 'web',
    supportsNativeAutoUpdate: true,
    supportsInAppUpdate: true,
  });

  if ('serviceWorker' in navigator) {
    hadInitialController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadInitialController) {
        emit({ status: 'ready', checkedAt: Date.now(), error: undefined });
      }
      hadInitialController = true;
    });
  }

  swUpdateRunner = registerSW({
    immediate: true,
    onNeedRefresh() {
      emit({ status: 'ready', checkedAt: Date.now(), error: undefined });
    },
    onOfflineReady() {
      emit({ offlineReady: true });
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      swRegistration = registration;

      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;
        if (hadInitialController) {
          emit({ status: 'downloading', downloadProgress: undefined });
        }
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            emit({ status: 'ready', downloadProgress: 100, checkedAt: Date.now() });
          }
        });
      });

      window.setInterval(() => {
        if (navigator.onLine) {
          void registration.update().catch(() => undefined);
        }
      }, WEB_UPDATE_CHECK_INTERVAL_MS);

      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && navigator.onLine) {
          void registration.update().catch(() => undefined);
        }
      });
    },
    onRegisterError(err) {
      emit({
        error: err instanceof Error ? err.message : undefined,
      });
    },
  });
}

export async function checkForAppUpdates(silent = false): Promise<AppUpdateSnapshot> {
  const bridge = getDesktopBridge();
  if (bridge?.isElectron && bridge.updaterCheckNow) {
    if (!silent) {
      emit({ status: 'checking', error: undefined });
    }
    const desktopState = await bridge.updaterCheckNow(silent);
    snapshot = mapDesktopState(desktopState);
    listeners.forEach((l) => l(snapshot));
    return snapshot;
  }

  // Web / PWA manual check
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return emit({
      status: 'error',
      checkedAt: Date.now(),
      error: 'Offline',
    });
  }

  emit({ status: 'checking', error: undefined });
  try {
    if (!swRegistration && 'serviceWorker' in navigator) {
      swRegistration = (await navigator.serviceWorker.getRegistration()) ?? null;
    }
    if (swRegistration) {
      await swRegistration.update();
      await new Promise((r) => window.setTimeout(r, 450));
      if (swRegistration.waiting || swRegistration.installing) {
        return emit({
          status: swRegistration.waiting ? 'ready' : 'downloading',
          checkedAt: Date.now(),
        });
      }
    }
    if (snapshot.status === 'ready') {
      return snapshot;
    }
    return emit({
      status: 'up-to-date',
      checkedAt: Date.now(),
      error: undefined,
    });
  } catch (err) {
    return emit({
      status: 'error',
      checkedAt: Date.now(),
      error: err instanceof Error ? err.message : 'Update check failed',
    });
  }
}

export async function downloadAppUpdate(): Promise<void> {
  const bridge = getDesktopBridge();
  if (bridge?.isElectron && bridge.updaterDownloadNow) {
    const desktopState = await bridge.updaterDownloadNow();
    snapshot = mapDesktopState(desktopState);
    listeners.forEach((l) => l(snapshot));
    return;
  }

  if (snapshot.status === 'ready') {
    await applyAppUpdate();
  } else {
    await checkForAppUpdates();
  }
}

export async function applyAppUpdate(): Promise<void> {
  const bridge = getDesktopBridge();
  if (bridge?.isElectron) {
    if ((snapshot.supportsNativeAutoUpdate || snapshot.supportsInAppUpdate) && snapshot.status === 'ready') {
      const res = await bridge.updaterInstallAndRestart?.();
      if (res && !res.ok && res.error) {
        emit({ status: 'error', error: res.error });
      }
      return;
    }
    if (bridge.updaterDownloadNow) {
      await bridge.updaterDownloadNow();
    }
    return;
  }

  if (swUpdateRunner) {
    try {
      await swUpdateRunner(true);
    } catch {
      // fallback to reload overlay
    }
  }
  triggerDesktopReload();
}

export async function setAppAutoDownloadEnabled(enabled: boolean): Promise<void> {
  saveAutoDownloadPref(enabled);
  const bridge = getDesktopBridge();
  if (bridge?.isElectron && bridge.updaterSetAutoDownload) {
    const desktopState = await bridge.updaterSetAutoDownload(enabled);
    snapshot = mapDesktopState(desktopState);
    listeners.forEach((l) => l(snapshot));
    return;
  }
  emit({ autoDownload: enabled });
}

export function useAppUpdater(): AppUpdateSnapshot {
  const [state, setState] = useState<AppUpdateSnapshot>(() => getAppUpdateSnapshot());

  useEffect(() => {
    initAppUpdater();
    return subscribeAppUpdater(setState);
  }, []);

  return state;
}
