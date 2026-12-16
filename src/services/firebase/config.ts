import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

const useDefaultDb =
  !firebaseConfig.firestoreDatabaseId || firebaseConfig.firestoreDatabaseId === '(default)';

function createFirestoreInstance(): Firestore {
  const databaseId = useDefaultDb ? undefined : firebaseConfig.firestoreDatabaseId;
  try {
    return initializeFirestore(
      app,
      {
        experimentalAutoDetectLongPolling: true,
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      databaseId
    );
  } catch {
    return databaseId ? getFirestore(app, databaseId) : getFirestore(app);
  }
}

export const db = createFirestoreInstance();

export const auth = getAuth(app);

export const FIREBASE_METADATA = {
  projectId: firebaseConfig.projectId,
  firestoreDatabaseId: firebaseConfig.firestoreDatabaseId || '(default)',
  authDomain: firebaseConfig.authDomain,
};

export interface FirebaseConnectionStatus {
  checked: boolean;
  offline: boolean;
  errorMessage?: string;
}

export function isBrowserOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

export function isOfflineOrNetworkError(error: unknown): boolean {
  if (!isBrowserOnline()) return true;
  if (!error) return false;

  const code =
    typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code).toLowerCase()
      : '';
  if (
    code.includes('unavailable') ||
    code.includes('network-request-failed') ||
    code.includes('failed-precondition') ||
    code.includes('deadline-exceeded')
  ) {
    return true;
  }

  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    msg.includes('the client is offline') ||
    msg.includes('client is offline') ||
    msg.includes('unavailable') ||
    msg.includes('network-request-failed') ||
    msg.includes('network error') ||
    msg.includes('failed to fetch') ||
    msg.includes('offline')
  );
}

export async function testFirestoreConnection(): Promise<FirebaseConnectionStatus> {
  if (!isBrowserOnline()) {
    return { checked: true, offline: true };
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { checked: true, offline: false };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (isOfflineOrNetworkError(error)) {
      return {
        checked: true,
        offline: true,
        errorMessage: msg,
      };
    }
    // Permission denied or not-found means Firestore server responded normally.
    return { checked: true, offline: false };
  }
}
