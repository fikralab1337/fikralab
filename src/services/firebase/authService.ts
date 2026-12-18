import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  GoogleAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  increment,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  isOfficialGmailAddress,
  normalizeEmailAddress,
  validateAuthenticatedAccountEligibility,
} from '../../core/emailPolicy';
import { getDesktopBridge, isElectronRuntime } from '../../core/platform';
import {
  ADMIN_EMAIL,
  type AppRoute,
  type ClientPlatform,
  type UserPreferences,
  type UserProfile,
} from '../../core/types';
import {
  clearOfflineVaultForUser,
  enqueuePendingOp,
  getCachedUserProfile,
  getPendingOps,
  initOfflineVaultForUser,
  setActiveOfflineUid,
  setCachedProfilePreferences,
  setCachedUserProfile,
} from '../offline/offlineStore';
import { auth, db, isBrowserOnline, isOfflineOrNetworkError } from './config';
import { deleteAllUserWorkspaceData } from './dataService';
import { handleFirestoreError, OperationType } from './errors';

const DEFAULT_PREFERENCES: UserPreferences = {
  language: 'en',
  theme: 'light',
  currency: 'MAD',
  defaultSellerName: '',
  defaultSellerDetails: '',
  defaultTaxRate: 20,
  defaultTerms: '',
};

const WEB_LAST_SESSION_KEY = 'fikralab.lastSession.v1';
const SAFE_UID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

let verificationHandshakeDepth = 0;
let handshakeWaiters: Array<() => void> = [];

export function isVerificationHandshakeActive(): boolean {
  return verificationHandshakeDepth > 0;
}

export function waitForVerificationHandshake(): Promise<void> {
  if (verificationHandshakeDepth === 0) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    handshakeWaiters.push(resolve);
  });
}

function beginVerificationHandshake(): void {
  verificationHandshakeDepth += 1;
}

function endVerificationHandshake(): void {
  verificationHandshakeDepth = Math.max(0, verificationHandshakeDepth - 1);
  if (verificationHandshakeDepth === 0 && handshakeWaiters.length > 0) {
    const waiters = handshakeWaiters;
    handshakeWaiters = [];
    for (const resolve of waiters) {
      resolve();
    }
  }
}

function sanitizeCachedOfflineProfile(raw: unknown): UserProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const parsed = raw as UserProfile;
  if (typeof parsed.uid !== 'string' || !SAFE_UID_REGEX.test(parsed.uid)) return null;
  if (typeof parsed.email !== 'string' || !parsed.email.trim()) return null;
  if (parsed.disabled === true) return null;
  if (parsed.emailVerified === false) return null;
  if (parsed.authProvider === 'password' && !isOfficialGmailAddress(parsed.email)) {
    return null;
  }
  return {
    ...parsed,
    preferences: sanitizePreferences(parsed.preferences),
  };
}

async function persistDesktopSession(profile: UserProfile | null): Promise<void> {
  if (profile && (profile.emailVerified === false || profile.disabled)) {
    profile = null;
  }

  if (typeof localStorage !== 'undefined') {
    try {
      if (profile) {
        localStorage.setItem(WEB_LAST_SESSION_KEY, JSON.stringify(profile));
      } else {
        localStorage.removeItem(WEB_LAST_SESSION_KEY);
      }
    } catch {
      // ignore localStorage failure
    }
  }

  const bridge = getDesktopBridge();
  if (bridge?.setOfflineSession) {
    try {
      await bridge.setOfflineSession(profile);
    } catch {
      // ignore desktop IPC failure
    }
  }
}

export async function clearUnverifiedSessionState(): Promise<void> {
  setActiveOfflineUid(null);
  await persistDesktopSession(null);
}

export async function signOutUnverifiedUser(): Promise<void> {
  await clearUnverifiedSessionState();
  try {
    await firebaseSignOut(auth);
  } catch {
    // ignore sign-out error
  }
}

