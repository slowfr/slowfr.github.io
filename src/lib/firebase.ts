import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  increment,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore'
import firebaseConfig from '../../firebase-applet-config.json'
import {
  hasRecordedViewInSession,
  markViewRecordedInSession,
  parseSiteViewsCount,
} from '../utils/viewsCounter'

const app = initializeApp(firebaseConfig)
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId)
export const auth = getAuth(app)

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
} as const

export type OperationType = (typeof OperationType)[keyof typeof OperationType]

export interface FirestoreErrorInfo {
  error: string
  operationType: OperationType
  path: string | null
  authInfo: {
    userId?: string | null
    email?: string | null
    emailVerified?: boolean | null
    isAnonymous?: boolean | null
    tenantId?: string | null
    providerInfo?: {
      providerId?: string | null
      email?: string | null
    }[]
  }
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
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo))
  throw new Error(JSON.stringify(errInfo))
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'))
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.')
    }
  }
}

if (typeof window !== 'undefined') {
  void testConnection()
}

const VIEWS_DOC_PATH = 'site_stats/views'
let activeViewsPromise: Promise<number | null> | null = null

export function getOrRecordSiteViews(): Promise<number | null> {
  if (activeViewsPromise) return activeViewsPromise

  activeViewsPromise = (async () => {
    const viewsRef = doc(db, 'site_stats', 'views')
    const storage = typeof window !== 'undefined' ? window.sessionStorage : null
    const alreadyCounted = hasRecordedViewInSession(storage)

    if (alreadyCounted) {
      try {
        const snap = await getDoc(viewsRef)
        if (!snap.exists()) return null
        return parseSiteViewsCount(snap.data())
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, VIEWS_DOC_PATH)
      }
    }

    try {
      const nextCount = await runTransaction(db, async (tx) => {
        const snap = await tx.get(viewsRef)
        if (!snap.exists()) {
          tx.set(viewsRef, {
            count: 1,
            updatedAt: serverTimestamp(),
          })
          return 1
        }
        const current = parseSiteViewsCount(snap.data()) ?? 0
        tx.update(viewsRef, {
          count: increment(1),
          updatedAt: serverTimestamp(),
        })
        return current + 1
      })
      markViewRecordedInSession(storage)
      return nextCount
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, VIEWS_DOC_PATH)
    }
  })().catch((err) => {
    activeViewsPromise = null
    throw err
  })

  return activeViewsPromise
}
