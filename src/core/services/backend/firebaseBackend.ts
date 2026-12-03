/**
 * The Firebase side of the backend: the only file (with firestoreTickets.ts, which it
 * imports, and the emulator tests) that imports the Firebase SDK. The app loads it with a dynamic import, and
 * only when `CONFIG.backend` is on.
 *
 * The emulators (a `demo-` project, every product connected to its local emulator before
 * it is used) or, in a production build only, the live project (`checkStart`).
 */
import { deleteApp, initializeApp, FirebaseError, type FirebaseApp } from 'firebase/app'
import {
  EmailAuthProvider, GoogleAuthProvider, connectAuthEmulator, createUserWithEmailAndPassword, getAdditionalUserInfo, getAuth, getRedirectResult, linkWithCredential,
  onIdTokenChanged, reauthenticateWithPopup, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup,
  signInWithRedirect, signOut, type Auth, type User, type UserCredential,
} from 'firebase/auth'
import {
  Timestamp, arrayUnion, collection, connectFirestoreEmulator, deleteField, doc, getDoc, getDocFromServer, getDocs, getDocsFromServer, getFirestore, limit, onSnapshot, query, serverTimestamp, setDoc, waitForPendingWrites, where, writeBatch,
  type DocumentReference, type Firestore,
} from 'firebase/firestore'
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions'
import { connectDatabaseEmulator, getDatabase } from 'firebase/database'
import { checkAdmin, createFirestoreAdmin } from './firestoreAdmin'
import type { AdminService } from '../adminService'
import { backendSetup, checkStart, type BackendTarget } from './firebaseConfig'
import { GatewayError, SYNCED_USER_FIELDS, withTimeout, type AuthGateway, type Backend, type CloudWrite, type DocWrite, type FreeUsersGateway, type PlayerCloud, type RemoteUser, type SessionGateway } from './gateway'
import type { Doc, LiveDocs } from './liveShape'
import { createFirestoreTickets } from './firestoreTickets'
import { FREE_USERS_COLLECTION, freeUserNamesMatch } from './freeUsers'
import type { TicketService } from '../ticketService'

export interface StartOptions {
  target: BackendTarget
  /** Emulator host (tests read it from the emulators' environment). */
  host?: string
  /** A name for the Firebase app (tests run several side by side). */
  name?: string
  /** How "Continue with Google" signs in; the default opens Google's window (tests pass a credential sign-in). */
  googleSignIn?: (auth: Auth) => Promise<UserCredential>
  /** How long the profile write after a sign-in may hold the sign-in up (default 5 s; it is best effort). */
  profileWriteTimeoutMs?: number
  /** How long reading the account may take before it fails with "try again" (default 20 s). */
  readTimeoutMs?: number
  /** The server's `deleteAccount`; the default calls the callable of that name (on the emulators: the test-only stand-in in backend/functions). */
  deleteAccountCall?: () => Promise<void>
  /** The tickets' clock (tests set a client clock off from the server's). */
  ticketsNow?: () => number
}

export interface StartedBackend extends Backend {
  /** For tests: the SDK handles and a clean shutdown. */
  app: FirebaseApp
  db: Firestore
  /** Support tickets ("Submit an issue", "Your issues" and the admin side), live's documents. */
  tickets: TicketService
  /** The Admin page: live's collections, callables and Realtime Database presence (the rules gate it). */
  admin: AdminService
  stop(): Promise<void>
}

