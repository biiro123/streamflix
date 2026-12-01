import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type { DiscountCode, MarketingBanner, SupportTicket, TitleItem, UserProfile } from './types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export async function signInWithGooglePopup(): Promise<{ firebaseUser: FirebaseUser; idToken: string }> {
  const result = await signInWithPopup(auth, googleProvider);
  const idToken = await result.user.getIdToken();
  return { firebaseUser: result.user, idToken };
}

export async function triggerFirebasePasswordResetEmail(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

function clampString(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val.trim() : fallback;
  return s.slice(0, maxLen);
}

function clampStringArray(val: unknown, maxItems: number): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .map((x) => String(x || '').trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, maxItems);
}

function isoFromFirestoreField(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && val) return val;
  return new Date().toISOString();
}

export async function fetchPublishedTitlesFromFirestore(): Promise<TitleItem[]> {
  const pathForList = 'titles';
  try {
    const q = query(collection(db, pathForList), where('status', '==', 'published'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        title: String(data.title || 'Untitled'),
        titleFr: String(data.titleFr || data.title || 'Sans titre'),
        type: data.type === 'series' ? 'series' : 'movie',
        vjName: String(data.vjName || 'VJ Junior'),
        year: Number(data.year) || 2026,
        duration: String(data.duration || '1h 50m'),
        ageRating: String(data.ageRating || '16+'),
        tags: Array.isArray(data.tags) ? data.tags.map(String) : ['Action'],
        cast: Array.isArray(data.cast) ? data.cast.map(String) : ['StreamFlix Cast'],
        language: String(data.language || 'French / English (VJ Translated)'),
        subtitles: Array.isArray(data.subtitles) ? data.subtitles.map(String) : ['English', 'Français'],
        synopsis: String(data.synopsis || 'StreamFlix release.'),
        synopsisFr: String(data.synopsisFr || data.synopsis || 'Sortie StreamFlix.'),
        posterUrl: String(data.posterUrl || '/src/assets/images/poster_crime_shadow_1795980292484.jpg'),
        backdropUrl: String(data.backdropUrl || data.posterUrl || '/src/assets/images/hero_showcase_banner_1795980291676.jpg'),
        videoUrl: String(data.videoUrl || ''),
        isFree: Boolean(data.isFree),
        isFeatured: Boolean(data.isFeatured),
        status: (data.status || 'published') as TitleItem['status'],
        seasons: Array.isArray(data.seasons) ? data.seasons : undefined,
        views: Number(data.views) || 0,
        sizeMb: Number(data.sizeMb) || 750,
        createdAt: isoFromFirestoreField(data.createdAt),
        updatedAt: isoFromFirestoreField(data.updatedAt),
      };
    });
  } catch (error) {
    // Allow unauthenticated storefront guests to still fall back cleanly if rules deny; throw formatted info for permission diagnostics
    if (auth.currentUser) {
      handleFirestoreError(error, OperationType.LIST, pathForList);
    }
    return [];
  }
}

export async function persistTitleToFirestore(title: TitleItem): Promise<boolean> {
  if (!auth.currentUser) return false;
  const safeId = title.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const pathForWrite = `titles/${safeId}`;
  try {
    const docRef = doc(db, 'titles', safeId);
    const existingSnap = await getDoc(docRef);
    const payload: Record<string, unknown> = {
      id: safeId,
      title: clampString(title.title, 200, 'Untitled'),
      titleFr: clampString(title.titleFr || title.title, 200, 'Sans titre'),
      type: title.type === 'series' ? 'series' : 'movie',
      vjName: clampString(title.vjName, 80, 'VJ Junior'),
      year: Math.min(2100, Math.max(1900, Math.round(Number(title.year) || 2026))),
      duration: clampString(title.duration, 60, '1h 55m'),
      ageRating: clampString(title.ageRating, 20, '16+'),
      tags: clampStringArray(title.tags, 20),
      cast: clampStringArray(title.cast, 25),
      language: clampString(title.language, 80, 'French / English (VJ Translated)'),
      subtitles: clampStringArray(title.subtitles, 10),
      synopsis: clampString(title.synopsis, 2000, 'Curated StreamFlix cinema release.'),
      synopsisFr: clampString(title.synopsisFr || title.synopsis, 2000, 'Sortie cinéma sur StreamFlix.'),
      posterUrl: clampString(title.posterUrl, 260000, '/src/assets/images/poster_crime_shadow_1795980292484.jpg'),
      backdropUrl: clampString(title.backdropUrl || title.posterUrl, 260000, '/src/assets/images/hero_showcase_banner_1795980291676.jpg'),
      videoUrl: clampString(title.videoUrl, 1024, ''),
      isFree: Boolean(title.isFree),
      isFeatured: Boolean(title.isFeatured),
      status: title.status || 'published',
      views: Math.max(0, Math.round(Number(title.views) || 0)),
      sizeMb: Math.max(0, Math.round(Number(title.sizeMb) || 0)),
      createdAt: existingSnap.exists() ? existingSnap.data()?.createdAt || serverTimestamp() : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (Array.isArray(title.seasons) && title.seasons.length > 0) {
      payload.seasons = title.seasons.slice(0, 50);
    }
    await setDoc(docRef, payload);
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, pathForWrite);
  }
}

