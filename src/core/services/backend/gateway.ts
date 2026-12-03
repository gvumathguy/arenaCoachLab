/**
 * What the Lab's real services need from the backend, with no Firebase types:
 * the Firebase code (firebaseBackend.ts) implements these and is loaded only
 * when `CONFIG.backend` is on, so the app's main bundle carries none of it.
 * Tests use the in-memory versions in fakes.ts.
 */
import type { Doc, LiveDocs } from './liveShape'

/** The signed-in Firebase user, as plain data. */
export interface RemoteUser {
  uid: string
  email?: string
  displayName?: string
  anonymous: boolean
  emailVerified: boolean
  /** Provider ids linked to the account: "password", "google.com". */
  providers: string[]
  /** ISO 8601. */
  createdAt?: string
  /** The last sign-in, as Firebase Auth has it (ISO 8601): a restored session keeps its old one. */
  signedInAt?: string
}

/** A backend failure with Firebase's error code (without its `auth/` prefix). */
export class GatewayError extends Error {
  readonly code: string
  constructor(code: string, message?: string) {
    super(message ?? code)
    this.code = code
  }
}

/** Firebase Auth, as the live app uses it (auth_service.dart): email and password, Google, no anonymous accounts. */
export interface AuthGateway {
  /** The signed-in user; null when signed out or before the first answer. */
  current(): RemoteUser | null
  /** Resolves once Firebase knows whether this browser is signed in (the saved session restored, or none). */
  ready(): Promise<void>
  /** Called on sign-in, sign-out and profile changes. Returns an unsubscribe function. */
  onChange(fn: (user: RemoteUser | null) => void): () => void
  /** Whether the account is an admin (a verified email on the Admins list or in admins/{uid}); unset: never. */
  isAdmin?(user: RemoteUser): Promise<boolean>
  /** Creates the account, sends the verification email and writes the profile (users/{uid}). */
  createAccount(email: string, password: string): Promise<RemoteUser>
  signIn(email: string, password: string): Promise<RemoteUser>
  signInWithGoogle(): Promise<RemoteUser>
  sendPasswordReset(email: string): Promise<void>
  /**
   * Back from Google's page (the sign-in window was blocked, so it went through a redirect): the
   * signed-in user, with the profile write a window sign-in makes. Null when there was no redirect.
   */
  redirectResult(): Promise<RemoteUser | null>
  /** Adds an email-and-password login to an account made with Google. */
  setPassword(password: string): Promise<void>
  signOut(): Promise<void>
  /** Deletes users/{uid} and the auth user (the live `deleteAccount` function), then signs out. */
  deleteAccount(): Promise<void>
}

/** One document to write. `fields`: only these top-level fields are written, each replaced whole (the rest of the document is left alone). Without it the document is merged, as the live app writes. */
export interface DocWrite {
  id: string
  doc: Doc
  fields?: string[]
}

/** Writes under users/{uid}. */
export interface CloudWrite {
  /** arenaGames/{id}; the store adds `savedAt` (server time). */
  games?: DocWrite[]
  /** arenaMatches/{id}. */
  matches?: DocWrite[]
  /** arenaDecks/{id}. */
  decks?: DocWrite[]
  /** Fields merged into users/{uid}. */
  user?: Doc
  /** Added to users/{uid}.arenaAccounts (array union). */
  arenaAccount?: string
  /** A new users/{uid}/syncs entry. */
  sync?: Doc
  /** users/{uid}.logFingerprints, replaced whole (the Lab prunes its own old entries). */
  fingerprints?: Doc
}

/** The player's synced documents in Firestore. */
export interface PlayerCloud {
  /** Reads the account from the server; fails (never hangs) when it can't be reached in time. */
  read(uid: string): Promise<LiveDocs>
  /**
   * Writes the documents. One the server refuses (too big, not allowed) fails alone: the others are
   * still written, and its path (`arenaGames/<id>`) comes back in `failed`. Throws when nothing can be written.
   */
  write(uid: string, write: CloudWrite): Promise<{ failed: string[] }>
  /**
   * Deletes everything synced to the account, whichever app synced it (the live `resetSyncedData`):
   * games, matches, decks, syncs, stats and the synced profile fields; marks the tutorial as seen.
   */
  resetSynced(uid: string): Promise<void>
  /** users/{uid} alone, from the server (the settings kept on the account). */
  readUser(uid: string): Promise<Doc | undefined>
  /** users/{uid}/stats/summary from the server (undefined: none yet). */
  readStatsSummary(uid: string): Promise<Doc | undefined>
  /** users/{uid}/stats/summary, replaced whole; the store adds `updatedAt` (server time), as the live app does. */
  saveStatsSummary(uid: string, summary: Doc): Promise<void>
  /** users/{uid}.discord (the live `setDiscordName`); null removes it. */
  setDiscord(uid: string, name: string | null): Promise<void>
  /** users/{uid}.tutorialDone and tutorialSeenAt (server time), the live `setTutorialSeen`. */
  markTutorialSeen(uid: string): Promise<void>
}

/** blocked/{uid}, as much as the player's own app reads of it. */
export interface BlockedDoc {
  /** What the admin wrote ('' for none). */
  reason: string
}

/** The two server-written documents that end a session (the live app's blocked_users.dart and inactivity.dart). */
export interface SessionGateway {
  /**
   * The account's own blocked/{uid}, live: null when not blocked. A block is reported only as the
   * server has it (a cached one may since have been lifted). Returns an unsubscribe function.
   */
  watchBlocked(uid: string, on: (blocked: BlockedDoc | null) => void, onError: () => void): () => void
  /** users/{uid}.forceSignOutAt, live, in milliseconds (undefined: never set). Returns an unsubscribe function. */
  watchForceSignOut(uid: string, on: (atMs: number | undefined) => void): () => void
}

/** Rejects with a `timeout` GatewayError when `work` takes longer than `ms`. */
export function withTimeout<T>(work: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new GatewayError('timeout', `${what} took too long. Check your connection and try again.`)), ms)
    work.then(
      (v) => { clearTimeout(timer); resolve(v) },
      (e: unknown) => { clearTimeout(timer); reject(e) },
    )
  })
}

/** Fields on users/{uid} that syncing writes, cleared by a reset (the live `syncedUserFields`, plus the Lab's `labRanks`). */
export const SYNCED_USER_FIELDS = ['arenaPlayerName', 'arenaPlayerId', 'arenaAccounts', 'arenaAccountTags', 'rank', 'lastLogSync', 'lastLogSyncAt', 'lastLogSyncSource', 'archiveMatchCount', 'archiveDeckCount', 'logFingerprints', 'labRanks']

/**
 * The console-kept "Free Users" list (live billing_store.dart `isFreeUser`): docs whose `Names`
 * array holds lowercase emails. The rules allow exactly one query: Names array-contains the
 * signed-in user's own email, limit 1, verified emails only.
 */
export interface FreeUsersGateway {
  /**
   * Runs that query for the lowercased email and, when it differs, the email as typed (as live);
   * true when a returned doc names the email. A refused or failed query counts as not listed.
   */
  isListed(email: string): Promise<boolean>
}

export interface Backend {
  auth: AuthGateway
  cloud: PlayerCloud
  session: SessionGateway
  freeUsers: FreeUsersGateway
}
