import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('fikralabDesktop', {
  isElectron: true,
  platform: process.platform,
  appVersion: '1.0.0',
  printToPdf: (suggestedFilename: string) =>
    ipcRenderer.invoke('fikralab:print-to-pdf', suggestedFilename),
  printPage: () => ipcRenderer.invoke('fikralab:print-page'),
  openExternal: (url: string) => ipcRenderer.invoke('fikralab:open-external', url),
  signInWithGoogle: () => ipcRenderer.invoke('fikralab:google-sign-in'),
  cancelGoogleSignIn: () => ipcRenderer.invoke('fikralab:google-sign-in-cancel'),
  getOfflineSession: () => ipcRenderer.invoke('fikralab:offline-get-session'),
  setOfflineSession: (session: unknown | null) =>
    ipcRenderer.invoke('fikralab:offline-set-session', session),
  readOfflineVault: (uid: string) => ipcRenderer.invoke('fikralab:offline-read-vault', uid),
  writeOfflineVault: (uid: string, jsonPayload: string) =>
    ipcRenderer.invoke('fikralab:offline-write-vault', uid, jsonPayload),
  deleteOfflineVault: (uid: string) =>
    ipcRenderer.invoke('fikralab:offline-delete-vault', uid),
  windowMinimize: () => ipcRenderer.invoke('fikralab:window-minimize'),
  windowToggleMaximize: () => ipcRenderer.invoke('fikralab:window-toggle-maximize'),
  windowToggleFullscreen: () => ipcRenderer.invoke('fikralab:window-toggle-fullscreen'),
  windowClose: () => ipcRenderer.invoke('fikralab:window-close'),
  windowIsMaximized: () => ipcRenderer.invoke('fikralab:window-is-maximized'),
  windowIsFullscreen: () => ipcRenderer.invoke('fikralab:window-is-fullscreen'),
  onWindowMaximizedChange: (listener: (maximized: boolean) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, maximized: boolean) => {
      listener(Boolean(maximized));
    };
    ipcRenderer.on('fikralab:window-maximized-changed', handler);
    return () => {
      ipcRenderer.removeListener('fikralab:window-maximized-changed', handler);
    };
  },
  onWindowFullscreenChange: (listener: (fullscreen: boolean) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, fullscreen: boolean) => {
      listener(Boolean(fullscreen));
    };
    ipcRenderer.on('fikralab:window-fullscreen-changed', handler);
    return () => {
      ipcRenderer.removeListener('fikralab:window-fullscreen-changed', handler);
    };
  },
  fetchPublicHtml: (url: string) =>
    ipcRenderer.invoke('fikralab:fetch-public-html', url),
  mediaInspect: (input: string) =>
    ipcRenderer.invoke('fikralab:media-inspect', input),
  mediaPickLocal: () =>
    ipcRenderer.invoke('fikralab:media-pick-local'),
  mediaSave: (inspectId: string, optionId: string, targetFormat: string) =>
    ipcRenderer.invoke('fikralab:media-save', inspectId, optionId, targetFormat),
  mediaSaveExtensionFolder: (files: Array<{ name: string; base64: string }>) =>
    ipcRenderer.invoke('fikralab:media-save-extension-folder', files),
  updaterGetState: () => ipcRenderer.invoke('fikralab:updater-get-state'),
  updaterCheckNow: (silent?: boolean) => ipcRenderer.invoke('fikralab:updater-check-now', silent),
  updaterDownloadNow: () => ipcRenderer.invoke('fikralab:updater-download-now'),
  updaterInstallAndRestart: () => ipcRenderer.invoke('fikralab:updater-install-restart'),
  updaterSetAutoDownload: (enabled: boolean) =>
    ipcRenderer.invoke('fikralab:updater-set-auto-download', enabled),
  onUpdaterStateChange: (listener: (state: unknown) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, state: unknown) => {
      listener(state);
    };
    ipcRenderer.on('fikralab:updater-state-changed', handler);
    return () => {
      ipcRenderer.removeListener('fikralab:updater-state-changed', handler);
    };
  },
});
