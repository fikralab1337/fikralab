import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  ArrowLeft,
  Globe,
  LogIn,
  Moon,
  Sun,
  WifiOff,
} from 'lucide-react';
import {
  APP_SETTINGS_CHANGED_EVENT,
  loadWorkspaceAppSettings,
  motionPreferenceToFramerConfig,
  type WorkspaceAppSettings,
} from './core/appSettings';
import {
  installBootAudioUnlockListeners,
  markReloadCompleted,
  RELOAD_REQUEST_EVENT,
  unlockBootAudio,
  wasRecentlyReloaded,
} from './core/bootReload';
import {
  isOfficialGmailAddress,
  validateAuthenticatedAccountEligibility,
} from './core/emailPolicy';
import { getDesktopBridge, isElectronRuntime } from './core/platform';
import { loadSavedQrCodes } from './core/qrStorage';
import { loadUserResumes } from './core/resumeStorage';
import {
  convertQuoteToInvoice,
  createBlankInvoice,
  createBlankQuote,
} from './core/quoteUtils';
import { ThemeProvider, useTheme } from './core/theme';
import {
  DEFAULT_MAINTENANCE_CONFIG,
  DEFAULT_TOOLS,
  isRouteToolEnabled,
  isWorkspaceAdmin,
  type AppRoute,
  type ClientRecord,
  type DevisSubSection,
  type InvoiceDocument,
  type LanguageCode,
  type MaintenanceConfig,
  type MicroTool,
  type PaymentRecord,
  type QuoteDocument,
  type ReusableItem,
  type UserPreferences,
  type UserProfile,
} from './core/types';
import { I18nProvider, useI18n } from './i18n';
import { SUPPORTED_LANGUAGES } from './i18n/types';
import {
  auth,
  isBrowserOnline,
  testFirestoreConnection,
  type FirebaseConnectionStatus,
} from './services/firebase/config';
import {
  deleteCurrentUserAccount,
  ensureUserProfile,
  getDesktopOfflineSession,
  isVerificationHandshakeActive,
  recordUserToolActivity,
  resetPasswordForEmail,
  saveUserPreferences,
  signInWithEmail,
  signInWithGoogle,
  signOutUnverifiedUser,
  signOutUser,
  signUpWithEmail,
  subscribeCurrentUserProfile,
  updateUserOnlinePresence,
  waitForVerificationHandshake,
} from './services/firebase/authService';
import {
  deleteClientRecord,
  deleteInvoiceDocument,
  deleteLibraryItem,
  deletePaymentRecord,
  deleteQuoteDocument,
  fetchLibraryItems,
  fetchMaintenanceConfig,
  fetchToolsCatalog,
  fetchUserClients,
  fetchUserInvoices,
  fetchUserPayments,
  fetchUserQuotes,
  getCachedMaintenanceConfig,
  saveClientRecord,
  saveInvoiceDocument,
  saveLibraryItem,
  savePaymentRecord,
  saveQuoteDocument,
  subscribeMaintenanceConfig,
  subscribeToolsCatalog,
  syncPendingOfflineChanges,
} from './services/firebase/dataService';
import {
  getPendingOpsCount,
  initOfflineVaultForUser,
  subscribeOfflineStore,
} from './services/offline/offlineStore';
import { getFirebaseAuthErrorCode, parseUserFriendlyError } from './services/firebase/errors';
import { AppBootLoader } from './components/AppBootLoader';
import { AppShell } from './components/AppShell';
import { BrandLogo } from './components/BrandLogo';
import { DevisWorkspace } from './components/DevisWorkspace';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PWAInstallButton } from './components/PWAInstallButton';
import { RecordPaymentModal } from './components/RecordPaymentModal';
import { UpdatePromptBanner } from './components/UpdatePromptBanner';
import { WhatsNewModal } from './components/WhatsNewModal';
import { WindowTitlebar, useWindowTitlebarActive } from './components/WindowTitlebar';
import { AdminScreen } from './screens/AdminScreen';
import { AuthScreen } from './screens/AuthScreen';
import { ClientsScreen } from './screens/ClientsScreen';
import { DashboardScreen } from './screens/DashboardScreen';
import { DesktopDownloadScreen } from './screens/DesktopDownloadScreen';
import { DeveloperStudioScreen } from './screens/DeveloperStudioScreen';
import { ImageStudioScreen } from './screens/ImageStudioScreen';
import { MaintenanceScreen } from './screens/MaintenanceScreen';
import { MediaDownloaderScreen } from './screens/MediaDownloaderScreen';
import { PdfStudioScreen } from './screens/PdfStudioScreen';
import { PublicQrLandingScreen } from './screens/PublicQrLandingScreen';
import { QrStudioScreen } from './screens/QrStudioScreen';
import { ResumeBuilderScreen } from './screens/ResumeBuilderScreen';
import { SecurityStudioScreen } from './screens/SecurityStudioScreen';
import { SettingsScreen } from './screens/SettingsScreen';

function readPublicQrParam(): string | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('qr')?.trim();
  if (!raw || !/^[a-zA-Z0-9_-]{1,128}$/.test(raw)) return null;
  return raw;
}

interface InitialMediaLaunchParams {
  openDownloader: boolean;
  initialStudioRoute: AppRoute | null;
  mediaUrl: string | null;
  format: string | null;
}

function readInitialMediaLaunchParams(): InitialMediaLaunchParams {
  if (typeof window === 'undefined') {
    return { openDownloader: false, initialStudioRoute: null, mediaUrl: null, format: null };
  }
  const params = new URLSearchParams(window.location.search);
  const tool = params.get('tool')?.trim();
  const rawUrl = params.get('mediaUrl')?.trim();
  const rawFmt = params.get('format')?.trim().toLowerCase();

  let safeUrl: string | null = null;
  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        safeUrl = parsed.href;
      }
    } catch {
      safeUrl = null;
    }
  }

  const safeFormat = rawFmt && /^[a-z0-9]{2,5}$/.test(rawFmt) ? rawFmt : null;
  const offlineStudioMap: Record<string, AppRoute> = {
    'developer-studio': 'developer-studio',
    'security-studio': 'security-studio',
    'pdf-studio': 'pdf-studio',
    'image-studio': 'image-studio',
    'media-downloader': 'media-downloader',
  };
  const openDownloader = tool === 'media-downloader' || Boolean(safeUrl);
  const initialStudioRoute: AppRoute | null = openDownloader
    ? 'media-downloader'
    : (tool && offlineStudioMap[tool]) || null;

  return {
    openDownloader,
    initialStudioRoute,
    mediaUrl: safeUrl,
    format: safeFormat,
  };
}

