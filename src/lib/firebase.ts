import { getAnalytics, isSupported, type Analytics } from 'firebase/analytics';
import { initializeApp, type FirebaseOptions } from 'firebase/app';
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
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import type {
  AutomationSettings,
  BrandReference,
  NewsStory,
  SocialPost,
} from '../types/news';

// Scoped public web configuration for Firebase project "tailormat-247fc"
// Can be overridden via VITE_FIREBASE_* env vars at build time.
export const firebaseConfig: FirebaseOptions = {
  apiKey:
    import.meta.env.VITE_FIREBASE_API_KEY ||
    'AIzaSyCdIoAwOSSs7Uek46X_-sB-WFklFjka59w',
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ||
    'tailormat-247fc.firebaseapp.com',
  databaseURL:
    import.meta.env.VITE_FIREBASE_DATABASE_URL ||
    'https://tailormat-247fc-default-rtdb.firebaseio.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'tailormat-247fc',
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ||
    'tailormat-247fc.firebasestorage.app',
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '248148447282',
  appId:
    import.meta.env.VITE_FIREBASE_APP_ID ||
    '1:248148447282:web:83512de730c2d1f085ec2b',
  measurementId:
    import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-6FZ05MY6QD',
};

export const firebaseApp = initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
export const db = getFirestore(firebaseApp);

export let analytics: Analytics | null = null;
if (typeof window !== 'undefined') {
  void isSupported()
    .then((supported) => {
      if (supported) {
        analytics = getAnalytics(firebaseApp);
      }
    })
    .catch(() => {
      analytics = null;
    });
}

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
  throw new Error(
    error instanceof Error ? error.message : 'Firestore operation failed.'
  );
}

export type FirestoreConnectionState =
  | 'checking'
  | 'reachable'
  | 'permission_denied'
  | 'offline'
  | 'error';

export async function testFirestoreConnection(): Promise<{
  state: FirestoreConnectionState;
  detail: string;
}> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return {
      state: 'reachable',
      detail: `Connected to Firestore (${firebaseConfig.projectId}).`,
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('permission') || msg.includes('PERMISSION_DENIED')) {
      return {
        state: 'permission_denied',
        detail:
          'Firestore server is reachable; security rules are active (sign in with Google to sync user-scoped data).',
      };
    }
    if (msg.includes('the client is offline') || msg.includes('offline')) {
      return {
        state: 'offline',
        detail:
          'Firestore reported offline. Verify Firestore Database is created in your Firebase Console.',
      };
    }
    return {
      state: 'error',
      detail: msg,
    };
  }
}

const googleProvider = new GoogleAuthProvider();

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

/**
 * Syncs compact BM NEWS workspace documents to the signed-in user's Firestore path.
 * Never writes raw base64 PNG/JPG blobs to respect Firestore's 1 MiB document limit.
 */
export async function syncWorkspaceToFirestore(payload: {
  uid: string;
  email: string | null;
  displayName: string | null;
  stories: NewsStory[];
  posts: SocialPost[];
  brandRefs: BrandReference[];
  settings: AutomationSettings | null;
}): Promise<{ storiesSynced: number; postsSynced: number; refsSynced: number }> {
  const base = `users/${payload.uid}`;
  const nowIso = new Date().toISOString();

  try {
    // 1. User profile doc
    await setDoc(
      doc(db, 'users', payload.uid),
      {
        uid: payload.uid,
        email: payload.email || '',
        displayName: payload.displayName || '',
        app: 'BM NEWS',
        lastSyncedAt: nowIso,
      },
      { merge: true }
    );

    // 2. Automation settings doc
    if (payload.settings) {
      await setDoc(
        doc(db, `${base}/settings`, 'automation'),
        {
          ...payload.settings,
          syncedAt: nowIso,
        },
        { merge: true }
      );
    }

    // 3. Batch sync latest compact stories, posts (without raw base64), and brand style blueprints
    const batch = writeBatch(db);
    const storiesSlice = payload.stories.slice(0, 40);
    for (const s of storiesSlice) {
      batch.set(
        doc(db, `${base}/stories`, s.id),
        {
          id: s.id,
          storyHash: s.storyHash,
          title: s.title.slice(0, 300),
          summary: s.summary.slice(0, 600),
          sourceName: s.sourceName,
          sourceUrl: s.sourceUrl,
          sourceTier: s.sourceTier,
          sourceCount: s.sourceCount,
          country: s.country,
          region: s.region,
          language: s.language,
          category: s.category,
          publishedAt: s.publishedAt,
          discoveredAt: s.discoveredAt,
          trendScore: s.trendScore,
          scoreBreakdown: s.scoreBreakdown,
          whyAttractive: s.whyAttractive.slice(0, 400),
          status: s.status,
          syncedAt: nowIso,
        },
        { merge: true }
      );
    }

    const postsSlice = payload.posts.slice(0, 40);
    for (const p of postsSlice) {
      batch.set(
        doc(db, `${base}/posts`, p.id),
        {
          id: p.id,
          storyId: p.storyId ?? null,
          storyHash: p.storyHash,
          headline: p.headline.slice(0, 240),
          subheadline: p.subheadline.slice(0, 320),
          caption: p.caption.slice(0, 4000),
          hashtags: p.hashtags.slice(0, 12),
          sourceAttribution: p.sourceAttribution,
          sourceUrl: p.sourceUrl,
          aspectRatio: p.aspectRatio,
          templatePreset: p.templatePreset,
          styleRefId: p.styleRefId ?? null,
          status: p.status,
          fbPostId: p.fbPostId ?? null,
          fbPermalink: p.fbPermalink ?? null,
          errorMessage: p.errorMessage ? p.errorMessage.slice(0, 500) : null,
          createdAt: p.createdAt,
          updatedAt: p.updatedAt,
          publishedAt: p.publishedAt ?? null,
          syncedAt: nowIso,
        },
        { merge: true }
      );
    }

    const refsSlice = payload.brandRefs.slice(0, 15);
    for (const r of refsSlice) {
      batch.set(
        doc(db, `${base}/brandRefs`, r.id),
        {
          id: r.id,
          name: r.name,
          layoutType: r.layoutType,
          primaryColor: r.primaryColor,
          accentColor: r.accentColor,
          backgroundColor: r.backgroundColor,
          textColor: r.textColor,
          typographyStyle: r.typographyStyle.slice(0, 400),
          compositionNotes: r.compositionNotes.slice(0, 500),
          extractedPromptBrief: r.extractedPromptBrief.slice(0, 800),
          isDefault: r.isDefault,
          createdAt: r.createdAt,
          syncedAt: nowIso,
        },
        { merge: true }
      );
    }

    await batch.commit();
    return {
      storiesSynced: storiesSlice.length,
      postsSynced: postsSlice.length,
      refsSynced: refsSlice.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, base);
  }
}

export const RECOMMENDED_FIRESTORE_RULES = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isOwner(uid) {
      return request.auth != null && request.auth.uid == uid;
    }

    match /users/{uid} {
      allow read, write: if isOwner(uid);

      match /stories/{storyId} {
        allow read, write: if isOwner(uid);
      }
      match /posts/{postId} {
        allow read, write: if isOwner(uid);
      }
      match /brandRefs/{refId} {
        allow read, write: if isOwner(uid);
      }
      match /settings/{docId} {
        allow read, write: if isOwner(uid);
      }
    }

    match /{document=**} {
      allow read, write: if false;
    }
  }
}`;
