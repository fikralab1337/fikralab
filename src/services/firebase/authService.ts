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

async function persistDesktopSession(profile: UserProfile | null): Promise<void> {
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

export async function getDesktopOfflineSession(): Promise<UserProfile | null> {
  const bridge = getDesktopBridge();
  if (bridge?.getOfflineSession) {
    try {
      const raw = await bridge.getOfflineSession();
      if (raw && typeof raw === 'object' && typeof (raw as UserProfile).uid === 'string') {
        const parsed = raw as UserProfile;
        return {
          ...parsed,
          preferences: sanitizePreferences(parsed.preferences),
        };
      }
    } catch {
      // fall through to localStorage fallback
    }
  }

  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(WEB_LAST_SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as UserProfile;
        if (parsed && typeof parsed.uid === 'string') {
          return {
            ...parsed,
            preferences: sanitizePreferences(parsed.preferences),
          };
        }
      }
    } catch {
      // ignore parse failure
    }
  }
  return null;
}

export async function signInWithGoogle(): Promise<User> {
  const bridge = getDesktopBridge();
  if (bridge) {
    const desktopResult = await bridge.signInWithGoogle();
    if (!desktopResult.ok || !desktopResult.idToken) {
      const err = new Error(desktopResult.error || 'Desktop Google sign-in failed.') as Error & {
        code?: string;
      };
      if (desktopResult.code === 'desktop-oauth-unconfigured') {
        err.code = 'auth/desktop-oauth-unconfigured';
      } else if (desktopResult.code === 'oauth-canceled') {
        err.code = 'auth/popup-closed-by-user';
      }
      throw err;
    }
    const credential = GoogleAuthProvider.credential(
      desktopResult.idToken,
      desktopResult.accessToken
    );
    const result = await signInWithCredential(auth, credential);
    return result.user;
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  return result.user;
}

export async function signUpWithEmail(
  fullName: string,
  email: string,
  password: string
): Promise<User> {
  const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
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
  }
  return result.user;
}

export async function resetPasswordForEmail(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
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
          const err = new Error(desktopResult.error || 'Desktop Google verification failed.') as Error & {
            code?: string;
          };
          if (desktopResult.code === 'desktop-oauth-unconfigured') {
            err.code = 'auth/desktop-oauth-unconfigured';
          } else if (desktopResult.code === 'oauth-canceled') {
            err.code = 'auth/popup-closed-by-user';
          }
          throw err;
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
    preferences: sanitizePreferences(localPreferences),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export async function ensureUserProfile(
  firebaseUser: User,
  localPreferences?: Partial<UserPreferences>
): Promise<UserProfile> {
  await initOfflineVaultForUser(firebaseUser.uid);

  const cachedVaultProfile = getCachedUserProfile(firebaseUser.uid);
  const desktopSession = await getDesktopOfflineSession();
  const matchingCached =
    cachedVaultProfile ??
    (desktopSession && desktopSession.uid === firebaseUser.uid ? desktopSession : null);

  if (!isBrowserOnline()) {
    const offlineProfile = buildFallbackOfflineProfile(firebaseUser, localPreferences, matchingCached);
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
      preferences: prefs,
      lastPlatform: currentPlatform,
      isOnline: true,
      loginCount: 1,
      lastToolId: 'dashboard',
      toolUsage: {},
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    if (firebaseUser.emailVerified) {
      try {
        await setDoc(ref, payload);
      } catch (error) {
        if (!isOfflineOrNetworkError(error)) {
          handleFirestoreError(error, OperationType.CREATE, path);
        }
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
  if (firebaseUser.emailVerified && !existingProfile.disabled) {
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
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) {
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