function WorkspaceApp() {
  const { t, language, setLanguage } = useI18n();
  const { theme, setTheme } = useTheme();
  const titlebarActive = useWindowTitlebarActive();

  const [authReady, setAuthReady] = useState(false);
  const [bootOverlayOpen, setBootOverlayOpen] = useState<boolean>(
    () => loadWorkspaceAppSettings().showBootSplash && !wasRecentlyReloaded(6000)
  );
  const [bootMinElapsed, setBootMinElapsed] = useState<boolean>(() => !bootOverlayOpen);
  const [reloadingOverlayOpen, setReloadingOverlayOpen] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [disabledAccount, setDisabledAccount] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<FirebaseConnectionStatus>({
    checked: false,
    offline: false,
  });
  const [isOnline, setIsOnline] = useState<boolean>(() => isBrowserOnline());
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [syncingNow, setSyncingNow] = useState(false);

  const [publicQrId, setPublicQrId] = useState<string | null>(() => readPublicQrParam());
  const [initialMediaLaunch, setInitialMediaLaunch] = useState<InitialMediaLaunchParams>(() =>
    readInitialMediaLaunchParams()
  );
  const [editingDynamicQrId, setEditingDynamicQrId] = useState<string | null>(null);
  const [route, setRoute] = useState<AppRoute>(() => {
    const launch = readInitialMediaLaunchParams();
    return launch.initialStudioRoute ?? loadWorkspaceAppSettings().defaultStartRoute ?? 'dashboard';
  });
  const [resumeVisitKey, setResumeVisitKey] = useState(0);
  const [devisSection, setDevisSection] = useState<DevisSubSection>(
    () => loadWorkspaceAppSettings().defaultDevisSection ?? 'quotes'
  );
  const [dataLoading, setDataLoading] = useState(false);
  const startupAppliedForUidRef = useRef<string | null>(null);
  const authSeqRef = useRef(0);
  const syncTokenSeqRef = useRef(0);
  const userProfileRef = useRef<UserProfile | null>(null);
  const inFlightSyncRef = useRef<{
    uid: string;
    token: number;
    promise: Promise<UserProfile | null>;
  } | null>(null);
  const tRef = useRef(t);
  tRef.current = t;
  const languageRef = useRef(language);
  languageRef.current = language;
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const setLanguageRef = useRef(setLanguage);
  setLanguageRef.current = setLanguage;
  const setThemeRef = useRef(setTheme);
  setThemeRef.current = setTheme;
  const initialMediaLaunchRef = useRef(initialMediaLaunch);
  initialMediaLaunchRef.current = initialMediaLaunch;

  useEffect(() => {
    const syncQrParam = () => setPublicQrId(readPublicQrParam());
    window.addEventListener('popstate', syncQrParam);
    return () => window.removeEventListener('popstate', syncQrParam);
  }, []);

  useEffect(() => {
    const uninstallAudioUnlock = installBootAudioUnlockListeners();

    const triggerReloadOverlay = () => {
      unlockBootAudio();
      setReloadingOverlayOpen(true);
    };

    const handleReloadKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        triggerReloadOverlay();
      }
    };

    window.addEventListener('keydown', handleReloadKey);
    window.addEventListener(RELOAD_REQUEST_EVENT, triggerReloadOverlay);
    return () => {
      uninstallAudioUnlock();
      window.removeEventListener('keydown', handleReloadKey);
      window.removeEventListener(RELOAD_REQUEST_EVENT, triggerReloadOverlay);
    };
  }, []);

  useEffect(() => {
    if (bootOverlayOpen && bootMinElapsed && authReady) {
      setBootOverlayOpen(false);
    }
  }, [authReady, bootMinElapsed, bootOverlayOpen]);

  const handleOpenPublicQrPreview = useCallback((qrId: string) => {
    const nextUrl = `${window.location.pathname}?qr=${encodeURIComponent(qrId)}`;
    window.history.pushState({}, '', nextUrl);
    setPublicQrId(qrId);
  }, []);

  const handleExitPublicQrPreview = useCallback(() => {
    window.history.pushState({}, '', window.location.pathname);
    setPublicQrId(null);
    setRoute('qr-studio');
  }, []);

  const handleEditQrInStudio = useCallback((qrId: string) => {
    window.history.pushState({}, '', window.location.pathname);
    setEditingDynamicQrId(qrId);
    setPublicQrId(null);
    setRoute('qr-studio');
  }, []);

  const navigateToRoute = useCallback((nextRoute: AppRoute) => {
    if (nextRoute === 'desktop-app' && isElectronRuntime()) {
      setRoute('dashboard');
      return;
    }
    if (nextRoute === 'clients') {
      setDevisSection('clients');
      setRoute('quote-builder');
      return;
    }
    if (nextRoute === 'cv-builder') {
      setResumeVisitKey((k) => k + 1);
    }
    setRoute(nextRoute);
  }, []);

  const [quotes, setQuotes] = useState<QuoteDocument[]>([]);
  const [invoices, setInvoices] = useState<InvoiceDocument[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [libraryItems, setLibraryItems] = useState<ReusableItem[]>([]);
  const [tools, setTools] = useState<MicroTool[]>(DEFAULT_TOOLS);
  const [maintenanceConfig, setMaintenanceConfig] = useState<MaintenanceConfig>(() =>
    getCachedMaintenanceConfig() || DEFAULT_MAINTENANCE_CONFIG
  );
  const [maintenancePreviewConfig, setMaintenancePreviewConfig] =
    useState<MaintenanceConfig | null>(null);

  const [activeQuoteId, setActiveQuoteId] = useState<string | null>(null);
  const [draftOverride, setDraftOverride] = useState<QuoteDocument | null>(null);

  const [activeInvoiceId, setActiveInvoiceId] = useState<string | null>(null);
  const [invoiceDraftOverride, setInvoiceDraftOverride] = useState<InvoiceDocument | null>(null);

  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [paymentModalInvoice, setPaymentModalInvoice] = useState<InvoiceDocument | null>(null);
  const [editingPayment, setEditingPayment] = useState<PaymentRecord | null>(null);

  const userUidRef = useRef<string | null>(null);
  useEffect(() => {
    userUidRef.current = userProfile?.uid ?? null;
  }, [userProfile?.uid]);

  useEffect(() => {
    void testFirestoreConnection().then(setConnectionStatus);

    const handleOnline = () => {
      setIsOnline(true);
      void testFirestoreConnection().then(setConnectionStatus);
      if (userUidRef.current) {
        void updateUserOnlinePresence(userUidRef.current, true);
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
      setConnectionStatus({ checked: true, offline: true });
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    const refreshPendingCount = () => {
      setPendingSyncCount(getPendingOpsCount(userProfile?.uid));
    };
    refreshPendingCount();
    return subscribeOfflineStore(refreshPendingCount);
  }, [userProfile?.uid]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [route, devisSection]);

  const loadWorkspaceData = useCallback(async (uid: string) => {
    setDataLoading(true);
    try {
      const [qList, invList, payList, cList, lList, tList] = await Promise.all([
        fetchUserQuotes(uid),
        fetchUserInvoices(uid),
        fetchUserPayments(uid),
        fetchUserClients(uid),
        fetchLibraryItems(uid),
        fetchToolsCatalog().catch(() => DEFAULT_TOOLS),
      ]);
      setQuotes(qList);
      setInvoices(invList);
      setPayments(payList);
      setClients(cList);
      setLibraryItems(lList);
      setTools(tList);
    } finally {
      setDataLoading(false);
    }
  }, []);

  const clearSignedOutState = useCallback(() => {
    inFlightSyncRef.current = null;
    userProfileRef.current = null;
    startupAppliedForUidRef.current = null;
    setUserProfile(null);
    setQuotes([]);
    setInvoices([]);
    setPayments([]);
    setClients([]);
    setLibraryItems([]);
  }, []);

  const syncSignedInUser = useCallback(
    async (
      targetUser: User,
      options?: { skipVerificationReload?: boolean }
    ): Promise<UserProfile | null> => {
      if (userProfileRef.current && userProfileRef.current.uid === targetUser.uid) {
        return userProfileRef.current;
      }

      if (inFlightSyncRef.current && inFlightSyncRef.current.uid === targetUser.uid) {
        return inFlightSyncRef.current.promise;
      }

      const syncToken = ++syncTokenSeqRef.current;

      const run = async (): Promise<UserProfile | null> => {
        const isStillActive = () =>
          inFlightSyncRef.current?.token === syncToken &&
          auth.currentUser?.uid === targetUser.uid;

        try {
          if (!options?.skipVerificationReload && !targetUser.emailVerified && isBrowserOnline()) {
            await targetUser.reload().catch(() => undefined);
            if (!isStillActive()) return null;
          }

          const activeUser =
            auth.currentUser?.uid === targetUser.uid ? auth.currentUser : targetUser;
          const eligibility = validateAuthenticatedAccountEligibility(activeUser);
          if (!eligibility.ok) {
            userProfileRef.current = null;
            setUserProfile(null);
            setQuotes([]);
            setInvoices([]);
            setPayments([]);
            setClients([]);
            setLibraryItems([]);
            await signOutUnverifiedUser();
            setAuthError(
              eligibility.reason === 'gmail-only'
                ? tRef.current.auth.validationGmailOnly
                : tRef.current.auth.emailNotVerifiedHint
            );
            return null;
          }

          if (!options?.skipVerificationReload && isBrowserOnline()) {
            await activeUser.getIdToken(true).catch(() => undefined);
            if (!isStillActive()) return null;
          }

          const profile = await ensureUserProfile(activeUser, {
            language: languageRef.current,
            theme: themeRef.current,
            currency: 'MAD',
          });

          if (!isStillActive()) return null;

          if (profile.disabled) {
            setDisabledAccount(true);
            userProfileRef.current = null;
            setUserProfile(null);
            await signOutUser();
            return null;
          }

          setDisabledAccount(false);
          setAuthError(null);
          userProfileRef.current = profile;
          setUserProfile(profile);

          if (startupAppliedForUidRef.current !== profile.uid) {
            startupAppliedForUidRef.current = profile.uid;
            if (!initialMediaLaunchRef.current.initialStudioRoute) {
              const userAppPrefs = loadWorkspaceAppSettings(profile.uid);
              setRoute(userAppPrefs.defaultStartRoute);
              setDevisSection(userAppPrefs.defaultDevisSection);
            }
          }

          if (profile.preferences.language) {
            setLanguageRef.current(profile.preferences.language);
          }
          if (profile.preferences.theme) {
            setThemeRef.current(profile.preferences.theme);
          }

          await loadWorkspaceData(profile.uid);
          return profile;
        } catch (err) {
          if (!isStillActive()) return null;
          const code = getFirebaseAuthErrorCode(err);
          if (code === 'auth/email-not-verified' || code === 'auth/gmail-only-required') {
            await signOutUnverifiedUser();
            userProfileRef.current = null;
            setUserProfile(null);
            setAuthError(
              code === 'auth/gmail-only-required'
                ? tRef.current.auth.validationGmailOnly
                : tRef.current.auth.emailNotVerifiedHint
            );
          } else {
            userProfileRef.current = null;
            setUserProfile(null);
            setAuthError(parseUserFriendlyError(err));
          }
          return null;
        } finally {
          if (inFlightSyncRef.current?.token === syncToken) {
            inFlightSyncRef.current = null;
          }
        }
      };

      const promise = run();
      inFlightSyncRef.current = { uid: targetUser.uid, token: syncToken, promise };
      return promise;
    },
    [loadWorkspaceData]
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      const seq = ++authSeqRef.current;

      let waitedForHandshake = false;
      if (isVerificationHandshakeActive()) {
        waitedForHandshake = true;
        await waitForVerificationHandshake();
        if (authSeqRef.current !== seq) {
          return;
        }
      }

      const currentUser = waitedForHandshake ? auth.currentUser : firebaseUser;

      if (!currentUser) {
        if (!isBrowserOnline()) {
          const offlineSession = await getDesktopOfflineSession();
          if (authSeqRef.current !== seq) {
            return;
          }
          if (
            offlineSession &&
            !offlineSession.disabled &&
            offlineSession.emailVerified !== false &&
            (offlineSession.authProvider === 'google' ||
              offlineSession.authProvider === undefined ||
              isOfficialGmailAddress(offlineSession.email))
          ) {
            await initOfflineVaultForUser(offlineSession.uid);
            if (authSeqRef.current !== seq) {
              return;
            }
            setDisabledAccount(false);
            setAuthError(null);
            userProfileRef.current = offlineSession;
            setUserProfile(offlineSession);
            if (offlineSession.preferences.language) {
              setLanguageRef.current(offlineSession.preferences.language);
            }
            if (offlineSession.preferences.theme) {
              setThemeRef.current(offlineSession.preferences.theme);
            }
            await loadWorkspaceData(offlineSession.uid);
            if (authSeqRef.current === seq) {
              setAuthReady(true);
            }
            return;
          }
        }
        clearSignedOutState();
        setAuthReady(true);
        return;
      }

      try {
        await syncSignedInUser(currentUser);
      } finally {
        if (authSeqRef.current === seq) {
          setAuthReady(true);
        }
      }
    });

    return unsubscribe;
  }, [clearSignedOutState, loadWorkspaceData, syncSignedInUser]);

  const handleSyncNow = useCallback(async () => {
    if (
      !userProfile ||
      !isOnline ||
      !auth.currentUser ||
      auth.currentUser.uid !== userProfile.uid ||
      !auth.currentUser.emailVerified
    ) {
      return;
    }
    setSyncingNow(true);
    try {
      const res = await syncPendingOfflineChanges(userProfile.uid);
      setPendingSyncCount(res.remaining);
      if (res.synced > 0) {
        await loadWorkspaceData(userProfile.uid);
      }
    } finally {
      setSyncingNow(false);
    }
  }, [isOnline, loadWorkspaceData, userProfile]);

  useEffect(() => {
    if (!isOnline || !userProfile || pendingSyncCount === 0) return;
    if (!auth.currentUser || auth.currentUser.uid !== userProfile.uid) return;
    void handleSyncNow();
  }, [handleSyncNow, isOnline, pendingSyncCount, userProfile]);

  // Real-time tools catalog sync (Admin activations/deactivations apply immediately across all clients)
  useEffect(() => {
    if (!authReady || !userProfile || !isOnline) return;
    if (!auth.currentUser || auth.currentUser.uid !== userProfile.uid) return;
    return subscribeToolsCatalog((nextTools) => {
      setTools(nextTools);
    });
  }, [authReady, isOnline, userProfile?.uid]);

  // Real-time current user profile enforcement (instant block / role updates)
  useEffect(() => {
    if (!authReady || !userProfile || !isOnline) return;
    if (!auth.currentUser || auth.currentUser.uid !== userProfile.uid) return;
    return subscribeCurrentUserProfile(userProfile.uid, (patch) => {
      if (patch.disabled) {
        authSeqRef.current += 1;
        setDisabledAccount(true);
        clearSignedOutState();
        void signOutUser();
        return;
      }
      setUserProfile((prev) => {
        if (!prev) return prev;
        if (prev.role === patch.role && prev.disabled === patch.disabled) return prev;
        return { ...prev, role: patch.role, disabled: patch.disabled };
      });
    });
  }, [authReady, isOnline, userProfile?.uid]);

  const isAdmin = isWorkspaceAdmin(userProfile);

  // Real-time maintenance configuration sync (persists offline in localStorage)
  useEffect(() => {
    if (!isOnline) return;
    return subscribeMaintenanceConfig((nextConfig) => {
      setMaintenanceConfig(nextConfig);
    });
  }, [isOnline]);

  // Keep non-admin users out of routes marked coming_soon, deactivated, or hidden by Admin
  // and ensure the web-only Desktop Downloads page never renders in Electron Desktop builds
  useEffect(() => {
    if (route === 'desktop-app' && isElectronRuntime()) {
      setRoute('dashboard');
      return;
    }
    if (!userProfile) return;
    if (!isRouteToolEnabled(route, tools, isAdmin)) {
      setRoute('dashboard');
    }
  }, [route, tools, userProfile, isAdmin]);

  // Track real tool usage per session navigation (deduped per user+route)
  const lastTrackedRouteKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!authReady || !userProfile || userProfile.disabled || !isOnline) return;
    if (
      !auth.currentUser ||
      auth.currentUser.uid !== userProfile.uid ||
      !auth.currentUser.emailVerified
    ) {
      return;
    }
    const sessionKey = `${userProfile.uid}:${route}`;
    if (lastTrackedRouteKeyRef.current === sessionKey) return;
    lastTrackedRouteKeyRef.current = sessionKey;
    void recordUserToolActivity(userProfile.uid, route);
  }, [authReady, isOnline, route, userProfile]);

  // Reset tracked route ref on sign out so next sign-in records session usage
  useEffect(() => {
    if (!userProfile) {
      lastTrackedRouteKeyRef.current = null;
    }
  }, [userProfile]);

  // Update online presence cleanly on tab focus/blur or page hide
  useEffect(() => {
    if (!authReady || !userProfile || userProfile.disabled) return;
    const uid = userProfile.uid;
    const handleVisibility = () => {
      if (!isBrowserOnline()) return;
      if (document.visibilityState === 'visible') {
        void updateUserOnlinePresence(uid, true);
      } else if (document.visibilityState === 'hidden') {
        void updateUserOnlinePresence(uid, false);
      }
    };
    const handlePageHide = () => {
      void updateUserOnlinePresence(uid, false);
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [authReady, userProfile?.uid, userProfile?.disabled]);

  const mapAuthErrorMessage = useCallback(
    (err: unknown, mode: 'google' | 'email'): string => {
      const code = getFirebaseAuthErrorCode(err);
      if (code === 'auth/desktop-oauth-unconfigured') {
        return t.auth.desktopOauthUnconfiguredHint;
      }
      if (code === 'auth/desktop-oauth-invalid-config') {
        const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
        return `${t.auth.desktopOauthInvalidConfigHint}${detail}`;
      }
      if (code === 'auth/desktop-oauth-canceled') {
        return t.auth.desktopOauthCanceledHint;
      }
      if (code === 'auth/desktop-oauth-timeout') {
        return t.auth.desktopOauthTimeoutHint;
      }
      if (code === 'auth/desktop-oauth-in-progress') {
        return t.auth.desktopOauthInProgressHint;
      }
      if (code === 'auth/desktop-oauth-blocked') {
        const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
        return `${t.auth.desktopOauthBlockedHint}${detail}`;
      }
      if (code === 'auth/desktop-oauth-failed') {
        const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
        return `${t.auth.desktopOauthFailedHint}${detail}`;
      }
      if (code === 'auth/operation-not-allowed') {
        return mode === 'email' ? t.auth.emailPasswordDisabledHint : t.auth.providerDisabledHint;
      }
      if (code === 'auth/popup-blocked' || code === 'auth/popup-closed-by-user') {
        return t.auth.popupBlockedHint;
      }
      if (code === 'auth/unauthorized-domain') {
        return t.auth.unauthorizedDomainHint;
      }
      if (code === 'auth/invalid-credential' && mode === 'google') {
        return t.auth.desktopGoogleCredentialInvalidHint;
      }
      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        return t.auth.invalidCredentialsHint;
      }
      if (code === 'auth/email-already-in-use') {
        return t.auth.emailInUseHint;
      }
      if (code === 'auth/weak-password') {
        return t.auth.weakPasswordHint;
      }
      if (code === 'auth/gmail-only-required') {
        return t.auth.validationGmailOnly;
      }
      if (code === 'auth/email-not-verified') {
        return mode === 'google' ? t.auth.emailVerificationRequired : t.auth.emailNotVerifiedHint;
      }
      if (code === 'auth/invalid-email') {
        return t.auth.invalidEmailHint;
      }
      if (code === 'auth/too-many-requests') {
        return t.auth.tooManyRequestsHint;
      }
      if (code === 'auth/network-request-failed') {
        return t.auth.networkErrorHint;
      }
      return t.auth.genericSignInError;
    },
    [t.auth]
  );

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    setDisabledAccount(false);
    try {
      const signedInUser = await signInWithGoogle();
      await syncSignedInUser(signedInUser, { skipVerificationReload: true });
    } catch (err) {
      setAuthError(mapAuthErrorMessage(err, 'google'));
    } finally {
      setSigningIn(false);
    }
  };

  const handleCancelGoogleSignIn = () => {
    void getDesktopBridge()?.cancelGoogleSignIn?.();
  };

  const handleEmailSignIn = async (email: string, password: string): Promise<boolean> => {
    setSigningIn(true);
    setAuthError(null);
    setDisabledAccount(false);
    try {
      const signedInUser = await signInWithEmail(email, password);
      const profile = await syncSignedInUser(signedInUser, { skipVerificationReload: true });
      return Boolean(profile);
    } catch (err) {
      setAuthError(mapAuthErrorMessage(err, 'email'));
      return false;
    } finally {
      setSigningIn(false);
    }
  };

  const handleEmailSignUp = async (
    fullName: string,
    email: string,
    password: string
  ): Promise<{ ok: boolean; verificationRequired?: boolean; email?: string }> => {
    setSigningIn(true);
    setAuthError(null);
    setDisabledAccount(false);
    try {
      const res = await signUpWithEmail(fullName, email, password);
      return { ok: true, verificationRequired: res.verificationRequired, email: res.email };
    } catch (err) {
      setAuthError(mapAuthErrorMessage(err, 'email'));
      return { ok: false };
    } finally {
      setSigningIn(false);
    }
  };

  const handleResetPassword = async (email: string): Promise<boolean> => {
    setSigningIn(true);
    setAuthError(null);
    setDisabledAccount(false);
    try {
      await resetPasswordForEmail(email);
      return true;
    } catch (err) {
      setAuthError(mapAuthErrorMessage(err, 'email'));
      return false;
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    authSeqRef.current += 1;
    clearSignedOutState();
    await signOutUser();
    setMaintenancePreviewConfig(null);
    setRoute('dashboard');
    setDevisSection('quotes');
    setActiveQuoteId(null);
    setDraftOverride(null);
    setActiveInvoiceId(null);
    setInvoiceDraftOverride(null);
  };

  const handleDeleteAccount = async (password?: string) => {
    await deleteCurrentUserAccount({ password });
    authSeqRef.current += 1;
    clearSignedOutState();
    setMaintenancePreviewConfig(null);
    setRoute('dashboard');
    setDevisSection('quotes');
    setActiveQuoteId(null);
    setDraftOverride(null);
    setActiveInvoiceId(null);
    setInvoiceDraftOverride(null);
  };

  // ============================================================================
  // QUOTE ACTIONS
  // ============================================================================

  const handleNewQuote = () => {
    if (!userProfile) return;
    const blank = createBlankQuote({
      ownerId: userProfile.uid,
      currency: userProfile.preferences.currency || 'MAD',
      sellerName: userProfile.preferences.defaultSellerName || userProfile.displayName || '',
      sellerDetails: userProfile.preferences.defaultSellerDetails || '',
      defaultTaxRate: userProfile.preferences.defaultTaxRate ?? 20,
      defaultTerms: userProfile.preferences.defaultTerms || '',
    });
    setActiveQuoteId(null);
    setDraftOverride(blank);
    setDevisSection('quotes');
    setRoute('quote-builder');
  };

  const handleOpenQuote = (quoteId: string) => {
    setDraftOverride(null);
    setActiveQuoteId(quoteId);
    setDevisSection('quotes');
    setRoute('quote-builder');
  };

  const handleCreateQuoteForClient = (client: ClientRecord) => {
    if (!userProfile) return;
    const blank = createBlankQuote({
      ownerId: userProfile.uid,
      currency: userProfile.preferences.currency || 'MAD',
      sellerName: userProfile.preferences.defaultSellerName || userProfile.displayName || '',
      sellerDetails: userProfile.preferences.defaultSellerDetails || '',
      defaultTaxRate: userProfile.preferences.defaultTaxRate ?? 20,
      defaultTerms: userProfile.preferences.defaultTerms || '',
    });
    blank.clientId = client.id;
    blank.clientName = client.company ? `${client.name} — ${client.company}` : client.name;
    blank.billingAddress = client.billingAddress || '';
    blank.shippingAddress = client.shippingAddress || client.billingAddress || '';
    setActiveQuoteId(null);
    setDraftOverride(blank);
    setDevisSection('quotes');
    setRoute('quote-builder');
  };

  const handleSaveQuote = async (quote: QuoteDocument, isNew: boolean): Promise<QuoteDocument> => {
    if (!userProfile) throw new Error('Not authenticated');
    const saved = await saveQuoteDocument(userProfile.uid, quote, isNew);
    setQuotes((prev) => {
      const exists = prev.some((q) => q.id === saved.id);
      return exists ? prev.map((q) => (q.id === saved.id ? saved : q)) : [saved, ...prev];
    });
    return saved;
  };

  const handleDeleteQuote = async (quoteId: string) => {
    await deleteQuoteDocument(quoteId, userProfile?.uid);
    setQuotes((prev) => prev.filter((q) => q.id !== quoteId));
    if (activeQuoteId === quoteId) {
      setActiveQuoteId(null);
    }
  };

  // ============================================================================
  // INVOICE ACTIONS
  // ============================================================================

  const handleNewInvoice = () => {
    if (!userProfile) return;
    const blank = createBlankInvoice({
      ownerId: userProfile.uid,
      currency: userProfile.preferences.currency || 'MAD',
      sellerName: userProfile.preferences.defaultSellerName || userProfile.displayName || '',
      sellerDetails: userProfile.preferences.defaultSellerDetails || '',
      defaultTaxRate: userProfile.preferences.defaultTaxRate ?? 20,
      defaultTerms: userProfile.preferences.defaultTerms || '',
    });
    setActiveInvoiceId(null);
    setInvoiceDraftOverride(blank);
    setDevisSection('invoices');
    setRoute('quote-builder');
  };

  const handleOpenInvoice = (invoiceId: string) => {
    setInvoiceDraftOverride(null);
    setActiveInvoiceId(invoiceId);
    setDevisSection('invoices');
    setRoute('quote-builder');
  };

  const handleCreateInvoiceForClient = (client: ClientRecord) => {
    if (!userProfile) return;
    const blank = createBlankInvoice({
      ownerId: userProfile.uid,
      currency: userProfile.preferences.currency || 'MAD',
      sellerName: userProfile.preferences.defaultSellerName || userProfile.displayName || '',
      sellerDetails: userProfile.preferences.defaultSellerDetails || '',
      defaultTaxRate: userProfile.preferences.defaultTaxRate ?? 20,
      defaultTerms: userProfile.preferences.defaultTerms || '',
    });
    blank.clientId = client.id;
    blank.clientName = client.company ? `${client.name} — ${client.company}` : client.name;
    blank.billingAddress = client.billingAddress || '';
    blank.shippingAddress = client.shippingAddress || client.billingAddress || '';
    setActiveInvoiceId(null);
    setInvoiceDraftOverride(blank);
    setDevisSection('invoices');
    setRoute('quote-builder');
  };

  const handleConvertQuoteToInvoice = (quote: QuoteDocument) => {
    const converted = convertQuoteToInvoice(quote);
    setActiveInvoiceId(null);
    setInvoiceDraftOverride(converted);
    setDevisSection('invoices');
    setRoute('quote-builder');
  };

  const handleSaveInvoice = async (
    invoice: InvoiceDocument,
    isNew: boolean
  ): Promise<InvoiceDocument> => {
    if (!userProfile) throw new Error('Not authenticated');
    const saved = await saveInvoiceDocument(userProfile.uid, invoice, isNew);
    setInvoices((prev) => {
      const exists = prev.some((inv) => inv.id === saved.id);
      return exists ? prev.map((inv) => (inv.id === saved.id ? saved : inv)) : [saved, ...prev];
    });
    return saved;
  };

  const handleDeleteInvoice = async (invoiceId: string) => {
    await deleteInvoiceDocument(invoiceId, userProfile?.uid);
    setInvoices((prev) => prev.filter((inv) => inv.id !== invoiceId));
    if (activeInvoiceId === invoiceId) {
      setActiveInvoiceId(null);
    }
  };

  // ============================================================================
  // PAYMENT ACTIONS (with automatic Invoice balance synchronization)
  // ============================================================================

  const syncInvoiceBalance = async (invoiceId: string, updatedPaymentsList: PaymentRecord[]) => {
    if (!userProfile) return;
    const targetInvoice = invoices.find((inv) => inv.id === invoiceId);
    if (!targetInvoice) return;

    const totalPaid = Number(
      updatedPaymentsList
        .filter((p) => p.invoiceId === invoiceId)
        .reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
        .toFixed(2)
    );

    const savedInv = await saveInvoiceDocument(
      userProfile.uid,
      {
        ...targetInvoice,
        amountPaid: totalPaid,
        balanceDue: Math.max(0, Number((targetInvoice.grandTotal - totalPaid).toFixed(2))),
      },
      false
    );
    setInvoices((prev) => prev.map((inv) => (inv.id === savedInv.id ? savedInv : inv)));
  };

  const handleOpenRecordPayment = (
    invoice?: InvoiceDocument | null,
    editing?: PaymentRecord | null
  ) => {
    setPaymentModalInvoice(invoice ?? null);
    setEditingPayment(editing ?? null);
    setPaymentModalOpen(true);
  };

  const handleSavePayment = async (payment: PaymentRecord, isNew: boolean) => {
    if (!userProfile) throw new Error('Not authenticated');
    const saved = await savePaymentRecord(userProfile.uid, payment, isNew);
    const nextPayments = isNew
      ? [saved, ...payments]
      : payments.map((p) => (p.id === saved.id ? saved : p));
    setPayments(nextPayments);
    await syncInvoiceBalance(saved.invoiceId, nextPayments);
  };

  const handleDeletePayment = async (paymentId: string) => {
    const target = payments.find((p) => p.id === paymentId);
    await deletePaymentRecord(paymentId, userProfile?.uid);
    const nextPayments = payments.filter((p) => p.id !== paymentId);
    setPayments(nextPayments);
    if (target) {
      await syncInvoiceBalance(target.invoiceId, nextPayments);
    }
  };

  // ============================================================================
  // CLIENTS, ITEM LIBRARY & PREFERENCES
  // ============================================================================

  const handleSaveClient = async (
    client: Omit<ClientRecord, 'ownerId' | 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ): Promise<ClientRecord> => {
    if (!userProfile) throw new Error('Not authenticated');
    const saved = await saveClientRecord(userProfile.uid, client, isNew);
    setClients((prev) =>
      isNew ? [saved, ...prev] : prev.map((c) => (c.id === saved.id ? saved : c))
    );
    return saved;
  };

  const handleDeleteClient = async (clientId: string) => {
    await deleteClientRecord(clientId, userProfile?.uid);
    setClients((prev) => prev.filter((c) => c.id !== clientId));
  };

  const handleSaveLibraryItem = async (
    item: Omit<ReusableItem, 'ownerId' | 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => {
    if (!userProfile) throw new Error('Not authenticated');
    const saved = await saveLibraryItem(userProfile.uid, item, isNew);
    setLibraryItems((prev) =>
      isNew ? [saved, ...prev] : prev.map((i) => (i.id === saved.id ? saved : i))
    );
  };

  const handleDeleteLibraryItem = async (itemId: string) => {
    await deleteLibraryItem(itemId, userProfile?.uid);
    setLibraryItems((prev) => prev.filter((i) => i.id !== itemId));
  };

  const handleSavePreferences = async (prefs: UserPreferences) => {
    if (!userProfile) return;
    const savedPrefs = await saveUserPreferences(userProfile.uid, prefs);
    setUserProfile((prev) => (prev ? { ...prev, preferences: savedPrefs } : prev));
  };

  const handleRefreshTools = async () => {
    const fresh = await fetchToolsCatalog();
    setTools(fresh);
  };

  const devisSectionTitleMap: Record<DevisSubSection, string> = {
    overview: t.devisSuite.subNav.overview,
    clients: t.devisSuite.subNav.clients,
    articles: t.devisSuite.subNav.articles,
    quotes: t.devisSuite.subNav.quotes,
    invoices: t.devisSuite.subNav.invoices,
    payments: t.devisSuite.subNav.payments,
  };

  const pageTitleMap: Record<AppRoute, string> = {
    dashboard: t.nav.dashboard,
    'quote-builder': `${t.nav.quoteBuilder} / ${devisSectionTitleMap[devisSection]}`,
    'cv-builder': t.resume.studioTitle,
    'qr-studio': t.qrStudio.title,
    'image-studio': t.imageStudio.title,
    'media-downloader': t.mediaDownloader.title,
    'pdf-studio': t.pdfStudio.title,
    'security-studio': t.securityStudio.title,
    'developer-studio': t.developerStudio.title,
    clients: t.clients.title,
    'desktop-app': t.desktopDownload.title,
    settings: t.settings.title,
    admin: t.admin.title,
  };

  const handleRefreshMaintenance = async () => {
    if (!isOnline) {
      setMaintenanceConfig(getCachedMaintenanceConfig());
      return;
    }
    const fresh = await fetchMaintenanceConfig();
    setMaintenanceConfig(fresh);
  };

  const handleExportWorkspaceBackup = useCallback(() => {
    if (!userProfile) return;
    const backup = {
      exportedAt: new Date().toISOString(),
      app: 'FikraLab',
      account: {
        uid: userProfile.uid,
        email: userProfile.email,
        displayName: userProfile.displayName,
        preferences: userProfile.preferences,
        appSettings: loadWorkspaceAppSettings(userProfile.uid),
      },
      workspace: {
        quotes,
        invoices,
        payments,
        clients,
        libraryItems,
        resumes: loadUserResumes(userProfile.uid),
        savedQrCodes: loadSavedQrCodes(userProfile.uid),
      },
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fikralab-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }, [clients, invoices, libraryItems, payments, quotes, userProfile]);

  const isSplitDevisView =
    route === 'quote-builder' &&
    (devisSection === 'quotes' || devisSection === 'invoices' || devisSection === 'payments');

  const todayIso = new Date().toISOString().slice(0, 10);
  const convertedQuoteIds = new Set(
    invoices.filter((inv) => inv.status !== 'void' && inv.sourceQuoteId).map((inv) => inv.sourceQuoteId!)
  );

  const sidebarMetrics = {
    clientsCount: clients.length,
    articlesCount: libraryItems.length,
    quotesCount: quotes.length,
    invoicesCount: invoices.filter((inv) => inv.status !== 'void').length,
    paymentsCount: payments.length,
    overdueInvoicesCount: invoices.filter(
      (inv) =>
        inv.status !== 'void' &&
        inv.status !== 'paid' &&
        inv.balanceDue > 0 &&
        (inv.status === 'overdue' || (inv.dueDate ? inv.dueDate < todayIso : false))
    ).length,
    readyQuotesCount: quotes.filter(
      (q) => q.status === 'accepted' && !convertedQuoteIds.has(q.id)
    ).length,
  };

  const isGuestOfflineToolRoute =
    (route === 'pdf-studio' ||
      route === 'image-studio' ||
      route === 'media-downloader' ||
      route === 'security-studio' ||
      route === 'developer-studio') &&
    isRouteToolEnabled(route, tools, false);

  const isAdminPreviewingMaintenance = Boolean(userProfile && isAdmin && maintenancePreviewConfig);

  const topViewKey = !authReady
    ? 'loading'
    : !userProfile && isGuestOfflineToolRoute
      ? maintenanceConfig.enabled
        ? 'maintenance'
        : 'guest-tool'
      : !userProfile
        ? 'auth'
        : isAdminPreviewingMaintenance || (maintenanceConfig.enabled && !isAdmin)
          ? 'maintenance'
          : 'workspace';

  const handleBootOverlayComplete = useCallback(() => {
    if (reloadingOverlayOpen) {
      markReloadCompleted();
      window.location.reload();
      return;
    }
    setBootMinElapsed(true);
  }, [reloadingOverlayOpen]);

  const handleTitlebarThemeToggle = useCallback(() => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    if (userProfile) {
      void saveUserPreferences(userProfile.uid, {
        ...userProfile.preferences,
        theme: nextTheme,
      })
        .then((savedPrefs) => {
          setUserProfile((prev) => (prev ? { ...prev, preferences: savedPrefs } : prev));
        })
        .catch(() => {});
    }
  }, [setTheme, theme, userProfile]);

  const windowContextLabel = publicQrId
    ? t.qrStudio.title
    : topViewKey === 'workspace' || topViewKey === 'guest-tool'
      ? pageTitleMap[route]
      : topViewKey === 'auth'
        ? t.auth.title
        : topViewKey === 'maintenance'
          ? t.maintenance.kicker
          : undefined;

  if (publicQrId) {
    return (
      <>
        <WindowTitlebar
          contextLabel={windowContextLabel}
          isOnline={isOnline}
          pendingSyncCount={pendingSyncCount}
          syncingNow={syncingNow}
          onSyncNow={handleSyncNow}
          onThemeToggle={handleTitlebarThemeToggle}
        />
        <PublicQrLandingScreen
          qrId={publicQrId}
          currentUserUid={userProfile?.uid}
          onEditQrInStudio={userProfile ? handleEditQrInStudio : undefined}
          onExitPublicQr={userProfile ? handleExitPublicQrPreview : undefined}
        />
      </>
    );
  }

  return (
    <>
      <AppBootLoader
        open={bootOverlayOpen || reloadingOverlayOpen}
        onComplete={handleBootOverlayComplete}
      />
      <WindowTitlebar
        contextLabel={windowContextLabel}
        isOnline={isOnline}
        pendingSyncCount={pendingSyncCount}
        syncingNow={syncingNow}
        onSyncNow={handleSyncNow}
        showCommandBar={topViewKey === 'workspace'}
        onThemeToggle={handleTitlebarThemeToggle}
      />
      {isElectronRuntime() && <UpdatePromptBanner />}
      <WhatsNewModal />
      <AnimatePresence mode="wait">
      {topViewKey === 'loading' && (
        <motion.div
          key="loading"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="relative min-h-[calc(100dvh-var(--window-header-height,0px))] w-full overflow-hidden bg-slate-50 dark:bg-[#0B1120]"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_72%_58%_at_50%_46%,rgba(37,99,235,0.11),transparent_70%)] dark:bg-[radial-gradient(ellipse_72%_58%_at_50%_46%,rgba(59,130,246,0.22),transparent_70%)]"
          />
        </motion.div>
      )}

      {topViewKey === 'maintenance' && (
        <motion.div
          key="maintenance"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        >
          <MaintenanceScreen
            config={isAdminPreviewingMaintenance && maintenancePreviewConfig ? maintenancePreviewConfig : maintenanceConfig}
            isOnline={isOnline}
            user={userProfile}
            isAdminPreview={isAdminPreviewingMaintenance}
            onExitPreview={
              isAdminPreviewingMaintenance
                ? () => {
                    setMaintenancePreviewConfig(null);
                    setRoute('admin');
                  }
                : undefined
            }
            onCheckStatus={handleRefreshMaintenance}
            onSignOut={userProfile ? handleSignOut : undefined}
            onRequestAdminSignIn={
              !userProfile
                ? () => {
                    if (
                      window.location.search.includes('tool=') ||
                      window.location.search.includes('mediaUrl=')
                    ) {
                      window.history.replaceState({}, '', window.location.pathname);
                    }
                    setRoute('dashboard');
                  }
                : undefined
            }
          />
        </motion.div>
      )}

      {topViewKey === 'auth' && (
        <motion.div
          key="auth"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        >
          <AuthScreen
            signingIn={signingIn}
            authError={authError}
            disabledAccount={disabledAccount}
            connectionStatus={connectionStatus}
            isOnline={isOnline}
            maintenanceActive={maintenanceConfig.enabled}
            onGoogleSignIn={handleGoogleSignIn}
            onCancelGoogleSignIn={handleCancelGoogleSignIn}
            onEmailSignIn={handleEmailSignIn}
            onEmailSignUp={handleEmailSignUp}
            onResetPassword={handleResetPassword}
            onClearAuthError={() => setAuthError(null)}
          />
        </motion.div>
      )}

      {topViewKey === 'guest-tool' && (
        <motion.div
          key={`guest-${route}`}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="min-h-[calc(100vh-var(--window-header-height,0px))] flex flex-col bg-[#FAF9F6] dark:bg-[#090B10] text-slate-900 dark:text-slate-100"
        >
          <header className="no-print h-14 sm:h-16 px-3.5 sm:px-6 lg:px-8 bg-white/88 dark:bg-[#0D111A]/88 backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800/85 flex items-center justify-between gap-2.5 sm:gap-4 sticky top-[var(--window-header-height,0px)] z-30">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => {
                  if (
                    window.location.search.includes('tool=') ||
                    window.location.search.includes('mediaUrl=')
                  ) {
                    window.history.replaceState({}, '', window.location.pathname);
                  }
                  setRoute('dashboard');
                }}
                aria-label={t.app.backToSignIn}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-slate-200/90 dark:border-slate-700/85 bg-slate-50/90 dark:bg-slate-900/90 hover:border-amber-400 text-slate-700 dark:text-slate-200 transition-colors shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180 shrink-0" />
                <span className="hidden sm:inline">{t.app.backToSignIn}</span>
              </button>

              <div className="hidden sm:flex items-center shrink-0">
                <BrandLogo variant="icon" size="sm" />
              </div>

              <h1 className="font-display text-sm sm:text-base font-semibold tracking-tight text-slate-950 dark:text-white truncate">
                {pageTitleMap[route]}
              </h1>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {!isOnline && (
                <span
                  title={t.app.offlineSavedLocally}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1 rounded-xl border border-amber-200 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-300 text-xs font-medium whitespace-nowrap"
                >
                  <WifiOff className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden md:inline">{t.app.offlineModeLabel}</span>
                </span>
              )}

              <div className="relative inline-flex items-center">
                <Globe className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 absolute start-2.5 pointer-events-none" />
                <select
                  aria-label={t.nav.languageLabel}
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                  className="min-h-[36px] ps-7 pe-2 py-1 text-xs font-semibold rounded-xl border border-slate-200/90 dark:border-slate-700/85 bg-slate-50/90 dark:bg-slate-900/90 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.nativeLabel}
                    </option>
                  ))}
                </select>
              </div>

              {!titlebarActive && (
                <button
                  type="button"
                  onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                  aria-label={theme === 'dark' ? t.settings.themeLight : t.settings.themeDark}
                  className="min-h-[36px] min-w-[36px] p-2 rounded-xl border border-slate-200/90 dark:border-slate-700/85 bg-slate-50/90 dark:bg-slate-900/90 hover:border-amber-400 text-slate-700 dark:text-amber-400 flex items-center justify-center transition-colors"
                >
                  {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>
              )}

              <PWAInstallButton compact />

              {isOnline && (
                <div className="hidden sm:inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={handleGoogleSignIn}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap"
                  >
                    <LogIn className="w-3.5 h-3.5 shrink-0" />
                    <span>{signingIn ? t.auth.signingIn : t.auth.continueWithGoogle}</span>
                  </button>
                  {signingIn && isElectronRuntime() && (
                    <button
                      type="button"
                      onClick={handleCancelGoogleSignIn}
                      className="inline-flex items-center min-h-[36px] px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-200/90 dark:border-slate-700/85 bg-slate-50/90 dark:bg-slate-900/90 hover:border-amber-400 rounded-xl transition-colors whitespace-nowrap"
                    >
                      {t.auth.cancelGoogleSignIn}
                    </button>
                  )}
                </div>
              )}
            </div>
          </header>

          {authError && (
            <div
              role="alert"
              className="no-print px-4 sm:px-6 lg:px-8 py-2.5 bg-rose-50/95 dark:bg-rose-950/50 border-b border-rose-200 dark:border-rose-900 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between gap-3"
            >
              <span>{authError}</span>
              <button
                type="button"
                onClick={() => setAuthError(null)}
                className="font-semibold underline shrink-0"
              >
                {t.common.close}
              </button>
            </div>
          )}

          {!isOnline && (
            <div className="no-print px-4 sm:px-6 lg:px-8 py-2 bg-amber-50/90 dark:bg-amber-950/40 border-b border-amber-200/80 dark:border-amber-800/60 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
              <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span className="truncate">{t.app.guestOfflineNote}</span>
            </div>
          )}

          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1360px] w-full mx-auto">
            {route === 'pdf-studio' && <PdfStudioScreen isOnline={isOnline} />}
            {route === 'security-studio' && <SecurityStudioScreen isOnline={isOnline} />}
            {route === 'developer-studio' && <DeveloperStudioScreen isOnline={isOnline} />}
            {route === 'image-studio' && <ImageStudioScreen isOnline={isOnline} />}
            {route === 'media-downloader' && (
              <MediaDownloaderScreen
                isOnline={isOnline}
                initialMediaUrl={initialMediaLaunch.mediaUrl}
                initialFormat={initialMediaLaunch.format}
                onConsumeInitialMedia={() => {
                  setInitialMediaLaunch({ openDownloader: false, mediaUrl: null, format: null, initialStudioRoute: null });
                  if (window.location.search.includes('mediaUrl') || window.location.search.includes('tool=')) {
                    window.history.replaceState({}, '', window.location.pathname);
                  }
                }}
              />
            )}
          </main>
        </motion.div>
      )}

      {topViewKey === 'workspace' && userProfile && (
        <motion.div
          key="workspace"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="print:transform-none"
        >
          <AppShell
            user={userProfile}
            activeRoute={route}
            devisSection={devisSection}
            tools={tools}
            sidebarMetrics={sidebarMetrics}
            onNavigate={navigateToRoute}
            onSelectDevisSection={setDevisSection}
            onQuickNewQuote={handleNewQuote}
            onQuickNewInvoice={handleNewInvoice}
        onLanguageChange={(nextLang) => {
          setLanguage(nextLang);
          void handleSavePreferences({ ...userProfile.preferences, language: nextLang }).catch(() => {});
        }}
        onThemeChange={(nextTheme) => {
          setTheme(nextTheme);
          void handleSavePreferences({ ...userProfile.preferences, theme: nextTheme }).catch(() => {});
        }}
        onSignOut={handleSignOut}
        pageTitle={pageTitleMap[route]}
        fullBleed={isSplitDevisView}
        isOnline={isOnline}
        pendingSyncCount={pendingSyncCount}
        syncingNow={syncingNow}
        onSyncNow={handleSyncNow}
        maintenanceBypassActive={maintenanceConfig.enabled && isAdmin}
        onPreviewMaintenance={
          isAdmin ? () => setMaintenancePreviewConfig(maintenanceConfig) : undefined
        }
      >
        {route === 'dashboard' && (
          <DashboardScreen
            user={userProfile}
            quotes={quotes}
            invoices={invoices}
            payments={payments}
            clients={clients}
            libraryItems={libraryItems}
            tools={tools}
            loading={dataLoading}
            isOnline={isOnline}
            pendingSyncCount={pendingSyncCount}
            syncingNow={syncingNow}
            onSyncNow={handleSyncNow}
            onNavigate={navigateToRoute}
            onSelectDevisSection={setDevisSection}
            onOpenQuote={handleOpenQuote}
            onOpenInvoice={handleOpenInvoice}
            onNewQuote={handleNewQuote}
            onNewInvoice={handleNewInvoice}
            onRecordPayment={(inv) => handleOpenRecordPayment(inv ?? null, null)}
          />
        )}

        {route === 'quote-builder' && (
          <DevisWorkspace
            user={userProfile}
            section={devisSection}
            onSelectSection={setDevisSection}
            dataLoading={dataLoading}
            quotes={quotes}
            invoices={invoices}
            payments={payments}
            clients={clients}
            libraryItems={libraryItems}
            activeQuoteId={activeQuoteId}
            quoteDraftOverride={draftOverride}
            onClearQuoteDraftOverride={() => setDraftOverride(null)}
            onSelectQuoteId={setActiveQuoteId}
            onSaveQuote={handleSaveQuote}
            onDeleteQuote={handleDeleteQuote}
            onOpenQuote={handleOpenQuote}
            onNewQuote={handleNewQuote}
            onConvertToInvoice={handleConvertQuoteToInvoice}
            activeInvoiceId={activeInvoiceId}
            invoiceDraftOverride={invoiceDraftOverride}
            onClearInvoiceDraftOverride={() => setInvoiceDraftOverride(null)}
            onSelectInvoiceId={setActiveInvoiceId}
            onSaveInvoice={handleSaveInvoice}
            onDeleteInvoice={handleDeleteInvoice}
            onOpenInvoice={handleOpenInvoice}
            onNewInvoice={handleNewInvoice}
            onOpenRecordPayment={handleOpenRecordPayment}
            onDeletePayment={handleDeletePayment}
            onSaveClient={handleSaveClient}
            onDeleteClient={handleDeleteClient}
            onCreateQuoteForClient={handleCreateQuoteForClient}
            onCreateInvoiceForClient={handleCreateInvoiceForClient}
            onSaveLibraryItem={handleSaveLibraryItem}
            onDeleteLibraryItem={handleDeleteLibraryItem}
          />
        )}

        {route === 'cv-builder' && (
          <ResumeBuilderScreen
            user={userProfile}
            visitKey={resumeVisitKey}
            onOpenSettings={() => navigateToRoute('settings')}
          />
        )}

        {route === 'qr-studio' && (
          <QrStudioScreen
            user={userProfile}
            initialDynamicQrId={editingDynamicQrId}
            onClearInitialDynamicQr={() => setEditingDynamicQrId(null)}
            onOpenPublicQrPreview={handleOpenPublicQrPreview}
          />
        )}

        {route === 'image-studio' && <ImageStudioScreen isOnline={isOnline} />}

        {route === 'media-downloader' && (
          <MediaDownloaderScreen
            isOnline={isOnline}
            initialMediaUrl={initialMediaLaunch.mediaUrl}
            initialFormat={initialMediaLaunch.format}
            onConsumeInitialMedia={() => {
              setInitialMediaLaunch({ openDownloader: false, mediaUrl: null, format: null, initialStudioRoute: null });
              if (window.location.search.includes('mediaUrl') || window.location.search.includes('tool=')) {
                window.history.replaceState({}, '', window.location.pathname);
              }
            }}
          />
        )}

        {route === 'pdf-studio' && <PdfStudioScreen isOnline={isOnline} />}
        {route === 'security-studio' && <SecurityStudioScreen isOnline={isOnline} />}
        {route === 'developer-studio' && <DeveloperStudioScreen isOnline={isOnline} />}

        {route === 'clients' && (
          <ClientsScreen
            clients={clients}
            loading={dataLoading}
            onSaveClient={async (c, isNew) => {
              await handleSaveClient(c, isNew);
            }}
            onDeleteClient={handleDeleteClient}
            onCreateQuoteForClient={handleCreateQuoteForClient}
            onCreateInvoiceForClient={handleCreateInvoiceForClient}
          />
        )}

        {route === 'desktop-app' && !isElectronRuntime() && <DesktopDownloadScreen />}

        {route === 'settings' && (
          <SettingsScreen
            user={userProfile}
            tools={tools}
            isOnline={isOnline}
            pendingSyncCount={pendingSyncCount}
            syncingNow={syncingNow}
            workspaceStats={{
              quotesCount: quotes.length,
              invoicesCount: invoices.length,
              paymentsCount: payments.length,
              clientsCount: clients.length,
              articlesCount: libraryItems.length,
              resumesCount: loadUserResumes(userProfile.uid).length,
              qrCodesCount: loadSavedQrCodes(userProfile.uid).length,
            }}
            onSyncNow={handleSyncNow}
            onRefreshCloudData={() => loadWorkspaceData(userProfile.uid)}
            onExportWorkspaceBackup={handleExportWorkspaceBackup}
            onSendPasswordReset={() => resetPasswordForEmail(userProfile.email)}
            onSignOut={handleSignOut}
            onSavePreferences={handleSavePreferences}
            onDeleteAccount={handleDeleteAccount}
          />
        )}

        {route === 'admin' && (
          <AdminScreen
            currentUser={userProfile}
            tools={tools}
            maintenanceConfig={maintenanceConfig}
            isOnline={isOnline}
            onToolsChanged={handleRefreshTools}
            onMaintenanceUpdated={setMaintenanceConfig}
            onPreviewMaintenance={(draft) => setMaintenancePreviewConfig(draft)}
          />
        )}
      </AppShell>

          <RecordPaymentModal
            open={paymentModalOpen}
            ownerId={userProfile.uid}
            invoices={invoices}
            preselectedInvoice={paymentModalInvoice}
            editingPayment={editingPayment}
            onClose={() => {
              setPaymentModalOpen(false);
              setPaymentModalInvoice(null);
              setEditingPayment(null);
            }}
            onSavePayment={handleSavePayment}
          />
        </motion.div>
      )}
    </AnimatePresence>
    </>
  );
}

export default function App() {
  const [motionMode, setMotionMode] = useState<'user' | 'always' | 'never'>(() =>
    motionPreferenceToFramerConfig(loadWorkspaceAppSettings().motionPreference)
  );

  useEffect(() => {
    const syncMotion = (e: Event) => {
      const detail = (e as CustomEvent<WorkspaceAppSettings>).detail;
      if (detail?.motionPreference) {
        setMotionMode(motionPreferenceToFramerConfig(detail.motionPreference));
      } else {
        setMotionMode(motionPreferenceToFramerConfig(loadWorkspaceAppSettings().motionPreference));
      }
    };
    window.addEventListener(APP_SETTINGS_CHANGED_EVENT, syncMotion);
    return () => window.removeEventListener(APP_SETTINGS_CHANGED_EVENT, syncMotion);
  }, []);

  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion={motionMode}>
        <ThemeProvider>
          <I18nProvider>
            <WorkspaceApp />
          </I18nProvider>
        </ThemeProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
