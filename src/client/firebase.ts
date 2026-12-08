/**
 * Firebase Client SDK initialization (Auth + Firestore) using firebase-applet-config.json.
 * Implements mandatory testConnection() and structured handleFirestoreError() logging.
 */

import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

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
  path: string | null,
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
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testFirestoreConnection();

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

/**
 * Syncs authenticated user profile to Firestore (PII isolated to owner/admin by rules).
 */
export async function syncUserProfileToFirestore(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    await setDoc(
      doc(db, 'users', user.uid),
      {
        uid: user.uid,
        displayName: user.displayName || user.email || 'Campus User',
        email: user.email || '',
        role: 'student',
        createdAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (error) {
    // Non-fatal sync failure on existing immutable fields; log structured context
    if (error instanceof Error && error.message.includes('Missing or insufficient permissions')) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
}

/**
 * Mirrors a public lost report document into Firestore for signed-in users.
 */
export async function syncLostReportToFirestore(report: {
  id: string;
  ownerUid: string;
  title: string;
  description: string;
  category: string;
  lostAt: string;
  location: { lat: number; lng: number; label: string };
  status: string;
}): Promise<void> {
  if (!auth.currentUser) return;
  const path = `lostReports/${report.id}`;
  try {
    await setDoc(doc(db, 'lostReports', report.id), {
      id: report.id,
      ownerUid: report.ownerUid,
      title: report.title.slice(0, 120),
      description: report.description.slice(0, 1500),
      category: report.category,
      lostAt: report.lostAt,
      locationLabel: report.location.label.slice(0, 200),
      lat: report.location.lat,
      lng: report.location.lng,
      status: report.status,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Mirrors a public found item listing (strictly NO hidden attributes) into Firestore.
 */
export async function syncFoundItemToFirestore(item: {
  id: string;
  finderUid: string;
  title: string;
  description: string;
  category: string;
  foundAt: string;
  location: { lat: number; lng: number; label: string };
  currentHolding: string;
  status: string;
}): Promise<void> {
  if (!auth.currentUser) return;
  const path = `foundItems/${item.id}`;
  try {
    await setDoc(doc(db, 'foundItems', item.id), {
      id: item.id,
      finderUid: item.finderUid,
      title: item.title.slice(0, 120),
      description: item.description.slice(0, 1500),
      category: item.category,
      foundAt: item.foundAt,
      locationLabel: item.location.label.slice(0, 200),
      lat: item.location.lat,
      lng: item.location.lng,
      currentHolding: item.currentHolding,
      status: item.status,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
