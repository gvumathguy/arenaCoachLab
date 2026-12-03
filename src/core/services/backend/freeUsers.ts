/**
 * The live app's "Free Users" check (subscription_service.dart `attachUser`, billing_store.dart
 * `isFreeUser`): a signed-in user with a verified email named in a "Free Users" doc's `Names`
 * array gets complimentary access. Asked after each sign-in and on each restored session;
 * anything but a clear "listed" (unverified, no email, refused, offline) leaves the account free.
 * No Firebase types: firebaseBackend.ts runs the query.
 */
import type { ComplimentarySource } from '../complimentary'
import { Listeners } from '../listeners'
import type { AuthGateway, FreeUsersGateway, RemoteUser } from './gateway'

/** The collection's name, with its space, as in the console and the live rules. */
export const FREE_USERS_COLLECTION = 'Free Users'

/** Live `freeUserNamesMatch`: whether `names` (a Names array, or one string) holds `email`, ignoring case and surrounding spaces. */
export function freeUserNamesMatch(names: unknown, email: string | null | undefined): boolean {
  const have = email?.trim().toLowerCase()
  if (!have) return false
  const same = (n: unknown) => typeof n === 'string' && n.trim().toLowerCase() === have
  return Array.isArray(names) ? names.some(same) : same(names)
}

export class FreeUserCheck implements ComplimentarySource {
  private readonly listeners = new Listeners()
  private readonly freeUsers: Promise<FreeUsersGateway>
  private free = false
  /** uid and email of the account last checked (null: nobody to check). */
  private key: string | null = null
  private gen = 0
  private pending: Promise<void> = Promise.resolve()
  private started: Promise<void>

  constructor(deps: { auth: Promise<AuthGateway>; freeUsers: Promise<FreeUsersGateway> }) {
    this.freeUsers = deps.freeUsers
    this.started = deps.auth.then(
      (a) => {
        this.onUser(a.current())
        a.onChange((u) => this.onUser(u))
      },
      () => {}, // no backend: nobody is listed
    )
  }

  private onUser(u: RemoteUser | null) {
    const email = u?.email?.trim()
    const key = u && email && u.emailVerified && !u.anonymous ? `${u.uid}\n${email}` : null
    // A token refresh for the same account asks nothing again.
    if (key === this.key) return
    this.key = key
    const gen = ++this.gen
    this.set(false)
    if (!key || !email) return
    this.pending = this.freeUsers
      .then((g) => g.isListed(email))
      .then(
        (listed) => { if (gen === this.gen) this.set(listed === true) },
        () => {}, // fail closed
      )
  }

  private set(v: boolean) {
    if (v === this.free) return
    this.free = v
    this.listeners.notify()
  }

  complimentary = () => this.free
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)
  /** Resolves once the current check has answered (tests). */
  async whenIdle(): Promise<void> {
    await this.started
    let p: Promise<void>
    do {
      p = this.pending
      await p
    } while (p !== this.pending)
  }
}
