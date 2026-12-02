/** In-memory stand-ins for the backend (tests): no Firebase, no network. */
import { GatewayError, SYNCED_USER_FIELDS, type AuthGateway, type CloudWrite, type PlayerCloud, type RemoteUser } from './gateway'
import type { Doc, LiveDocs } from './liveShape'

type Account = { docs: Map<string, Doc>; user?: Doc }

/** users/{uid} documents kept in memory, merged on write as Firestore does. */
export class MemoryPlayerCloud implements PlayerCloud {
  private accounts = new Map<string, Account>()
  /** Every write, in order (to check what a sync sent). */
  readonly writes: { uid: string; write: CloudWrite }[] = []
  reads = 0
  /** Set to make the next write fail (a dropped connection). */
  failNextWrite = false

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
    this.reads++
    const a = this.account(uid)
    const of = (c: string) => [...a.docs].filter(([k]) => k.startsWith(`${c}/`)).map(([, v]) => v)
    return { user: a.user, decks: of('arenaDecks'), matches: of('arenaMatches'), games: of('arenaGames') }
  }

  async write(uid: string, write: CloudWrite): Promise<void> {
    if (this.failNextWrite) {
      this.failNextWrite = false
      throw new GatewayError('unavailable', 'offline')
    }
    this.writes.push({ uid, write })
    const a = this.account(uid)
    const merge = (path: string, doc: Doc) => a.docs.set(path, { ...a.docs.get(path), ...doc })
    for (const d of write.decks) merge(`arenaDecks/${d.id}`, d.doc)
    for (const d of write.matches) merge(`arenaMatches/${d.id}`, d.doc)
    for (const d of write.games) merge(`arenaGames/${d.id}`, d.doc)
    if (write.sync) a.docs.set(`syncs/${a.docs.size}`, write.sync)
    if (write.user || write.arenaAccount) {
      const accounts = new Set([...((a.user?.arenaAccounts as string[] | undefined) ?? []), ...(write.arenaAccount ? [write.arenaAccount] : [])])
      a.user = { ...a.user, ...write.user, ...(accounts.size ? { arenaAccounts: [...accounts] } : {}) }
    }
  }

  async resetSynced(uid: string): Promise<void> {
    const a = this.account(uid)
    a.docs.clear()
    if (a.user) a.user = Object.fromEntries(Object.entries(a.user).filter(([k]) => !SYNCED_USER_FIELDS.includes(k)))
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

  current = () => this.user
  onChange(fn: (u: RemoteUser | null) => void) {
    this.fns.add(fn)
    return () => this.fns.delete(fn)
  }
  private set(u: RemoteUser | null) {
    this.user = u
    for (const fn of [...this.fns]) fn(u)
    return u
  }
  async createAccount(email: string, password: string): Promise<RemoteUser> {
    const e = email.trim()
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw new GatewayError('invalid-email')
    if (password.length < 6) throw new GatewayError('weak-password')
    if (this.accounts.has(e)) throw new GatewayError('email-already-in-use')
    const user: RemoteUser = { uid: `fake-${++this.n}`, email: e, anonymous: false, emailVerified: false, providers: ['password'], createdAt: '2026-12-02T00:00:00.000Z' }
    this.accounts.set(e, { password, user })
    return this.set(user)!
  }
  async signIn(email: string, password: string): Promise<RemoteUser> {
    const a = this.accounts.get(email.trim())
    if (!a || a.password !== password) throw new GatewayError('invalid-credential')
    return this.set(a.user)!
  }
  async signInWithGoogle(): Promise<RemoteUser> {
    const a = this.accounts.get(this.googleEmail) ?? { user: { uid: `fake-${++this.n}`, email: this.googleEmail, displayName: 'Lab Player', anonymous: false, emailVerified: true, providers: ['google.com'], createdAt: '2026-12-02T00:00:00.000Z' } }
    this.accounts.set(this.googleEmail, a)
    return this.set(a.user)!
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
