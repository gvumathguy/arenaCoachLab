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
  /** Called on sign-in, sign-out and profile changes. Returns an unsubscribe function. */
  onChange(fn: (user: RemoteUser | null) => void): () => void
  /** Creates the account, sends the verification email and writes the profile (users/{uid}). */
  createAccount(email: string, password: string): Promise<RemoteUser>
  signIn(email: string, password: string): Promise<RemoteUser>
  signInWithGoogle(): Promise<RemoteUser>
  sendPasswordReset(email: string): Promise<void>
  /** Adds an email-and-password login to an account made with Google. */
  setPassword(password: string): Promise<void>
  signOut(): Promise<void>
  /** Deletes users/{uid} and the auth user (the live `deleteAccount` function), then signs out. */
  deleteAccount(): Promise<void>
}

/** One batch of writes under users/{uid}; every document is merged, as the live app writes them. */
export interface CloudWrite {
  /** arenaDecks/{id}. */
  decks: { id: string; doc: Doc }[]
  /** arenaMatches/{id}. */
  matches: { id: string; doc: Doc }[]
  /** arenaGames/{id}; the store adds `savedAt` (server time). */
  games: { id: string; doc: Doc }[]
  /** Fields merged into users/{uid}. */
  user?: Doc
  /** Added to users/{uid}.arenaAccounts (array union). */
  arenaAccount?: string
  /** A new users/{uid}/syncs entry. */
  sync?: Doc
}

/** The player's synced documents in Firestore. */
export interface PlayerCloud {
  read(uid: string): Promise<LiveDocs>
  write(uid: string, write: CloudWrite): Promise<void>
  /** Deletes everything a sync stored (the live `resetSyncedData`): decks, matches, games, syncs, stats and the synced profile fields. */
  resetSynced(uid: string): Promise<void>
}

/** Fields on users/{uid} that syncing writes, cleared by a reset (the live `syncedUserFields`, plus the Lab's `labRanks`). */
export const SYNCED_USER_FIELDS = ['arenaPlayerName', 'arenaPlayerId', 'arenaAccounts', 'arenaAccountTags', 'rank', 'lastLogSync', 'lastLogSyncAt', 'lastLogSyncSource', 'archiveMatchCount', 'archiveDeckCount', 'logFingerprints', 'labRanks']

export interface Backend {
  auth: AuthGateway
  cloud: PlayerCloud
}
