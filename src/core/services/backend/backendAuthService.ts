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

const toAppUser = (u: RemoteUser): AppUser => ({
  uid: u.uid,
  email: u.email,
  displayName: u.displayName,
  anonymous: u.anonymous,
  // Admins come from the server's allowlist (the admin step); never a client-set flag.
  admin: false,
  createdAt: u.createdAt ?? new Date(0).toISOString(),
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
  private current: AppUser | null = null
  private listeners = new Listeners()
  private readonly gateway: Promise<AuthGateway>
  private readonly onDelete: (uid: string) => void

  constructor(gateway: Promise<AuthGateway>, opts: { onDelete?: (uid: string) => void } = {}) {
    this.onDelete = opts.onDelete ?? (() => {})
    this.gateway = gateway.then((g) => {
      g.onChange((u) => this.set(u))
      this.set(g.current())
      return g
    })
    // A backend that can't start is reported by the action that needs it.
    this.gateway.catch(() => {})
  }

  user = () => this.current
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)

  /** Resolves when the backend has answered who is signed in (or could not start). */
  ready = (): Promise<void> => this.gateway.then(() => {}, () => {})

  private set(u: RemoteUser | null) {
    const next = u ? toAppUser(u) : null
    if (JSON.stringify(next) === JSON.stringify(this.current)) return
    this.current = next
    this.listeners.notify()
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
      if (e instanceof GatewayError) throw new AuthError(authErrorMessage(e.code, e.message === e.code ? undefined : e.message))
      throw e
    }
  }

  private async signedIn(action: (g: AuthGateway) => Promise<RemoteUser>): Promise<AppUser> {
    const u = await this.run(action)
    this.set(u)
    return this.current!
  }

  continueAsGuest(): AppUser {
    throw new AuthError('Sign in to continue.')
  }
  createAccount = (email: string, password: string) => this.signedIn((g) => g.createAccount(email.trim(), password))
  signIn = (email: string, password: string) => this.signedIn((g) => g.signIn(email.trim(), password))
  signInWithGoogle = () => this.signedIn((g) => g.signInWithGoogle())
  sendPasswordReset = (email: string) => this.run((g) => g.sendPasswordReset(email.trim()))
  /** Adds an email-and-password login to an account made with Google (live: Settings › Set a password). */
  setPassword = (password: string) => this.run((g) => g.setPassword(password))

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
    this.onDelete(u.uid)
    this.set(null)
  }
}
