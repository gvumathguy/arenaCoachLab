/** In-memory stand-ins for the backend (tests): no Firebase, no network. */
import { GatewayError, SYNCED_USER_FIELDS, type AuthGateway, type BlockedDoc, type CloudWrite, type DocWrite, type FreeUsersGateway, type PlayerCloud, type RemoteUser, type SessionGateway } from './gateway'
import type { Doc, LiveDocs } from './liveShape'

type Account = { docs: Map<string, Doc>; user?: Doc }

const isMap = (v: unknown): v is Doc => typeof v === 'object' && v !== null && !Array.isArray(v)
/** A merged write, as Firestore does it: maps are merged key by key, everything else is replaced. */
function merged(old: Doc | undefined, patch: Doc): Doc {
  const out: Doc = { ...old }
  for (const [k, v] of Object.entries(patch)) out[k] = isMap(v) && isMap(out[k]) ? merged(out[k] as Doc, v) : v
  return out
}

/** users/{uid} documents kept in memory, written as Firestore does (merged, or only the named fields). */
export class MemoryPlayerCloud implements PlayerCloud {
  private accounts = new Map<string, Account>()
  /** Every write call, in order. */
  readonly writes: { uid: string; write: CloudWrite }[] = []
  /** Every document path written, in order (to check what a sync sent, and in which order). */
  readonly log: string[] = []
  reads = 0
  /** Set to make the next write call fail whole (a dropped connection). */
  failNextWrite = false
  /** Set to make the next read fail (the account can't be reached). */
  failNextRead = false
  /** Paths the server refuses (`arenaGames/m_1`): they fail alone. */
  refuse = new Set<string>()

  private account(uid: string): Account {
    let a = this.accounts.get(uid)
    if (!a) this.accounts.set(uid, (a = { docs: new Map() }))
    return a
  }

  /** Puts documents in as another app (the live one) would have stored them. */
  seed(uid: string, docs: Partial<LiveDocs>) {
    const a = this.account(uid)
    if (docs.user) a.user = { ...docs.user }
    for (const d of docs.decks ?? []) a.docs.set(`arenaDecks/${d.arenaDeckId}`, d)
    for (const d of docs.matches ?? []) a.docs.set(`arenaMatches/${d.matchId}`, d)
    for (const d of docs.games ?? []) {
      const r = JSON.parse(d.data as string) as Doc
      a.docs.set(`arenaGames/${r.match_id}_${r.game_number}`, d)
    }
  }

  /** One stored document by its path under the user, e.g. `arenaGames/m1_1`. */
  doc(uid: string, path: string): Doc | undefined {
    return this.account(uid).docs.get(path)
  }
  userDoc(uid: string): Doc | undefined {
    return this.account(uid).user
  }
  paths(uid: string, collection: string): string[] {
    return [...this.account(uid).docs.keys()].filter((k) => k.startsWith(`${collection}/`)).sort()
  }

  async read(uid: string): Promise<LiveDocs> {
    if (this.failNextRead) {
      this.failNextRead = false
      throw new GatewayError('timeout', 'Reading your account took too long. Check your connection and try again.')
    }
    this.reads++
    const a = this.account(uid)
    const of = (c: string) => [...a.docs].filter(([k]) => k.startsWith(`${c}/`)).map(([, v]) => v)
    return { user: a.user, decks: of('arenaDecks'), matches: of('arenaMatches'), games: of('arenaGames') }
  }

  async write(uid: string, write: CloudWrite): Promise<{ failed: string[] }> {
    if (this.failNextWrite) {
      this.failNextWrite = false
      throw new GatewayError('unavailable', 'offline')
    }
    this.writes.push({ uid, write })
    const a = this.account(uid)
    const failed: string[] = []
    const put = (collection: string, list: DocWrite[] = []) => {
      for (const w of list) {
        const path = `${collection}/${w.id}`
        if (this.refuse.has(path)) {
          failed.push(path)
          continue
        }
        this.log.push(path)
        const old = a.docs.get(path)
        a.docs.set(path, w.fields ? { ...old, ...Object.fromEntries(w.fields.map((f) => [f, w.doc[f]])) } : { ...old, ...w.doc })
      }
    }
    put('arenaGames', write.games)
    put('arenaMatches', write.matches)
    put('arenaDecks', write.decks)
    if (write.user || write.arenaAccount) {
      this.log.push('user')
      const accounts = new Set([...((a.user?.arenaAccounts as string[] | undefined) ?? []), ...(write.arenaAccount ? [write.arenaAccount] : [])])
      a.user = { ...merged(a.user, write.user ?? {}), ...(accounts.size ? { arenaAccounts: [...accounts] } : {}) }
    }
    if (write.fingerprints) {
      this.log.push('user.logFingerprints')
      a.user = { ...a.user, logFingerprints: { ...write.fingerprints } }
    }
    if (write.sync) {
      this.log.push('syncs')
      a.docs.set(`syncs/${a.docs.size}`, write.sync)
    }
    return { failed }
  }