export async function getDesktopOfflineSession(): Promise<UserProfile | null> {
  const bridge = getDesktopBridge();
  if (bridge?.getOfflineSession) {
    try {
      const raw = await bridge.getOfflineSession();
      if (raw) {
        const sanitized = sanitizeCachedOfflineProfile(raw);
        if (sanitized) return sanitized;
        await persistDesktopSession(null);
        return null;
      }
    } catch {
      // fall through to localStorage fallback
    }
  }

  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(WEB_LAST_SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        const sanitized = sanitizeCachedOfflineProfile(parsed);
        if (sanitized) return sanitized;
        await persistDesktopSession(null);
      }
    } catch {
      // ignore parse failure
    }
  }
  return null;
}

function mapDesktopOAuthError(
  desktopResult: { code?: string; error?: string },
  fallbackMessage: string
): Error & { code?: string } {
  const err = new Error(desktopResult.error || fallbackMessage) as Error & {
    code?: string;
  };
  switch (desktopResult.code) {
    case 'desktop-oauth-unconfigured':
      err.code = 'auth/desktop-oauth-unconfigured';
      break;
    case 'desktop-oauth-invalid-config':
      err.code = 'auth/desktop-oauth-invalid-config';
      break;
    case 'oauth-canceled':
      err.code = 'auth/desktop-oauth-canceled';
      break;
    case 'oauth-timeout':
      err.code = 'auth/desktop-oauth-timeout';
      break;
    case 'oauth-in-progress':
      err.code = 'auth/desktop-oauth-in-progress';
      break;
    case 'oauth-network-error':
      err.code = 'auth/network-request-failed';
      break;
    case 'oauth-access-blocked':
      err.code = 'auth/desktop-oauth-blocked';
      break;
    case 'oauth-email-unverified':
      err.code = 'auth/email-not-verified';
      break;
    default:
      err.code = 'auth/desktop-oauth-failed';
      break;
  }
  return err;
}

export async function signInWithGoogle(): Promise<User> {
  beginVerificationHandshake();
  try {
    const bridge = getDesktopBridge();
    let user: User;
    if (bridge) {
      const desktopResult = await bridge.signInWithGoogle();
      if (!desktopResult.ok || !desktopResult.idToken) {
        throw mapDesktopOAuthError(desktopResult, 'Desktop Google sign-in failed.');
      }
      const credential = GoogleAuthProvider.credential(
        desktopResult.idToken,
        desktopResult.accessToken
      );
      const result = await signInWithCredential(auth, credential);
      user = result.user;
    } else {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const result = await signInWithPopup(auth, provider);
      user = result.user;
    }

    if (!user.emailVerified) {
      await user.reload().catch(() => undefined);
    }
    const activeUser = auth.currentUser ?? user;
    const eligibility = validateAuthenticatedAccountEligibility(activeUser);
    if (!eligibility.ok) {
      await signOutUnverifiedUser();
      throw createAuthPolicyError(
        eligibility.reason === 'gmail-only' ? 'auth/gmail-only-required' : 'auth/email-not-verified',
        eligibility.reason === 'gmail-only'
          ? 'Only official @gmail.com email addresses are allowed.'
          : 'A verified email address is required to access FikraLab.'
      );
    }
    await activeUser.getIdToken(true).catch(() => undefined);
    return activeUser;
  } finally {
    endVerificationHandshake();
  }
}

function createAuthPolicyError(code: string, message: string): Error & { code: string } {
  const err = new Error(message) as Error & { code: string };
  err.code = code;
  return err;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const cleanEmail = normalizeEmailAddress(email);
  if (!isOfficialGmailAddress(cleanEmail)) {
    throw createAuthPolicyError(
      'auth/gmail-only-required',
      'Only official @gmail.com email addresses are allowed.'
    );
  }

  beginVerificationHandshake();
  try {
    const result = await signInWithEmailAndPassword(auth, cleanEmail, password);
    await result.user.reload().catch(() => undefined);
    const activeUser = auth.currentUser ?? result.user;

    if (!isOfficialGmailAddress(activeUser.email ?? '')) {
      await signOutUnverifiedUser();
      throw createAuthPolicyError(
        'auth/gmail-only-required',
        'Only official @gmail.com email addresses are allowed.'
      );
    }

    if (!activeUser.emailVerified) {
      try {
        await sendEmailVerification(activeUser);
      } catch {
        // ignore verification email throttle/offline errors
      }
      await signOutUnverifiedUser();
      throw createAuthPolicyError(
        'auth/email-not-verified',
        'Please verify your Gmail address using the link we sent to your inbox before signing in.'
      );
    }

    await activeUser.getIdToken(true).catch(() => undefined);
    return activeUser;
  } finally {
    endVerificationHandshake();
  }
}

