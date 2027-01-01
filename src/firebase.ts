import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
  User as FirebaseUser
} from 'firebase/auth';
import {
  initializeFirestore,
  getFirestore,
  doc,
  getDocFromServer
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
function createFirestoreDb() {
  try {
    return initializeFirestore(
      app,
      {
        experimentalAutoDetectLongPolling: true,
        ignoreUndefinedProperties: true
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}
export const db = createFirestoreDb();
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const DRIVE_SCOPES: string[] = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.activity',
  'https://www.googleapis.com/auth/drive.activity.readonly',
  'https://www.googleapis.com/auth/drive.appdata',
  'https://www.googleapis.com/auth/drive.apps.readonly',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.install',
  'https://www.googleapis.com/auth/drive.meet.readonly',
  'https://www.googleapis.com/auth/drive.metadata',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/drive.photos.readonly',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.scripts'
];

const googleDriveProvider = new GoogleAuthProvider();
DRIVE_SCOPES.forEach(scope => googleDriveProvider.addScope(scope));
googleDriveProvider.setCustomParameters({ prompt: 'select_account' });

// Strictly in-memory OAuth access token cache (never stored in localStorage/sessionStorage)
let cachedDriveAccessToken: string | null = null;
let cachedDriveUserEmail: string | null = null;
let cachedDriveUserName: string | null = null;
let cachedDriveUserPhoto: string | null = null;

onAuthStateChanged(auth, user => {
  if (!user) {
    cachedDriveAccessToken = null;
    cachedDriveUserEmail = null;
    cachedDriveUserName = null;
    cachedDriveUserPhoto = null;
  }
});

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map(provider => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  const attempt = async (): Promise<boolean> => {
    try {
      await getDocFromServer(doc(db, 'test', 'connection'));
      return true;
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('the client is offline') || msg.includes('unavailable')) {
        return false;
      }
      // Permission denied or non-existent doc still confirms live server reachability
      return true;
    }
  };
  if (await attempt()) return true;
  await new Promise(resolve => window.setTimeout(resolve, 2000));
  const ok = await attempt();
  if (!ok) {
    console.warn('Firestore sedang tidak terjangkau (mode offline sementara). Aplikasi tetap berjalan dengan penyimpanan lokal.');
  }
  return ok;
}

export const signInWithGoogleAccount = async (): Promise<FirebaseUser> => {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
};

export const signInWithEmailAccount = async (
  email: string,
  password: string
): Promise<FirebaseUser> => {
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  return result.user;
};

export const registerWithEmailAccount = async (
  email: string,
  password: string
): Promise<FirebaseUser> => {
  const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
  try {
    await sendEmailVerification(result.user);
  } catch {
    // Email verification best-effort; caller handles unverified state
  }
  return result.user;
};

export const sendVerificationToCurrentUser = async (): Promise<void> => {
  if (!auth.currentUser) throw new Error('Belum masuk ke akun Firebase.');
  await sendEmailVerification(auth.currentUser);
};

export const sendPasswordResetToEmail = async (email: string): Promise<void> => {
  await sendPasswordResetEmail(auth, email.trim());
};

export const connectGoogleDriveAccount = async (): Promise<{
  user: FirebaseUser;
  accessToken: string;
}> => {
  const result = await signInWithPopup(auth, googleDriveProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Gagal mendapatkan token akses Google Drive dari akun Google.');
  }
  cachedDriveAccessToken = credential.accessToken;
  cachedDriveUserEmail = result.user.email || null;
  cachedDriveUserName = result.user.displayName || null;
  cachedDriveUserPhoto = result.user.photoURL || null;
  return { user: result.user, accessToken: credential.accessToken };
};

export const getDriveAccessToken = (): string | null => cachedDriveAccessToken;

export const getDriveSessionInfo = (): {
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
} => ({
  email: cachedDriveUserEmail || auth.currentUser?.email || null,
  displayName: cachedDriveUserName || auth.currentUser?.displayName || null,
  photoURL: cachedDriveUserPhoto || auth.currentUser?.photoURL || null
});

export const clearDriveAccessToken = (): void => {
  cachedDriveAccessToken = null;
  cachedDriveUserEmail = null;
  cachedDriveUserName = null;
  cachedDriveUserPhoto = null;
};

export const signOutGoogleAccount = async (): Promise<void> => {
  clearDriveAccessToken();
  await signOut(auth);
};

export { onAuthStateChanged };
export type { FirebaseUser };