  async resetSynced(uid: string): Promise<void> {
    const a = this.account(uid)
    a.docs.clear()
    a.user = { ...Object.fromEntries(Object.entries(a.user ?? {}).filter(([k]) => !SYNCED_USER_FIELDS.includes(k))), tutorialDone: true }
  }

  /** Set to make the next account-settings call fail (offline). */
  failNextProfile = false
  private profile() {
    if (!this.failNextProfile) return
    this.failNextProfile = false
    throw new GatewayError('unavailable', 'offline')
  }
  async readUser(uid: string): Promise<Doc | undefined> {
    this.profile()
    return this.account(uid).user
  }
  /** Puts in a stats summary as another app (the live one) would have written it. */
  seedSummary(uid: string, summary: Doc) {
    this.account(uid).docs.set('stats/summary', summary)
  }
  /** Set to make the next summary read fail. */
  failNextSummaryRead = false
  async readStatsSummary(uid: string): Promise<Doc | undefined> {
    if (this.failNextSummaryRead) {
      this.failNextSummaryRead = false
      throw new GatewayError('unavailable', 'offline')
    }
    return this.account(uid).docs.get('stats/summary')
  }
  async saveStatsSummary(uid: string, summary: Doc): Promise<void> {
    if (this.refuse.has('stats/summary')) throw new GatewayError('permission-denied')
    this.log.push('stats/summary')
    this.account(uid).docs.set('stats/summary', { ...summary, updatedAt: 'server-time' })
  }
  async setDiscord(uid: string, name: string | null): Promise<void> {
    this.profile()
    const a = this.account(uid)
    const { discord: _d, ...rest } = a.user ?? {}
    a.user = name ? { ...rest, discord: name } : rest
  }
  async markTutorialSeen(uid: string): Promise<void> {
    this.profile()
    const a = this.account(uid)
    a.user = { ...a.user, tutorialDone: true, tutorialSeenAt: 'server-time' }
  }
}

/** The server-written documents that end a session, set by hand in tests. */
export class FakeSessionGateway implements SessionGateway {
  private blocked = new Map<string, BlockedDoc>()
  private forced = new Map<string, number>()
  private blockFns = new Map<string, Set<(b: BlockedDoc | null) => void>>()
  private forceFns = new Map<string, Set<(at: number | undefined) => void>>()
  /** Set: the block check never answers (a slow or offline read). */
  silent = false
  /** Set: the block check fails. */
  failing = false
  /** How many listeners are attached now. */
  watching = 0
  /** How many times a block listener was attached. */
  attached = 0
  private errorFns = new Map<(b: BlockedDoc | null) => void, () => void>()

  /** The account's block listeners fail (a dropped connection): Firestore ends them with an error. */
  breakBlocked(uid: string) {
    for (const fn of [...(this.blockFns.get(uid) ?? [])]) this.errorFns.get(fn)?.()
  }

  /** An admin blocks (or, with null, unblocks) the account. */
  setBlocked(uid: string, b: BlockedDoc | null) {
    if (b) this.blocked.set(uid, b)
    else this.blocked.delete(uid)
    for (const fn of [...(this.blockFns.get(uid) ?? [])]) fn(b)
  }
  /** An admin's "sign out on all devices" at `atMs`. */
  forceSignOut(uid: string, atMs: number) {
    this.forced.set(uid, atMs)
    for (const fn of [...(this.forceFns.get(uid) ?? [])]) fn(atMs)
  }
  watchBlocked(uid: string, on: (b: BlockedDoc | null) => void, onError: () => void) {
    const set = this.blockFns.get(uid) ?? new Set()
    this.blockFns.set(uid, set)
    set.add(on)
    this.errorFns.set(on, onError)
    this.watching++
    this.attached++
    if (this.failing) queueMicrotask(() => { if (set.has(on)) onError() })
    else if (!this.silent) queueMicrotask(() => { if (set.has(on)) on(this.blocked.get(uid) ?? null) })
    return () => { this.errorFns.delete(on); if (set.delete(on)) this.watching-- }
  }
  watchForceSignOut(uid: string, on: (at: number | undefined) => void) {
    const set = this.forceFns.get(uid) ?? new Set()
    this.forceFns.set(uid, set)
    set.add(on)
    queueMicrotask(() => { if (set.has(on)) on(this.forced.get(uid)) })
    return () => { set.delete(on) }
  }
}

