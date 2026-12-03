import { AuthError, type AppUser, type AuthService } from '../accountService'
import { Listeners } from '../listeners'
import { GatewayError, type AuthGateway, type RemoteUser } from './gateway'

/** Firebase Auth error code → message, in the live app's words (auth_service.dart `authErrorMessage`). */
export function authErrorMessage(code: string, fallback?: string): string {
  switch (code) {
    case 'email-already-in-use':
    case 'credential-already-in-use':
      return 'An account with that email already exists. Sign in instead.'
    case 'account-exists-with-different-credential':
      return 'That email already uses another sign-in method. Sign in with that one.'
    case 'invalid-email':
    case 'missing-email':
      return 'That email address looks wrong.'
    case 'weak-password':
    case 'missing-password':
      return 'Choose a stronger password (at least 6 characters).'
    case 'wrong-password':
    case 'invalid-credential':
    case 'user-not-found':
    case 'invalid-login-credentials':
      return 'Wrong email or password.'
    case 'user-disabled':
      return 'This account has been disabled.'
    case 'too-many-requests':
      return 'Too many attempts. Wait a minute and try again.'
    case 'requires-recent-login':
      return 'For security, sign in again, then try once more.'
    case 'provider-already-linked':
      return 'This account already has a password. Use Change password instead.'
    case 'operation-not-allowed':
      return 'This sign-in method is not enabled yet.'
    case 'popup-blocked':
      return 'Your browser blocked the sign-in window. Allow pop-ups and try again.'
    case 'popup-closed-by-user':
    case 'cancelled-popup-request':
    case 'web-context-canceled':
      return 'Sign-in was cancelled.'
    case 'unauthorized-domain':
      return 'This website is not authorised for sign-in yet.'
    case 'network-request-failed':
      return 'No connection. Try again when online.'
    case 'redirecting':
      return 'Taking you to Google to sign in…'
    case 'signed-out':
      return 'Sign in first.'
    default:
      return fallback ?? `Sign-in failed (${code}).`
  }
}

/** New passwords: 8 characters (Firebase alone would take 6), checked before anything is sent. */
function longEnough(password: string) {
  if (password.length < 8) throw new AuthError('Use at least 8 characters for the password.')
}

const toAppUser = (u: RemoteUser, admin: boolean): AppUser => ({
  uid: u.uid,
  email: u.email,
  displayName: u.displayName,
  anonymous: u.anonymous,
  // From the server's Admins list or admins/{uid} (checked once per sign-in); never a client-set flag.
  admin,
  createdAt: u.createdAt ?? new Date(0).toISOString(),
  ...(u.signedInAt ? { signedInAt: u.signedInAt } : {}),
})

/**
 * Accounts on Firebase Auth, as the live app does it: email and password or
 * Google, a sign-in is required (no guests), delete goes through the server.
 * The Firebase code arrives later (`gateway`), so until it has, nobody is
 * signed in and actions wait for it.
 */
export class BackendAuthService implements AuthService {
  /** No guest accounts here (the account screen hides the option). */
  readonly guests = false
  /** Real accounts: emails are sent, and the screens say what really happens. */
  readonly real = true
  private current: AppUser | null = null
  private listeners = new Listeners()
  private readonly gateway: Promise<AuthGateway>
  private readonly onDelete: (uid: string) => void

  constructor(gateway: Promise<AuthGateway>, opts: { onDelete?: (uid: string) => void; onRedirectSignIn?: () => void } = {}) {
    this.onDelete = opts.onDelete ?? (() => {})
    this.gateway = gateway.then(async (g) => {
      this.g = g
      g.onChange((u) => this.set(u))
      await g.ready()
      this.set(g.current())
      // Back from Google's page (the sign-in window was blocked): that sign-in finishes here.
      try {
        const u = await g.redirectResult()
        if (u) {
          // A sign-in is activity (the session guard's day-idle check).
          opts.onRedirectSignIn?.()
          this.set(u)
        }
      } catch (e) {
        if (e instanceof GatewayError) this.redirectError = new AuthError(authErrorMessage(e.code), e.code)
      }
      return g
    })
    // A backend that can't start is reported by the action that needs it.
    this.gateway.catch(() => {})
    void this.ready().then(() => {
      this.started = true
      this.listeners.notify()
    })
  }

