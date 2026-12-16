import type { AppRoute, DevisSubSection } from './types';

export type MotionPreference = 'system' | 'reduced' | 'full';

export type StartRouteOption = Extract<
  AppRoute,
  | 'dashboard'
  | 'quote-builder'
  | 'cv-builder'
  | 'qr-studio'
  | 'image-studio'
  | 'pdf-studio'
  | 'security-studio'
  | 'developer-studio'
  | 'media-downloader'
>;

export interface WorkspaceAppSettings {
  defaultStartRoute: StartRouteOption;
  defaultDevisSection: DevisSubSection;
  showBootSplash: boolean;
  motionPreference: MotionPreference;
}

export const DEFAULT_WORKSPACE_APP_SETTINGS: WorkspaceAppSettings = {
  defaultStartRoute: 'dashboard',
  defaultDevisSection: 'quotes',
  showBootSplash: true,
  motionPreference: 'system',
};

const APP_SETTINGS_KEY_PREFIX = 'fikralab.appSettings.v1.';
export const SIDEBAR_COLLAPSED_STORAGE_KEY = 'fikralab.sidebarCollapsed';
export const SIDEBAR_SYNC_EVENT = 'fikralab:sidebar-collapsed-sync';
export const APP_SETTINGS_CHANGED_EVENT = 'fikralab:app-settings-changed';
export const OPEN_COMMAND_PALETTE_EVENT = 'fikralab:open-command-palette';

export const STUDIO_STORAGE_KEYS = {
  mediaHistory: 'fikralab_media_history_v1',
  pdfWorkflows: 'fikralab.pdfWorkflows.v1',
  devScratchpad: 'fikralab.developerStudio.state.v1',
  securityState: 'fikralab.securityStudio.state.v1',
  securityWordlist: 'fikralab.securityStudio.customWords.v1',
} as const;

export type StudioCacheId = keyof typeof STUDIO_STORAGE_KEYS;

const VALID_START_ROUTES = new Set<StartRouteOption>([
  'dashboard',
  'quote-builder',
  'cv-builder',
  'qr-studio',
  'image-studio',
  'pdf-studio',
  'security-studio',
  'developer-studio',
  'media-downloader',
]);

const VALID_DEVIS_SECTIONS = new Set<DevisSubSection>([
  'overview',
  'quotes',
  'invoices',
  'payments',
  'articles',
  'clients',
]);

function getStorageKey(uid?: string): string {
  return `${APP_SETTINGS_KEY_PREFIX}${uid || 'guest'}`;
}

export function normalizeWorkspaceAppSettings(
  raw?: Partial<WorkspaceAppSettings> | null
): WorkspaceAppSettings {
  const startRoute =
    raw?.defaultStartRoute && VALID_START_ROUTES.has(raw.defaultStartRoute)
      ? raw.defaultStartRoute
      : DEFAULT_WORKSPACE_APP_SETTINGS.defaultStartRoute;

  const devisSection =
    raw?.defaultDevisSection && VALID_DEVIS_SECTIONS.has(raw.defaultDevisSection)
      ? raw.defaultDevisSection
      : DEFAULT_WORKSPACE_APP_SETTINGS.defaultDevisSection;

  const motionPreference: MotionPreference =
    raw?.motionPreference === 'reduced' ||
    raw?.motionPreference === 'full' ||
    raw?.motionPreference === 'system'
      ? raw.motionPreference
      : DEFAULT_WORKSPACE_APP_SETTINGS.motionPreference;

  return {
    defaultStartRoute: startRoute,
    defaultDevisSection: devisSection,
    showBootSplash:
      typeof raw?.showBootSplash === 'boolean'
        ? raw.showBootSplash
        : DEFAULT_WORKSPACE_APP_SETTINGS.showBootSplash,
    motionPreference,
  };
}

export function loadWorkspaceAppSettings(uid?: string): WorkspaceAppSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_WORKSPACE_APP_SETTINGS };
  try {
    const raw = window.localStorage.getItem(getStorageKey(uid));
    if (!raw) return { ...DEFAULT_WORKSPACE_APP_SETTINGS };
    return normalizeWorkspaceAppSettings(JSON.parse(raw) as Partial<WorkspaceAppSettings>);
  } catch {
    return { ...DEFAULT_WORKSPACE_APP_SETTINGS };
  }
}

export function saveWorkspaceAppSettings(
  uid: string | undefined,
  next: Partial<WorkspaceAppSettings>
): WorkspaceAppSettings {
  const merged = normalizeWorkspaceAppSettings({
    ...loadWorkspaceAppSettings(uid),
    ...next,
  });
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(getStorageKey(uid), JSON.stringify(merged));
    } catch {
      // ignore storage quota failures
    }
    window.dispatchEvent(new CustomEvent(APP_SETTINGS_CHANGED_EVENT, { detail: merged }));
  }
  return merged;
}

export function resetWorkspaceAppSettings(uid?: string): WorkspaceAppSettings {
  return saveWorkspaceAppSettings(uid, DEFAULT_WORKSPACE_APP_SETTINGS);
}

export function getSidebarCollapsedPreference(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSidebarCollapsedPreference(collapsed: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, collapsed ? '1' : '0');
  } catch {
    // ignore storage failures
  }
  window.dispatchEvent(new CustomEvent(SIDEBAR_SYNC_EVENT, { detail: collapsed }));
}

export function getStudioCacheByteSize(cacheId: StudioCacheId): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(STUDIO_STORAGE_KEYS[cacheId]);
    if (!raw) return 0;
    return new Blob([raw]).size;
  } catch {
    return 0;
  }
}

export function clearStudioCache(cacheId: StudioCacheId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STUDIO_STORAGE_KEYS[cacheId]);
  } catch {
    // ignore storage failures
  }
}

export function clearAllStudioCaches(): void {
  (Object.keys(STUDIO_STORAGE_KEYS) as StudioCacheId[]).forEach((id) => {
    clearStudioCache(id);
  });
}

export function motionPreferenceToFramerConfig(
  pref: MotionPreference
): 'user' | 'always' | 'never' {
  if (pref === 'reduced') return 'always';
  if (pref === 'full') return 'never';
  return 'user';
}