/** A pretend Firebase Auth: accounts by email, a Google account, the same error codes. */
export class FakeAuthGateway implements AuthGateway {
  private user: RemoteUser | null = null
  private fns = new Set<(u: RemoteUser | null) => void>()
  private accounts = new Map<string, { password?: string; user: RemoteUser }>()
  private n = 0
  readonly resets: string[] = []
  readonly deleted: string[] = []
  googleEmail = 'player@gmail.example'
  /** Set before the service starts: the page came back from Google's sign-in page. `'error'`: the sign-in there failed. */
  pendingRedirect: 'google' | 'error' | null = null
  /** Emails whose account an admin disabled (a block): signing in is refused. */
  readonly disabled = new Set<string>()
  /** The clock a sign-in is stamped with (`signedInAt`, as Firebase's lastSignInTime). */
  clock = () => Date.now()
  /** Set: Google's redirect return is refused as `user-disabled` (an admin's block). */
  redirectDisabled = false
  /** Emails on the server's Admins list (a verified email is needed, as live). */
  readonly adminEmails = new Set<string>()
  /** Admin checks asked, by uid. */
  readonly adminChecks: string[] = []
  async isAdmin(u: RemoteUser): Promise<boolean> {
    this.adminChecks.push(u.uid)
    return u.emailVerified && !!u.email && this.adminEmails.has(u.email.toLowerCase())
  }

  async redirectResult(): Promise<RemoteUser | null> {
    const p = this.pendingRedirect
    this.pendingRedirect = null
    if (p === 'error') throw new GatewayError(this.redirectDisabled ? 'user-disabled' : 'account-exists-with-different-credential')
    return p === 'google' ? this.signInWithGoogle() : null
  }

  current = () => this.user
  /** Set before the service starts: someone is already signed in in this browser (a saved session). */
  restore(u: RemoteUser) {
    this.user = u
    if (u.email) this.accounts.set(u.email, { user: u })
  }
  ready = async () => {}
  onChange(fn: (u: RemoteUser | null) => void) {
    this.fns.add(fn)
    return () => this.fns.delete(fn)
  }
  /** Reports a user as Firebase does on a restored session or a token refresh. */
  emit(u: RemoteUser | null) {
    this.set(u)
  }
  private set(u: RemoteUser | null) {
    this.user = u
    for (const fn of [...this.fns]) fn(u)
    return u
  }
  /** A sign-in: the user, stamped with its sign-in time. */
  private signedIn(u: RemoteUser): RemoteUser {
    return this.set({ ...u, signedInAt: new Date(this.clock()).toISOString() })!
  }
  async createAccount(email: string, password: string): Promise<RemoteUser> {
    const e = email.trim()
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw new GatewayError('invalid-email')
    if (password.length < 6) throw new GatewayError('weak-password')
    if (this.accounts.has(e)) throw new GatewayError('email-already-in-use')
    const user: RemoteUser = { uid: `fake-${++this.n}`, email: e, anonymous: false, emailVerified: false, providers: ['password'], createdAt: '2026-12-02T00:00:00.000Z' }
    this.accounts.set(e, { password, user })
    return this.signedIn(user)
  }
  async signIn(email: string, password: string): Promise<RemoteUser> {
    const a = this.accounts.get(email.trim())
    if (!a || a.password !== password) throw new GatewayError('invalid-credential')
    if (this.disabled.has(email.trim())) throw new GatewayError('user-disabled')
    return this.signedIn(a.user)
  }
  async signInWithGoogle(): Promise<RemoteUser> {
    const a = this.accounts.get(this.googleEmail) ?? { user: { uid: `fake-${++this.n}`, email: this.googleEmail, displayName: 'Lab Player', anonymous: false, emailVerified: true, providers: ['google.com'], createdAt: '2026-12-02T00:00:00.000Z' } }
    this.accounts.set(this.googleEmail, a)
    return this.signedIn(a.user)
  }
  async sendPasswordReset(email: string): Promise<void> {
    if (!email.includes('@')) throw new GatewayError('invalid-email')
    this.resets.push(email.trim())
  }
  async setPassword(password: string): Promise<void> {
    const u = this.user
    if (!u?.email) throw new GatewayError('signed-out')
    if (u.providers.includes('password')) throw new GatewayError('provider-already-linked')
    if (password.length < 6) throw new GatewayError('weak-password')
    const user = { ...u, providers: [...u.providers, 'password'] }
    this.accounts.set(u.email, { password, user })
    this.set(user)
  }
  async signOut(): Promise<void> {
    this.set(null)
  }
  async deleteAccount(): Promise<void> {
    const u = this.user
    if (!u) return
    this.deleted.push(u.uid)
    if (u.email) this.accounts.delete(u.email)
    this.set(null)
  }
}

/** The "Free Users" list in memory: lowercase emails; `fail` makes the query throw, `hold` keeps answers waiting until `release()`. */
export class FakeFreeUsersGateway implements FreeUsersGateway {
  readonly asked: string[] = []
  fail = false
  hold = false
  private waiting: (() => void)[] = []
  private readonly names: string[]
  constructor(names: string[] = []) {
    this.names = names
  }
  async isListed(email: string): Promise<boolean> {
    this.asked.push(email)
    if (this.hold) await new Promise<void>((r) => this.waiting.push(r))
    if (this.fail) throw new GatewayError('permission-denied')
    return this.names.includes(email.trim().toLowerCase())
  }
  release() {
    this.hold = false
    for (const r of this.waiting.splice(0)) r()
  }
}