const fail = (e: unknown): never => {
  if (e instanceof GatewayError) throw e
  if (e instanceof FirebaseError) throw new GatewayError(e.code.replace(/^[a-z]+\//, ''), e.message)
  throw e
}
const guard = <T>(p: Promise<T>): Promise<T> => p.catch(fail)

const remote = (u: User): RemoteUser => ({
  uid: u.uid,
  email: u.email ?? undefined,
  displayName: u.displayName ?? undefined,
  anonymous: u.isAnonymous,
  emailVerified: u.emailVerified,
  providers: u.providerData.map((p) => p.providerId),
  createdAt: u.metadata.creationTime ? new Date(u.metadata.creationTime).toISOString() : undefined,
  // The ID token's sign-in (Auth's lastLoginAt): what an admin's forceSignOutAt and the day-idle check compare with.
  signedInAt: u.metadata.lastSignInTime ? new Date(u.metadata.lastSignInTime).toISOString() : undefined,
})

/** Firestore batches hold at most 500 writes (the live app uses 400 too). */
const BATCH = 400

export function startBackend(opts: StartOptions): StartedBackend {
  const setup = backendSetup(opts.target, opts.host)
  checkStart(opts.target, setup)
  const app = initializeApp(setup.options, opts.name ?? 'arenacoach-lab')
  const auth = getAuth(app)
  const db = getFirestore(app)
  const functions = getFunctions(app, 'us-central1')
  const rtdb = getDatabase(app)
  // The emulator target: every product on its local emulator before anything is used. The live
  // target (production build only, checked above) connects to the live project as the old app does.
  if (setup.emulators) {
    connectAuthEmulator(auth, setup.emulators.auth, { disableWarnings: true })
    connectFirestoreEmulator(db, setup.emulators.firestore.host, setup.emulators.firestore.port)
    connectFunctionsEmulator(functions, setup.emulators.functions.host, setup.emulators.functions.port)
    connectDatabaseEmulator(rtdb, setup.emulators.database.host, setup.emulators.database.port)
    if (!auth.emulatorConfig) throw new Error('Firebase Auth is not on the emulator: refusing to start.')
  }

  const userRef = (uid: string) => doc(db, 'users', uid)

  const PROFILE_WRITE_MS = opts.profileWriteTimeoutMs ?? 5_000
  /** The profile write the live app does after every sign-in (best effort; the account is signed in either way). */
  async function afterSignIn(cred: UserCredential): Promise<RemoteUser> {
    const u = cred.user
    try {
      const isNew = getAdditionalUserInfo(cred)?.isNewUser ?? false
      // Bounded: a write still waiting when the account is signed out again (a block seen at once) is
      // kept for that user by the SDK and would never answer, leaving the sign-in hanging.
      await withTimeout(setDoc(userRef(u.uid), { displayName: u.displayName ?? u.email, ...(isNew ? { createdAt: new Date().toISOString() } : {}) }, { merge: true }), PROFILE_WRITE_MS, 'Saving your profile')
    } catch (e) {
      // Best effort (the account is signed in either way), but said: a profile that never saves should show up somewhere.
      console.warn('Saving the profile after sign-in failed or took too long:', e)
    }
    return remote(u)
  }

  const google = () => {
    const p = new GoogleAuthProvider()
    p.setCustomParameters({ prompt: 'select_account' })
    return p
  }
  /** Google's window; when the browser blocks it, Google's page in this tab instead (as the live app does). */
  const popup = async (a: Auth): Promise<UserCredential> => {
    try {
      return await signInWithPopup(a, google())
    } catch (e) {
      if (e instanceof FirebaseError && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) {
        await signInWithRedirect(a, google())
        throw new GatewayError('redirecting')
      }
      throw e
    }
  }

  const authGateway: AuthGateway = {
    current: () => (auth.currentUser ? remote(auth.currentUser) : null),
    ready: () => auth.authStateReady(),
    // Back from Google's page (the window was blocked, so the sign-in went through a redirect):
    // the profile write a window sign-in makes. Null when there was no redirect.
    redirectResult: async () => {
      const cred = await guard(getRedirectResult(auth))
      return cred ? afterSignIn(cred) : null
    },
    onChange: (fn) => onIdTokenChanged(auth, (u) => fn(u ? remote(u) : null)),
    isAdmin: (u) => checkAdmin(db, u),
    async createAccount(email, password) {
      const cred = await guard(createUserWithEmailAndPassword(auth, email, password))
      try {
        await sendEmailVerification(cred.user)
      } catch {
        /* the account exists; the email can be sent again */
      }
      return afterSignIn(cred)
    },
    signIn: async (email, password) => afterSignIn(await guard(signInWithEmailAndPassword(auth, email, password))),
    signInWithGoogle: async () => afterSignIn(await guard((opts.googleSignIn ?? popup)(auth))),
    sendPasswordReset: (email) => guard(sendPasswordResetEmail(auth, email)),
    async setPassword(password) {
      const u = auth.currentUser
      if (!u) throw new GatewayError('signed-out')
      if (!u.email) throw new GatewayError('no-email', 'Your account has no email address, so it can’t have a password.')
      const cred = EmailAuthProvider.credential(u.email, password)
      try {
        await linkWithCredential(u, cred)
      } catch (e) {
        if (!(e instanceof FirebaseError) || e.code !== 'auth/requires-recent-login') fail(e)
        // Confirm with Google again, then try once more.
        const again = new GoogleAuthProvider()
        again.setCustomParameters({ login_hint: u.email })
        await guard(reauthenticateWithPopup(u, again))
        await guard(linkWithCredential(u, cred))
      }
      try {
        await auth.currentUser?.reload()
        await auth.currentUser?.getIdToken(true) // the new login shows to listeners
      } catch {
        /* shows at the next sign-in */
      }
    },
    signOut: () => guard(signOut(auth)),
    async deleteAccount() {
      if (!auth.currentUser) return
      // The server deletes users/{uid} (server-only subcollections too) and the auth user.
      await guard((opts.deleteAccountCall ?? (async () => void (await httpsCallable(functions, 'deleteAccount')())))())
      try {
        await signOut(auth)
      } catch {
        /* the session is gone with the user */
      }
    },
  }

  type Write = { path: string; ref: DocumentReference; data: Doc; fields?: string[] }

  /**
   * Writes in batches. When the server refuses a batch (one document too big, or not allowed), its
   * documents are written one by one, so only the refused ones fail; their paths are returned.
   * A dropped connection is not a refusal: it throws.
   */
  async function writeAll(writes: Write[]): Promise<string[]> {
    const failed: string[] = []
    const add = (batch: ReturnType<typeof writeBatch>, w: Write) => batch.set(w.ref, w.data, w.fields ? { mergeFields: w.fields } : { merge: true })
    const refusal = (e: unknown) => e instanceof FirebaseError && ['permission-denied', 'invalid-argument', 'failed-precondition', 'out-of-range', 'resource-exhausted'].includes(e.code)
    for (let i = 0; i < writes.length; i += BATCH) {
      const part = writes.slice(i, i + BATCH)
      const batch = writeBatch(db)
      try {
        for (const w of part) add(batch, w)
        await batch.commit()
      } catch (e) {
        if (!refusal(e) && !(e instanceof Error && /maximum allowed size|exceeds the maximum/i.test(e.message))) fail(e)
        for (const w of part) {
          try {
            const one = writeBatch(db)
            add(one, w)
            await one.commit()
          } catch {
            failed.push(w.path)
          }
        }
      }
    }
    return failed
  }

  // Games first: the live app's order when it clears (and what a half-finished delete should leave is decks, not orphan games).
  const SYNCED = ['arenaGames', 'arenaMatches', 'arenaDecks', 'syncs', 'stats']
  const READ_MS = opts.readTimeoutMs ?? 20_000

  const cloud: PlayerCloud = {
    read(uid): Promise<LiveDocs> {
      const user = userRef(uid)
      const work = async (): Promise<LiveDocs> => {
        const [first, decks, matches, games] = await guard(Promise.all([getDocFromServer(user), getDocsFromServer(collection(user, 'arenaDecks')), getDocsFromServer(collection(user, 'arenaMatches')), getDocsFromServer(collection(user, 'arenaGames'))]))
        // A read made while the sign-in's profile write is still on its way comes back as only that write's
        // fields (no rank, no sync profile), marked as having pending writes. Then: wait for the write, ask again.
        let u = first
        if (u.metadata.hasPendingWrites) {
          await guard(waitForPendingWrites(db))
          u = await guard(getDocFromServer(user))
        }
        return { user: u.data(), decks: decks.docs.map((d) => d.data()), matches: matches.docs.map((d) => d.data()), games: games.docs.map((d) => d.data()) }
      }
      // Never loading forever: a server that doesn't answer becomes an error the player can retry.
      return withTimeout(work(), READ_MS, 'Reading your account')
    },
    async write(uid, w: CloudWrite) {
      const user = userRef(uid)
      const of = (collectionName: string, list: DocWrite[] = [], extra?: () => Doc): Write[] =>
        list.map((d) => ({ path: `${collectionName}/${d.id}`, ref: doc(user, collectionName, d.id), data: { ...d.doc, ...extra?.() }, fields: d.fields }))
      const writes: Write[] = [...of('arenaGames', w.games, () => ({ savedAt: serverTimestamp() })), ...of('arenaMatches', w.matches), ...of('arenaDecks', w.decks)]
      if (w.user || w.arenaAccount) writes.push({ path: 'user', ref: user, data: { ...w.user, ...(w.arenaAccount ? { arenaAccounts: arrayUnion(w.arenaAccount) } : {}) } })
      if (w.fingerprints) writes.push({ path: 'user', ref: user, data: { logFingerprints: w.fingerprints }, fields: ['logFingerprints'] })
      if (w.sync) writes.push({ path: 'syncs', ref: doc(collection(user, 'syncs')), data: w.sync })
      return { failed: await writeAll(writes) }
    },
    async resetSynced(uid) {
      const user = userRef(uid)
      for (const name of SYNCED) {
        const snap = await guard(getDocs(collection(user, name)))
        for (let i = 0; i < snap.docs.length; i += BATCH) {
          const batch = writeBatch(db)
          for (const d of snap.docs.slice(i, i + BATCH)) batch.delete(d.ref)
          await guard(batch.commit())
        }
      }
      // As the live app: the synced profile fields go, and an account that had synced counts as past the tutorial.
      if ((await guard(getDoc(user))).exists()) await guard(setDoc(user, { ...Object.fromEntries(SYNCED_USER_FIELDS.map((k) => [k, deleteField()])), tutorialDone: true }, { merge: true }))
    },
    readUser: (uid) => withTimeout(guard(getDocFromServer(userRef(uid))).then((d) => d.data()), READ_MS, 'Reading your account'),
    readStatsSummary: (uid) => withTimeout(guard(getDocFromServer(doc(userRef(uid), 'stats', 'summary'))).then((d) => d.data()), READ_MS, 'Reading your stats summary'),
    // Replaced whole, as live (the rules take only its known keys; updatedAt must be the server's time).
    saveStatsSummary: (uid, summary) => guard(setDoc(doc(userRef(uid), 'stats', 'summary'), { ...summary, updatedAt: serverTimestamp() })),
    setDiscord: (uid, name) => guard(setDoc(userRef(uid), { discord: name ? name : deleteField() }, { merge: true })),
    markTutorialSeen: (uid) => guard(setDoc(userRef(uid), { tutorialDone: true, tutorialSeenAt: serverTimestamp() }, { merge: true })),
  }

  const session: SessionGateway = {
    // A block only as the server has it: a cached one may have been lifted since (it would sign the player
    // straight back out after an unblock); "not blocked" from either. Repeats dropped (live `serverConfirmed`).
    watchBlocked(uid, on, onError) {
      let last: string | undefined
      return onSnapshot(doc(db, 'blocked', uid), { includeMetadataChanges: true }, (s) => {
        if (s.exists() && s.metadata.fromCache) return
        const reason = s.exists() && typeof s.data().reason === 'string' ? (s.data().reason as string) : ''
        const now = s.exists() ? `b:${reason}` : 'none'
        if (now === last) return
        last = now
        on(s.exists() ? { reason } : null)
      }, () => onError())
    },
    watchForceSignOut(uid, on) {
      let last: number | undefined
      return onSnapshot(userRef(uid), (s) => {
        const at = s.data()?.forceSignOutAt
        const ms = at instanceof Timestamp ? at.toMillis() : undefined
        if (ms === last) return
        last = ms
        on(ms)
      }, () => {})
    },
  }

  // Live `isFreeUser`: the one query the rules allow (Names array-contains the account's own email, limit 1),
  // for the lowercased email and the email as typed. Refused (not listed, unverified) or offline: not listed.
  const freeUsers: FreeUsersGateway = {
    async isListed(email) {
      const lower = email.trim().toLowerCase()
      if (!lower) return false
      for (const name of new Set([lower, email.trim()])) {
        try {
          const q = await withTimeout(getDocs(query(collection(db, FREE_USERS_COLLECTION), where('Names', 'array-contains', name), limit(1))), READ_MS, 'Checking your access')
          if (q.docs.some((d) => freeUserNamesMatch(d.data().Names, lower))) return true
        } catch {
          /* denied or offline: try the other spelling */
        }
      }
      return false
    },
  }

  return { auth: authGateway, cloud, session, freeUsers, tickets: createFirestoreTickets(db, auth, opts.ticketsNow), admin: createFirestoreAdmin(db, auth, functions, rtdb), app, db, stop: () => deleteApp(app) }
}
