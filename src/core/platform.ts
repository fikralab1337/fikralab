export interface DesktopGoogleSignInResult {
  ok: boolean;
  idToken?: string;
  accessToken?: string;
  code?: string;
  error?: string;
}

export interface FikraLabDesktopBridge {
  isElectron: boolean;
  platform: string;
  appVersion: string;
  printToPdf: (suggestedFilename: string) => Promise<{ ok: boolean; filePath?: string; canceled?: boolean; error?: string }>;
  printPage: () => Promise<{ ok: boolean; error?: string }>;
  openExternal: (url: string) => Promise<void>;
  signInWithGoogle: () => Promise<DesktopGoogleSignInResult>;
  cancelGoogleSignIn?: () => Promise<{ ok: boolean }>;
  getOfflineSession?: () => Promise<unknown | null>;
  setOfflineSession?: (session: unknown | null) => Promise<void>;
  readOfflineVault?: (uid: string) => Promise<string | null>;
  writeOfflineVault?: (uid: string, jsonPayload: string) => Promise<{ ok: boolean }>;
  deleteOfflineVault?: (uid: string) => Promise<{ ok: boolean }>;
  windowMinimize?: () => Promise<void>;
  windowToggleMaximize?: () => Promise<boolean>;
  windowToggleFullscreen?: () => Promise<boolean>;
  windowClose?: () => Promise<void>;
  windowIsMaximized?: () => Promise<boolean>;
  windowIsFullscreen?: () => Promise<boolean>;
  onWindowMaximizedChange?: (listener: (maximized: boolean) => void) => () => void;
  onWindowFullscreenChange?: (listener: (fullscreen: boolean) => void) => () => void;
  fetchPublicHtml?: (url: string) => Promise<{
    ok: boolean;
    title?: string;
    html?: string;
    css?: string;
    url?: string;
    error?: string;
  }>;
  mediaInspect?: (input: string) => Promise<{
    ok: boolean;
    inspectId?: string;
    sourceUrl?: string;
    platform?: string;
    mediaKind?: 'video' | 'audio' | 'image';
    title?: string;
    author?: string;
    durationSec?: number;
    thumbnailDataUrl?: string;
    watermarkFreeAvailable?: boolean;
    availableFormats?: string[];
    options?: Array<{
      optionId: string;
      kind: 'video' | 'audio' | 'image';
      nativeFormat: string;
      qualityLabel: string;
      watermarkFree: boolean;
      hasAudio: boolean;
      sizeBytes?: number;
      width?: number;
      height?: number;
      note?: string;
    }>;
    partialNotice?: string;
    ffmpegAvailable?: boolean;
    isLocalOffline?: boolean;
    canceled?: boolean;
    error?: string;
  }>;
  mediaPickLocal?: () => Promise<{
    ok: boolean;
    canceled?: boolean;
    inspectId?: string;
    sourceUrl?: string;
    platform?: string;
    mediaKind?: 'video' | 'audio' | 'image';
    title?: string;
    author?: string;
    durationSec?: number;
    thumbnailDataUrl?: string;
    watermarkFreeAvailable?: boolean;
    availableFormats?: string[];
    options?: Array<{
      optionId: string;
      kind: 'video' | 'audio' | 'image';
      nativeFormat: string;
      qualityLabel: string;
      watermarkFree: boolean;
      hasAudio: boolean;
      sizeBytes?: number;
      width?: number;
      height?: number;
      note?: string;
    }>;
    ffmpegAvailable?: boolean;
    isLocalOffline?: boolean;
    error?: string;
  }>;
  mediaSave?: (
    inspectId: string,
    optionId: string,
    targetFormat: string
  ) => Promise<{ ok: boolean; filePath?: string; canceled?: boolean; error?: string }>;
  mediaSaveExtensionFolder?: (
    files: Array<{ name: string; base64: string }>
  ) => Promise<{ ok: boolean; folderPath?: string; error?: string }>;
  updaterGetState?: () => Promise<DesktopUpdaterState>;
  updaterCheckNow?: (silent?: boolean) => Promise<DesktopUpdaterState>;
  updaterDownloadNow?: () => Promise<DesktopUpdaterState>;
  updaterInstallAndRestart?: () => Promise<{ ok: boolean; error?: string }>;
  updaterSetAutoDownload?: (enabled: boolean) => Promise<DesktopUpdaterState>;
  onUpdaterStateChange?: (listener: (state: DesktopUpdaterState) => void) => () => void;
}

export type DesktopDistribution =
  | 'win-nsis'
  | 'win-portable'
  | 'linux-appimage'
  | 'linux-deb'
  | 'macos';

export type DesktopUpdaterStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'up-to-date'
  | 'error';

export interface DesktopUpdaterState {
  status: DesktopUpdaterStatus;
  currentVersion: string;
  currentBuildId?: string;
  latestVersion?: string;
  latestBuildId?: string;
  isSameVersionUpdate?: boolean;
  publishedAt?: string;
  releaseNotes?: string;
  releaseUrl: string;
  downloadUrl?: string;
  downloadedFilePath?: string;
  downloadProgress?: number;
  distribution: DesktopDistribution;
  supportsNativeAutoUpdate: boolean;
  supportsInAppUpdate?: boolean;
  autoDownload: boolean;
  checkedAt?: number;
  error?: string;
}

declare global {
  interface Window {
    fikralabDesktop?: FikraLabDesktopBridge;
  }
}

export function getDesktopBridge(): FikraLabDesktopBridge | null {
  if (typeof window !== 'undefined' && window.fikralabDesktop?.isElectron) {
    return window.fikralabDesktop;
  }
  return null;
}

export function isElectronRuntime(): boolean {
  return Boolean(getDesktopBridge());
}
