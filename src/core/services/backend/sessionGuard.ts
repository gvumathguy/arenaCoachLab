/**
 * What ends a session besides the player's own sign-out, ported from the live
 * app (blocked_users.dart `BlockAccess`, inactivity.dart `InactivitySignOut`):
 *
 * - A block (blocked/{uid}, written by an admin): one live listener on the
 *   account's own document while signed in. Its first answer is the check at
 *   sign-in (at most 5 s: a slow or failed read lets the app in; a later
 *   answer can still block). Blocked: signed out at once, and the blocked page
 *   stays until "Back to sign in". Nothing is written meanwhile.
 * - An admin's "sign out on all devices" (users/{uid}.forceSignOutAt): signs
 *   out when it is newer than this device's sign-in.
 * - A day without a click, tap, scroll or key press: signs out. The last
 *   interaction is kept in this browser (saved at most once a minute), so a
 *   tab left open and one reopened tomorrow both sign out. Nothing goes to the server.
 *
 * No React here: the sign-in gate feeds it interactions and shows its state.
 */
import type { AppUser } from '../accountService'
import { Listeners } from '../listeners'
import type { BlockedDoc, SessionGateway } from './gateway'

/** The longest the sign-in's block check waits before letting the app in. */
export const BLOCK_CHECK_MS = 5_000
/** How long without interaction before signing out. */
export const IDLE_LIMIT_MS = 24 * 3_600_000
/** The last interaction is saved at most this often. */
export const SAVE_EVERY_MS = 60_000
/** How often an open tab checks for a day without activity. */
export const CHECK_EVERY_MS = 5 * 60_000
/** This browser's key for the last interaction (ISO 8601). */
export const LAST_INTERACTION_KEY = 'acl-last-interaction'
/** Shown on the sign-in screen after an automatic sign-out (live `InactivitySignOut.message`). */
export const IDLE_MESSAGE = 'You were signed out after a day without activity. Sign in again to continue.'
/** Shown after an admin signed the account out (live `InactivitySignOut.adminMessage`). */
export const ADMIN_SIGN_OUT_MESSAGE = 'You were signed out. Sign in again to continue.'

export interface SessionView {
  /** The signed-in account's block check has answered (or timed out); true when nobody is signed in. */
  checked: boolean
  /** The signed-in account is blocked (it is being signed out). */
  blocked: BlockedDoc | null
  /** The block that signed this browser out (or refused its sign-in): the blocked page shows while set. */
  suspended: BlockedDoc | null
}

interface KeyStore {
  get(k: string): string | null
  set(k: string, v: string): void
  remove(k: string): void
}

const browserStore: KeyStore = {
  get: (k) => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k, v) => { try { localStorage.setItem(k, v) } catch { /* counted for this visit */ } },
  remove: (k) => { try { localStorage.removeItem(k) } catch { /* nothing kept */ } },
}

export interface SessionGuardOptions {
  auth: { user(): AppUser | null; subscribe(fn: () => void): () => void; signOut(): void }
  /** The server-written documents, once the backend has loaded. */
  session: Promise<SessionGateway>
  now?: () => number
  store?: KeyStore
}

export class SessionGuard {
  private readonly auth: SessionGuardOptions['auth']
  private readonly session: Promise<SessionGateway>
  private readonly now: () => number
  private readonly store: KeyStore
  private readonly listeners = new Listeners()
  private state: SessionView = { checked: true, blocked: null, suspended: null }
  private uid: string | null = null
  private signedInAt: number | null = null
  private stops: (() => void)[] = []
  private timer: ReturnType<typeof setTimeout> | undefined
  private savedAt: number | null = null
  private message: string | null = null

  constructor(opts: SessionGuardOptions) {
    this.auth = opts.auth
    this.session = opts.session
    this.now = opts.now ?? Date.now
    this.store = opts.store ?? browserStore
    this.session.catch(() => {})
    opts.auth.subscribe(() => this.follow())
    this.follow()
  }

  view = () => this.state
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)

  /** Writes must not go out: the account is blocked (or this browser was just signed out by a block). */
  isBlocked = () => this.state.blocked != null || this.state.suspended != null

  /** Why this browser was signed out (a day idle, an admin), once; else null. */
  takeMessage(): string | null {
    const m = this.message
    this.message = null
    return m
  }

  /** "Back to sign in" on the blocked page. */
  dismissSuspension() {
    if (!this.state.suspended) return
    this.setState({ suspended: null })
  }

  /** A sign-in was refused as disabled (an admin's block disables the account): the blocked page. */
  suspendDisabled() {
    this.setState({ suspended: { reason: '' } })
  }

  /** A click, tap, scroll or key press. */
  touched() {
    const now = this.now()
    if (this.savedAt != null && now - this.savedAt < SAVE_EVERY_MS) return
    this.savedAt = now
    this.store.set(LAST_INTERACTION_KEY, new Date(now).toISOString())
  }

  /** Signs out after a day without interaction (run at sign-in, at start and every few minutes). */
  checkIdle() {
    if (!this.uid) return
    const now = this.now()
    const last = Date.parse(this.store.get(LAST_INTERACTION_KEY) ?? '')
    if (Number.isNaN(last)) {
      // First run with this guard: count from now.
      this.savedAt = now
      this.store.set(LAST_INTERACTION_KEY, new Date(now).toISOString())
      return
    }
    if (now - last < IDLE_LIMIT_MS) return
    this.message = IDLE_MESSAGE
    // Signing in again counts as activity.
    this.store.remove(LAST_INTERACTION_KEY)
    this.savedAt = null
    this.auth.signOut()
  }

  private setState(change: Partial<SessionView>) {
    this.state = { ...this.state, ...change }
    this.listeners.notify()
  }

  private stop() {
    clearTimeout(this.timer)
    this.timer = undefined
    for (const s of this.stops.splice(0)) s()
  }

  private follow() {
    const u = this.auth.user()
    const uid = u && !u.anonymous ? u.uid : null
    if (uid === this.uid) return
    this.uid = uid
    this.stop()
    if (!uid) {
      this.signedInAt = null
      this.setState({ checked: true, blocked: null })
      return
    }
    this.signedInAt = this.now()
    this.setState({ checked: false, blocked: null })
    this.checkIdle()
    if (this.uid !== uid) return
    const settle = () => {
      if (this.uid === uid && !this.state.checked) this.setState({ checked: true })
    }
    this.timer = setTimeout(settle, BLOCK_CHECK_MS)
    void this.session.then(
      (s) => {
        if (this.uid !== uid) return
        this.stops.push(s.watchBlocked(uid, (b) => this.onBlocked(uid, b), () => { clearTimeout(this.timer); settle() }))
        this.stops.push(s.watchForceSignOut(uid, (at) => this.onForced(uid, at)))
      },
      // No backend: nothing can be checked; let the app in (its actions report the failure).
      () => { clearTimeout(this.timer); settle() },
    )
  }

  private onBlocked(uid: string, b: BlockedDoc | null) {
    if (this.uid !== uid) return
    clearTimeout(this.timer)
    if (b) {
      this.setState({ checked: true, blocked: b, suspended: b })
      this.auth.signOut()
    } else {
      // Signed in and not blocked (unblocked, or another account).
      this.setState({ checked: true, blocked: null, suspended: null })
    }
  }

  private onForced(uid: string, at: number | undefined) {
    const since = this.signedInAt
    if (this.uid !== uid || at === undefined || since === null || at <= since) return
    this.signedInAt = null
    this.message = ADMIN_SIGN_OUT_MESSAGE
    this.auth.signOut()
  }
}