export interface EmailSignUpResult {
  verificationRequired: boolean;
  email: string;
}

export async function signUpWithEmail(
  fullName: string,
  email: string,
  password: string
): Promise<EmailSignUpResult> {
  const cleanEmail = normalizeEmailAddress(email);
  if (!isOfficialGmailAddress(cleanEmail)) {
    throw createAuthPolicyError(
      'auth/gmail-only-required',
      'Only official @gmail.com email addresses are allowed.'
    );
  }

  beginVerificationHandshake();
  try {
    const result = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    const cleanName = fullName.trim().slice(0, 160);
    if (cleanName) {
      try {
        await updateProfile(result.user, { displayName: cleanName });
      } catch {
        // ignore non-fatal display name update error
      }
    }
    try {
      await sendEmailVerification(result.user);
    } catch {
      // ignore non-fatal verification email throttle/offline errors
    } finally {
      await signOutUnverifiedUser();
    }
    return {
      verificationRequired: true,
      email: cleanEmail,
    };
  } finally {
    endVerificationHandshake();
  }
}

export async function resetPasswordForEmail(email: string): Promise<void> {
  const cleanEmail = normalizeEmailAddress(email);
  if (!isOfficialGmailAddress(cleanEmail)) {
    throw createAuthPolicyError(
      'auth/gmail-only-required',
      'Only official @gmail.com email addresses are allowed.'
    );
  }
  await sendPasswordResetEmail(auth, cleanEmail);
}