  private started = false
  private redirectError: AuthError | null = null

  user = () => this.current
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)

  /** Resolves when the backend has answered who is signed in (or could not start). */
  ready = (): Promise<void> => this.gateway.then(() => {}, () => {})
  isReady = () => this.started
  takeRedirectError = () => {
    const e = this.redirectError
    this.redirectError = null
    return e
  }

  private g?: AuthGateway
  /** The admin check's answer per account, asked once per sign-in (live `AdminAccess`). */
  private admins = new Map<string, boolean>()
  private checking = new Set<string>()

  private set(u: RemoteUser | null) {
    if (!u) this.admins.clear()
    const next = u ? toAppUser(u, this.admins.get(u.uid) === true) : null
    if (u) this.checkAdmin(u)
    if (JSON.stringify(next) === JSON.stringify(this.current)) return
    this.current = next
    this.listeners.notify()
  }

  /** Asks the server whether the account is an admin (verified email on the Admins list or in admins/{uid}). */
  private checkAdmin(u: RemoteUser) {
    const g = this.g
    if (!g?.isAdmin || this.admins.has(u.uid) || this.checking.has(u.uid) || !u.email || u.anonymous || !u.emailVerified) return
    this.checking.add(u.uid)
    void g.isAdmin(u).catch(() => false).then((ok) => {
      this.checking.delete(u.uid)
      if (this.current?.uid !== u.uid) return
      this.admins.set(u.uid, ok)
      if (ok && !this.current.admin) {
        this.current = { ...this.current, admin: true }
        this.listeners.notify()
      }
    })
  }

  private async run<T>(action: (g: AuthGateway) => Promise<T>): Promise<T> {
    let g: AuthGateway
    try {
      g = await this.gateway
    } catch {
      throw new AuthError('Accounts are unavailable right now.')
    }
    try {
      return await action(g)
    } catch (e) {
      if (e instanceof GatewayError) throw new AuthError(authErrorMessage(e.code, e.message === e.code ? undefined : e.message), e.code)
      throw e
    }
  }

  private async signedIn(action: (g: AuthGateway) => Promise<RemoteUser>): Promise<AppUser> {
    await this.run(action)
    // Who the backend has now, not who the sign-in returned: a block seen at once may have signed them out meanwhile.
    this.set((await this.gateway).current())
    if (!this.current) throw new AuthError(authErrorMessage('signed-out'), 'signed-out')
    return this.current
  }

  continueAsGuest(): AppUser {
    throw new AuthError('Sign in to continue.')
  }
  createAccount = async (email: string, password: string) => {
    longEnough(password)
    return this.signedIn((g) => g.createAccount(email.trim(), password))
  }
  signIn = (email: string, password: string) => this.signedIn((g) => g.signIn(email.trim(), password))
  signInWithGoogle = () => this.signedIn((g) => g.signInWithGoogle())
  /** Resolves the same way whether or not the address has an account, so the screen can't be used to find out. */
  sendPasswordReset = (email: string) =>
    this.run((g) => g.sendPasswordReset(email.trim()).catch((e: unknown) => {
      if (!(e instanceof GatewayError && e.code === 'user-not-found')) throw e
    }))
  /** Adds an email-and-password login to an account made with Google (live: Settings › Set a password). */
  setPassword = async (password: string) => {
    longEnough(password)
    return this.run((g) => g.setPassword(password))
  }

  signOut() {
    this.set(null)
    void this.gateway.then((g) => g.signOut()).catch(() => {})
  }

  async deleteAccount(): Promise<void> {
    const u = this.current
    if (!u) return
    try {
      await this.run((g) => g.deleteAccount())
    } catch (e) {
      throw new AuthError(`Could not delete your account: ${(e as Error).message}`)
    }
    // Signed out first: the clean-up below must find nobody signed in, so nothing reaches for the deleted account.
    this.set(null)
    this.onDelete(u.uid)
  }
}
