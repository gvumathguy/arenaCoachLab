/**
 * The Firebase side of the backend: the only file (with its emulator tests)
 * that imports the Firebase SDK. The app loads it with a dynamic import, and
 * only when `CONFIG.backend` is on.
 *
 * Emulator only for now: `backendSetup` refuses other targets, the project id
 * is a `demo-` one, and every product is connected to its local emulator
 * before it is used.
 */
import { deleteApp, initializeApp, FirebaseError, type FirebaseApp } from 'firebase/app'
import {
  EmailAuthProvider, GoogleAuthProvider, connectAuthEmulator, createUserWithEmailAndPassword, getAdditionalUserInfo, getAuth, linkWithCredential,
  onIdTokenChanged, reauthenticateWithPopup, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup,
  signInWithRedirect, signOut, type Auth, type User, type UserCredential,
} from 'firebase/auth'
import {
  arrayUnion, collection, connectFirestoreEmulator, deleteField, doc, getDoc, getDocFromServer, getDocs, getDocsFromServer, getFirestore, serverTimestamp, setDoc, waitForPendingWrites, writeBatch,
  type DocumentReference, type Firestore,
} from 'firebase/firestore'
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions'
import { backendSetup, type BackendTarget } from './firebaseConfig'
import { GatewayError, SYNCED_USER_FIELDS, type AuthGateway, type Backend, type CloudWrite, type PlayerCloud, type RemoteUser } from './gateway'
import type { Doc, LiveDocs } from './liveShape'

export interface StartOptions {
  target: BackendTarget
  /** Emulator host (tests read it from the emulators' environment). */
  host?: string
  /** A name for the Firebase app (tests run several side by side). */
  name?: string
  /** How "Continue with Google" signs in; the default opens Google's window (tests pass a credential sign-in). */
  googleSignIn?: (auth: Auth) => Promise<UserCredential>
  /** The server's `deleteAccount`; the default calls the function of that name (tests pass a stand-in: no functions emulator yet). */
  deleteAccountCall?: () => Promise<void>
}

export interface StartedBackend extends Backend {
  /** For tests: the SDK handles and a clean shutdown. */
  app: FirebaseApp
  db: Firestore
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
})

/** Firestore batches hold at most 500 writes (the live app uses 400 too). */
const BATCH = 400

export function startBackend(opts: StartOptions): StartedBackend {
  const setup = backendSetup(opts.target, opts.host)
  if (!setup.options.projectId.startsWith('demo-')) throw new Error('The backend may only start on a demo project (emulators).')
  const app = initializeApp(setup.options, opts.name ?? 'arenacoach-lab')
  const auth = getAuth(app)
  connectAuthEmulator(auth, setup.emulators.auth, { disableWarnings: true })
  const db = getFirestore(app)
  connectFirestoreEmulator(db, setup.emulators.firestore.host, setup.emulators.firestore.port)
  const functions = getFunctions(app, 'us-central1')
  connectFunctionsEmulator(functions, setup.emulators.functions.host, setup.emulators.functions.port)
  if (!auth.emulatorConfig) throw new Error('Firebase Auth is not on the emulator: refusing to start.')

  const userRef = (uid: string) => doc(db, 'users', uid)

  /** The profile write the live app does after every sign-in (best effort; the account is signed in either way). */
  async function afterSignIn(cred: UserCredential): Promise<RemoteUser> {
    const u = cred.user
    try {
      const isNew = getAdditionalUserInfo(cred)?.isNewUser ?? false
      await setDoc(userRef(u.uid), { displayName: u.displayName ?? u.email, ...(isNew ? { createdAt: new Date().toISOString() } : {}) }, { merge: true })
    } catch {
      /* best effort */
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
    onChange: (fn) => onIdTokenChanged(auth, (u) => fn(u ? remote(u) : null)),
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

  async function writeAll(writes: [DocumentReference, Doc][]) {
    for (let i = 0; i < writes.length; i += BATCH) {
      const batch = writeBatch(db)
      for (const [ref, data] of writes.slice(i, i + BATCH)) batch.set(ref, data, { merge: true })
      await batch.commit()
    }
  }

  const SYNCED = ['arenaDecks', 'arenaMatches', 'arenaGames', 'syncs', 'stats']

  const cloud: PlayerCloud = {
    async read(uid): Promise<LiveDocs> {
      const user = userRef(uid)
      const [first, decks, matches, games] = await guard(Promise.all([getDocFromServer(user), getDocsFromServer(collection(user, 'arenaDecks')), getDocsFromServer(collection(user, 'arenaMatches')), getDocsFromServer(collection(user, 'arenaGames'))]))
      // A read made while the sign-in's profile write is still on its way comes back as only that write's
      // fields (no rank, no sync profile), marked as having pending writes. Then: wait for the write, ask again.
      let u = first
      if (u.metadata.hasPendingWrites) {
        await guard(waitForPendingWrites(db))
        u = await guard(getDocFromServer(user))
      }
      return { user: u.data(), decks: decks.docs.map((d) => d.data()), matches: matches.docs.map((d) => d.data()), games: games.docs.map((d) => d.data()) }
    },
    async write(uid, w: CloudWrite) {
      const user = userRef(uid)
      const writes: [DocumentReference, Doc][] = [
        ...w.decks.map((d): [DocumentReference, Doc] => [doc(user, 'arenaDecks', d.id), d.doc]),
        ...w.matches.map((d): [DocumentReference, Doc] => [doc(user, 'arenaMatches', d.id), d.doc]),
        ...w.games.map((d): [DocumentReference, Doc] => [doc(user, 'arenaGames', d.id), { ...d.doc, savedAt: serverTimestamp() }]),
      ]
      if (w.user || w.arenaAccount) writes.push([user, { ...w.user, ...(w.arenaAccount ? { arenaAccounts: arrayUnion(w.arenaAccount) } : {}) }])
      if (w.sync) writes.push([doc(collection(user, 'syncs')), w.sync])
      await guard(writeAll(writes))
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
      if ((await guard(getDoc(user))).exists()) await guard(setDoc(user, Object.fromEntries(SYNCED_USER_FIELDS.map((k) => [k, deleteField()])), { merge: true }))
    },
  }

  return { auth: authGateway, cloud, app, db, stop: () => deleteApp(app) }
}