export async function deleteTitleFromFirestore(titleId: string): Promise<void> {
  if (!auth.currentUser) return;
  const safeId = titleId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const pathForDelete = `titles/${safeId}`;
  try {
    await deleteDoc(doc(db, 'titles', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, pathForDelete);
  }
}

export async function syncUserProfileToFirestore(uid: string, profile: UserProfile): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  const publicPath = `users/${uid}`;
  const privatePath = `users/${uid}/private/info`;
  try {
    await setDoc(
      doc(db, 'users', uid),
      {
        uid,
        displayName: clampString(profile.fullName, 120, 'StreamFlix Member'),
        language: profile.language === 'fr' ? 'fr' : 'en',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, publicPath);
  }

  try {
    await setDoc(
      doc(db, 'users', uid, 'private', 'info'),
      {
        uid,
        email: clampString(profile.email, 160),
        phone: clampString(profile.phone, 40),
        subscriptionPlan: clampString(profile.subscription?.planId || '', 40),
        subscriptionStatus: profile.subscription?.status || 'none',
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, privatePath);
  }
}

export async function persistBannerToFirestore(banner: MarketingBanner): Promise<void> {
  if (!auth.currentUser) return;
  const safeId = banner.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  try {
    await setDoc(doc(db, 'banners', safeId), {
      id: safeId,
      title: clampString(banner.title, 160, 'Featured'),
      subtitle: clampString(banner.subtitle, 240, 'Now streaming'),
      imageUrl: clampString(banner.imageUrl, 2048, '/src/assets/images/hero_showcase_banner_1795980291676.jpg'),
      active: Boolean(banner.active),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `banners/${safeId}`);
  }
}

export async function persistDiscountCodeToFirestore(codeObj: DiscountCode): Promise<void> {
  if (!auth.currentUser) return;
  const safeId = codeObj.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  try {
    await setDoc(doc(db, 'discountCodes', safeId), {
      id: safeId,
      code: clampString(codeObj.code.toUpperCase().replace(/[^A-Z0-9_-]/g, ''), 40, 'PROMO10'),
      discountPercent: Math.min(95, Math.max(1, Math.round(codeObj.discountPercent))),
      usageCount: Math.max(0, Math.round(codeObj.usageCount)),
      maxUses: Math.max(1, Math.round(codeObj.maxUses)),
      active: Boolean(codeObj.active),
      expiresAt: clampString(codeObj.expiresAt, 64, '2026-12-31'),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `discountCodes/${safeId}`);
  }
}

export async function persistTicketToFirestore(ticket: SupportTicket): Promise<void> {
  if (!auth.currentUser) return;
  const safeId = ticket.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  try {
    await setDoc(doc(db, 'supportTickets', safeId), {
      id: safeId,
      userId: auth.currentUser.uid,
      customerName: clampString(ticket.customerName, 120, 'Customer'),
      subject: clampString(ticket.subject, 200, 'Support inquiry'),
      category: clampString(ticket.category, 60, 'Streaming'),
      status: ticket.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `supportTickets/${safeId}`);
  }
}