export async function signOutUser(): Promise<void> {
  const currentUid = auth.currentUser?.uid;
  if (currentUid && isBrowserOnline() && auth.currentUser?.emailVerified) {
    try {
      await updateDoc(doc(db, 'users', currentUid), {
        isOnline: false,
        lastSeenAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Ignore non-fatal presence update error on sign out
    }
  }
  setActiveOfflineUid(null);
  await persistDesktopSession(null);
  try {
    await firebaseSignOut(auth);
  } catch {
    // Allow clean local sign-out even offline
  }
}

export function userHasPasswordProvider(firebaseUser: User | null = auth.currentUser): boolean {
  if (!firebaseUser) return false;
  return firebaseUser.providerData.some((p) => p.providerId === 'password');
}

export async function deleteCurrentUserAccount(options?: { password?: string }): Promise<void> {
  if (!isBrowserOnline()) {
    const offlineErr = new Error('Internet connection is required to delete your account.') as Error & {
      code?: string;
    };
    offlineErr.code = 'auth/network-request-failed';
    throw offlineErr;
  }

  const firebaseUser = auth.currentUser;
  if (!firebaseUser) {
    const authErr = new Error('Authentication session expired. Please sign in again.') as Error & {
      code?: string;
    };
    authErr.code = 'auth/requires-recent-login';
    throw authErr;
  }

  const hasPassword = userHasPasswordProvider(firebaseUser);
  const hasGoogle = firebaseUser.providerData.some((p) => p.providerId === 'google.com');

  // Re-authenticate BEFORE deleting any Firestore data so failed verification never erases data
  if (hasPassword) {
    const cleanPassword = options?.password ?? '';
    if (!cleanPassword || !firebaseUser.email) {
      const credErr = new Error('Current password is required to confirm account deletion.') as Error & {
        code?: string;
      };
      credErr.code = 'auth/missing-password';
      throw credErr;
    }
    const credential = EmailAuthProvider.credential(firebaseUser.email, cleanPassword);
    await reauthenticateWithCredential(firebaseUser, credential);
  } else if (hasGoogle) {
    const lastSignInMs = firebaseUser.metadata.lastSignInTime
      ? Date.parse(firebaseUser.metadata.lastSignInTime)
      : 0;
    const isRecent = Number.isFinite(lastSignInMs) && Date.now() - lastSignInMs < 3 * 60 * 1000;

    if (!isRecent) {
      const bridge = getDesktopBridge();
      if (bridge) {
        const desktopResult = await bridge.signInWithGoogle();
        if (!desktopResult.ok || !desktopResult.idToken) {
          throw mapDesktopOAuthError(desktopResult, 'Desktop Google verification failed.');
        }
        const credential = GoogleAuthProvider.credential(
          desktopResult.idToken,
          desktopResult.accessToken
        );
        await reauthenticateWithCredential(firebaseUser, credential);
      } else {
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        await reauthenticateWithPopup(firebaseUser, provider);
      }
    }
  }

  const uid = firebaseUser.uid;
  if (firebaseUser.emailVerified) {
    await deleteAllUserWorkspaceData(uid);
  }

  await clearOfflineVaultForUser(uid);
  await persistDesktopSession(null);

  await deleteUser(firebaseUser);
}

export function sanitizePreferences(raw?: Partial<UserPreferences>): UserPreferences {
  return {
    language: raw?.language ?? DEFAULT_PREFERENCES.language,
    theme: raw?.theme ?? DEFAULT_PREFERENCES.theme,
    currency: raw?.currency ?? DEFAULT_PREFERENCES.currency,
    defaultSellerName: (raw?.defaultSellerName ?? '').slice(0, 160),
    defaultSellerDetails: (raw?.defaultSellerDetails ?? '').slice(0, 500),
    defaultTaxRate:
      typeof raw?.defaultTaxRate === 'number' && Number.isFinite(raw.defaultTaxRate)
        ? Math.min(100, Math.max(0, raw.defaultTaxRate))
        : 20,
    defaultTerms: (raw?.defaultTerms ?? '').slice(0, 4000),
  };
}

function mapTimestamp(val: unknown): string | undefined {
  if (
    val &&
    typeof val === 'object' &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return typeof val === 'string' ? val : undefined;
}

function buildFallbackOfflineProfile(
  firebaseUser: User,
  authProvider: 'google' | 'password',
  localPreferences?: Partial<UserPreferences>,
  cached?: UserProfile | null
): UserProfile {
  const isDesignatedAdmin =
    firebaseUser.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase() &&
    firebaseUser.emailVerified === true;

  if (cached && cached.uid === firebaseUser.uid) {
    return {
      ...cached,
      displayName: firebaseUser.displayName || cached.displayName || firebaseUser.email || 'User',
      photoURL: firebaseUser.photoURL ?? cached.photoURL,
      emailVerified: true,
      authProvider,
      preferences: sanitizePreferences(cached.preferences ?? localPreferences),
    };
  }

  return {
    uid: firebaseUser.uid,
    email: firebaseUser.email ?? '',
    displayName: (firebaseUser.displayName ?? firebaseUser.email ?? 'User').slice(0, 160),
    photoURL: firebaseUser.photoURL ?? undefined,
    role: isDesignatedAdmin ? 'admin' : 'user',
    disabled: false,
    emailVerified: true,
    authProvider,
    preferences: sanitizePreferences(localPreferences),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export async function ensureUserProfile(
  firebaseUser: User,
  localPreferences?: Partial<UserPreferences>
): Promise<UserProfile> {
  const eligibility = validateAuthenticatedAccountEligibility(firebaseUser);
  if (!eligibility.ok) {
    await clearUnverifiedSessionState();
    throw createAuthPolicyError(
      eligibility.reason === 'gmail-only' ? 'auth/gmail-only-required' : 'auth/email-not-verified',
      eligibility.reason === 'gmail-only'
        ? 'Only official @gmail.com email addresses are allowed.'
        : 'Please verify your Gmail address before accessing your workspace.'
    );
  }

  await initOfflineVaultForUser(firebaseUser.uid);

  const cachedVaultProfile = getCachedUserProfile(firebaseUser.uid);
  const desktopSession = await getDesktopOfflineSession();
  const matchingCached =
    cachedVaultProfile ??
    (desktopSession && desktopSession.uid === firebaseUser.uid ? desktopSession : null);

  if (!isBrowserOnline()) {
    const offlineProfile = buildFallbackOfflineProfile(
      firebaseUser,
      eligibility.authProvider,
      localPreferences,
      matchingCached
    );
    setCachedUserProfile(offlineProfile);
    await persistDesktopSession(offlineProfile);
    return offlineProfile;
  }

  const path = `users/${firebaseUser.uid}`;
  const ref = doc(db, 'users', firebaseUser.uid);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    if (isOfflineOrNetworkError(error)) {
      const offlineProfile = buildFallbackOfflineProfile(
        firebaseUser,
        eligibility.authProvider,
        localPreferences,
        matchingCached
      );
      setCachedUserProfile(offlineProfile);
      await persistDesktopSession(offlineProfile);
      return offlineProfile;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }

  const isDesignatedAdmin =
    firebaseUser.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase() &&
    firebaseUser.emailVerified === true;

  const currentPlatform: ClientPlatform = isElectronRuntime() ? 'desktop' : 'web';

  if (!snap.exists()) {
    const prefs = sanitizePreferences(matchingCached?.preferences ?? localPreferences);
    const role: 'admin' | 'user' = isDesignatedAdmin ? 'admin' : 'user';
    const payload: Record<string, unknown> = {
      uid: firebaseUser.uid,
      email: (firebaseUser.email ?? '').slice(0, 200),
      displayName: (firebaseUser.displayName ?? firebaseUser.email ?? 'User').slice(0, 160),
      role,
      disabled: false,
      preferences: prefs,
      lastPlatform: currentPlatform,
      isOnline: true,
      loginCount: 1,
      lastToolId: 'dashboard',
      toolUsage: {},
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastLoginAt: serverTimestamp(),
      lastSeenAt: serverTimestamp(),
    };
    if (firebaseUser.photoURL) {
      payload.photoURL = firebaseUser.photoURL.slice(0, 1000);
    }

    const newProfile: UserProfile = {
      uid: firebaseUser.uid,
      email: firebaseUser.email ?? '',
      displayName: String(payload.displayName),
      photoURL: firebaseUser.photoURL ?? undefined,
      role,
      disabled: false,
      emailVerified: true,
      authProvider: eligibility.authProvider,
      preferences: prefs,
      lastPlatform: currentPlatform,
      isOnline: true,
      loginCount: 1,
      lastToolId: 'dashboard',
      toolUsage: {},
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    try {
      await setDoc(ref, payload);
    } catch (error) {
      if (!isOfflineOrNetworkError(error)) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    }

    setCachedUserProfile(newProfile);
    await persistDesktopSession(newProfile);
    return newProfile;
  }

  const hasPendingPrefs = getPendingOps(firebaseUser.uid).some(
    (op) => op.entity === 'preferences'
  );

  const data = snap.data();
  const existingProfile: UserProfile = {
    uid: String(data.uid ?? firebaseUser.uid),
    email: String(data.email ?? firebaseUser.email ?? ''),
    displayName: String(data.displayName ?? firebaseUser.displayName ?? ''),
    photoURL: typeof data.photoURL === 'string' ? data.photoURL : firebaseUser.photoURL ?? undefined,
    role: data.role === 'admin' || isDesignatedAdmin ? 'admin' : 'user',
    disabled: Boolean(data.disabled),
    emailVerified: true,
    authProvider: eligibility.authProvider,
    preferences: sanitizePreferences(
      hasPendingPrefs
        ? matchingCached?.preferences
        : (data.preferences as Partial<UserPreferences> | undefined) ?? matchingCached?.preferences
    ),
    lastPlatform: data.lastPlatform === 'desktop' ? 'desktop' : data.lastPlatform === 'web' ? 'web' : currentPlatform,
    isOnline: true,
    loginCount: typeof data.loginCount === 'number' ? data.loginCount : 1,
    lastToolId: typeof data.lastToolId === 'string' ? data.lastToolId : undefined,
    toolUsage:
      data.toolUsage && typeof data.toolUsage === 'object'
        ? (data.toolUsage as Record<string, number>)
        : undefined,
    createdAt: mapTimestamp(data.createdAt),
    updatedAt: mapTimestamp(data.updatedAt),
    lastLoginAt: mapTimestamp(data.lastLoginAt),
    lastSeenAt: mapTimestamp(data.lastSeenAt),
  };

  setCachedUserProfile(existingProfile);
  await persistDesktopSession(existingProfile);

  // Record lastLoginAt, platform & loginCount asynchronously without blocking startups
  if (!existingProfile.disabled) {
    const updatePayload: Record<string, unknown> = {
      displayName: (firebaseUser.displayName ?? existingProfile.displayName ?? 'User').slice(0, 160),
      lastPlatform: currentPlatform,
      isOnline: true,
      loginCount: increment(1),
      updatedAt: serverTimestamp(),
      lastLoginAt: serverTimestamp(),
      lastSeenAt: serverTimestamp(),
    };
    if (firebaseUser.photoURL) {
      updatePayload.photoURL = firebaseUser.photoURL.slice(0, 1000);
    }
    void updateDoc(ref, updatePayload).catch(() => {
      // Non-blocking telemetry update
    });
  }

  return existingProfile;
}

const ALLOWED_TRACKED_ROUTES = new Set<AppRoute>([
  'dashboard',
  'quote-builder',
  'cv-builder',
  'qr-studio',
  'image-studio',
  'media-downloader',
  'pdf-studio',
  'security-studio',
  'developer-studio',
  'clients',
  'settings',
  'admin',
]);

export async function recordUserToolActivity(uid: string, routeId: AppRoute): Promise<void> {
  if (!uid || !ALLOWED_TRACKED_ROUTES.has(routeId)) return;
  if (!isBrowserOnline() || !auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return;
  }
  const currentPlatform: ClientPlatform = isElectronRuntime() ? 'desktop' : 'web';
  try {
    await updateDoc(doc(db, 'users', uid), {
      lastPlatform: currentPlatform,
      isOnline: true,
      lastToolId: routeId,
      [`toolUsage.${routeId}`]: increment(1),
      lastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking telemetry update
  }
}

export async function updateUserOnlinePresence(uid: string, online: boolean): Promise<void> {
  if (!uid || !isBrowserOnline() || !auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return;
  }
  const currentPlatform: ClientPlatform = isElectronRuntime() ? 'desktop' : 'web';
  try {
    await updateDoc(doc(db, 'users', uid), {
      lastPlatform: currentPlatform,
      isOnline: online,
      lastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking presence update
  }
}

export function subscribeCurrentUserProfile(
  uid: string,
  onChange: (patch: Pick<UserProfile, 'role' | 'disabled'>) => void
): () => void {
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return () => {};
  }
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();
      onChange({
        role: data.role === 'admin' ? 'admin' : 'user',
        disabled: Boolean(data.disabled),
      });
    },
    (error) => {
      if (!isOfflineOrNetworkError(error)) {
        handleFirestoreError(error, OperationType.GET, path);
      }
    }
  );
}

export async function saveUserPreferences(
  uid: string,
  preferences: UserPreferences
): Promise<UserPreferences> {
  const path = `users/${uid}`;
  const clean = sanitizePreferences(preferences);
  setCachedProfilePreferences(uid, clean);

  const cached = getCachedUserProfile(uid);
  if (cached) {
    await persistDesktopSession({ ...cached, preferences: clean });
  }

  if (!isBrowserOnline() || !auth.currentUser?.emailVerified) {
    enqueuePendingOp(uid, {
      entity: 'preferences',
      action: 'update',
      docId: uid,
      payload: clean,
    });
    return clean;
  }

  try {
    await updateDoc(doc(db, 'users', uid), {
      preferences: clean,
      updatedAt: serverTimestamp(),
    });
    return clean;
  } catch (error) {
    if (isOfflineOrNetworkError(error)) {
      enqueuePendingOp(uid, {
        entity: 'preferences',
        action: 'update',
        docId: uid,
        payload: clean,
      });
      return clean;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
