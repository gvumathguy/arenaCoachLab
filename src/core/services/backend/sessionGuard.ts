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
 *   out when it is newer than this device's sign-in (the account's own sign-in
 *   time from Firebase, not when the page loaded).
 * - A day without a click, tap, scroll or key press: signs out. The last
 *   interaction is kept in this browser (saved at most once a minute), so a
 *   tab left open and one reopened tomorrow both sign out. Signing in counts
 *   as activity (the sign-in time is the account's, so Google's redirect
 *   return counts too). Nothing goes to the server.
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
/** After the block listener fails, it is attached again after this long, doubling each time up to `RETRY_MAX_MS`. */
export const RETRY_FIRST_MS = 2_000
export const RETRY_MAX_MS = 60_000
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
  private retry: ReturnType<typeof setTimeout> | undefined
  private stopBlock: (() => void) | null = null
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

  /** Nothing may be written yet: the sign-in's block check hasn't answered (up to 5 s), or the account is blocked. */
  holdsWrites = () => !this.state.checked || this.isBlocked()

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

  /** A click, tap, scroll or key press (in the tab or the pop-up), a sign-in, or new lines in the Arena log. */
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
    const saved = Date.parse(this.store.get(LAST_INTERACTION_KEY) ?? '')
    // Signing in is activity: a sign-in newer than the last interaction counts as the last one.
    const authAt = this.authTime()
    const last = authAt !== null && (Number.isNaN(saved) || authAt > saved) ? authAt : saved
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

  /** When the signed-in account signed in (Firebase's own time, as the server has it); null when not known. */
  private authTime(): number | null {
    const t = Date.parse(this.auth.user()?.signedInAt ?? '')
    return Number.isNaN(t) ? null : t
  }

  private stop() {
    clearTimeout(this.timer)
    clearTimeout(this.retry)
    this.timer = undefined
    this.retry = undefined
    this.stopBlock?.()
    this.stopBlock = null
    for (const s of this.stops.splice(0)) s()
  }

  private settle(uid: string) {
    clearTimeout(this.timer)
    if (this.uid === uid && !this.state.checked) this.setState({ checked: true })
  }

  /** The blocked/{uid} listener; after an error (offline, a dropped stream) attached again with backoff while the same account is signed in. */
  private watchBlock(uid: string, s: SessionGateway, attempt: number) {
    let failed = false
    let stop: (() => void) | null = null
    const retry = () => {
      if (this.uid !== uid) return
      const wait = Math.min(RETRY_MAX_MS, RETRY_FIRST_MS * 2 ** attempt)
      this.retry = setTimeout(() => { if (this.uid === uid) this.watchBlock(uid, s, attempt + 1) }, wait)
    }
    stop = s.watchBlocked(uid, (b) => { attempt = 0; this.onBlocked(uid, b) }, () => {
      if (failed) return
      failed = true
      this.settle(uid)
      // Reported before `watchBlocked` returned: handled below.
      if (!stop) return
      if (this.stopBlock === stop) this.stopBlock = null
      stop()
      retry()
    })
    if (!failed) {
      this.stopBlock = stop
      return
    }
    stop()
    retry()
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
    // The account's own sign-in time (a session restored from yesterday keeps yesterday's), else now.
    this.signedInAt = this.authTime() ?? this.now()
    this.setState({ checked: false, blocked: null })
    this.checkIdle()
    if (this.uid !== uid) return
    this.timer = setTimeout(() => this.settle(uid), BLOCK_CHECK_MS)
    void this.session.then(
      (s) => {
        if (this.uid !== uid) return
        this.watchBlock(uid, s, 0)
        this.stops.push(s.watchForceSignOut(uid, (at) => this.onForced(uid, at)))
      },
      // No backend: nothing can be checked; let the app in (its actions report the failure).
      () => this.settle(uid),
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
