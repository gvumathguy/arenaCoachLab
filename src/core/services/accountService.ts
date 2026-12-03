import { PRODUCTS, TRIAL, compEntitlements, productById, type Entitlement } from '../billing/products'
import { Listeners } from './listeners'

export interface AppUser {
  uid: string
  email?: string
  displayName?: string
  /** A guest: synced data stays, but nothing to sign back in with. */
  anonymous: boolean
  /** On the admin allowlist (never a client-set flag in the live app). */
  admin: boolean
  createdAt: string
  /** When this account last signed in (ISO 8601, the backend's own time); the real backend only. */
  signedInAt?: string
}

export class AuthError extends Error {
  /** The backend's error code (`user-disabled`, `redirecting`…), when there is one. */
  readonly code?: string
  constructor(message: string, code?: string) {
    super(message)
    this.code = code
  }
}

/** Sign-in (live app: Firebase Auth, anonymous first, then email, Google or Apple). */
export interface AuthService {
  user(): AppUser | null
  /** False when a sign-in is required (the real backend, as in the live app); unset: guests allowed. */
  readonly guests?: boolean
  /** True for real accounts (emails are really sent); unset on the in-browser fake. */
  readonly real?: boolean
  /** Resolves once it is known who is signed in (the real backend restores its session first); unset: known at once. */
  ready?(): Promise<void>
  /** False until `ready` has resolved; unset: known at once. */
  isReady?(): boolean
  /** A sign-in that failed on the way back from Google's page, said once on the sign-in screen (then null). */
  takeRedirectError?(): AuthError | null
  continueAsGuest(): AppUser
  createAccount(email: string, password: string): Promise<AppUser>
  signIn(email: string, password: string): Promise<AppUser>
  signInWithGoogle(): Promise<AppUser>
  sendPasswordReset(email: string): Promise<void>
  /** Adds an email-and-password login to an account made with Google (the real backend only). */
  setPassword?(password: string): Promise<void>
  signOut(): void
  /** Deletes the account (and, through `onDelete`, the player's data). */
  deleteAccount(): Promise<void>
  subscribe(fn: () => void): () => void
}

export interface Trial {
  startedAt: string
  endsAt: string
}

export interface PlanState {
  /** Product ids the account holds (subscriptions active, consumables already counted). */
  products: string[]
  trial: Trial | null
  /** Data exports left (trial, yearly allowance and bought ones). */
  exportCredits: number
  /** Ad-free earned by inviting friends, until this time. */
  adFreeUntil: string | null
  referralCode: string
  friendsJoined: number
}

/** Purchases and entitlements (live app: RevenueCat Web Billing). Checks fail closed. */
export interface SubscriptionService {
  state(): PlanState
  /** A complimentary plan an admin granted (users/{uid}.compPlan); unset: none. */
  compPlan?(): 'pro' | 'pro_coach' | undefined
  entitlements(): Set<Entitlement>
  has(e: Entitlement): boolean
  trialActive(): boolean
  canStartTrial(): boolean
  startTrial(): void
  /** The Lab's checkout: grants the product at once, no charge. */
  purchase(productId: string): Promise<'ok' | 'signed-out' | 'unknown'>
  cancel(productId: string): void
  restore(): Promise<number>
  /** Uses one export credit (export pack holders included); false when none left. */
  useExportCredit(): boolean
  planLabel(): string
  /** Paid UI is hidden from users who can't buy (signed out) or needn't (complimentary access). */
  offersPurchases(): boolean
  /** Listed in "Free Users": everything as if bought, nothing to buy (complimentary.ts); unset: never. */
  complimentary?(): boolean
  subscribe(fn: () => void): () => void
}

const ADMINS = new Set(['admin@arenacoach.lab'])
const USERS_KEY = 'acl-users'
const SESSION_KEY = 'acl-session'
const PLAN_KEY = (uid: string) => `acl-plan-${uid}`

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}
function save(key: string, value: unknown) {
  try {
    if (value == null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* kept for this visit */
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const uidFor = (seed: string) => `u_${Array.from(seed).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36)}`

/**
 * A pretend Firebase Auth kept in this browser. Passwords are stored only as a
 * hash here and never leave the page; it exists so the screens behave like the
 * live app, not to protect anything.
 */
export class LocalAuthService implements AuthService {
  private current: AppUser | null
  private listeners = new Listeners()
  private readonly onDelete: (uid: string) => void
  constructor(opts: { onDelete?: (uid: string) => void } = {}) {
    this.onDelete = opts.onDelete ?? (() => {})
    this.current = load<AppUser | null>(SESSION_KEY, null)
  }
  user = () => this.current
  private set(u: AppUser | null) {
    this.current = u
    save(SESSION_KEY, u)
    this.listeners.notify()
  }
  continueAsGuest(): AppUser {
    if (this.current) return this.current
    const u: AppUser = { uid: uidFor(`guest-${Date.now()}-${Math.random()}`), anonymous: true, admin: false, createdAt: new Date().toISOString() }
    this.set(u)
    return u
  }
  private check(email: string, password: string) {
    if (!EMAIL_RE.test(email.trim())) throw new AuthError('Enter a valid email address.')
    if (password.length < 8) throw new AuthError('Use at least 8 characters for the password.')
  }
  async createAccount(email: string, password: string): Promise<AppUser> {
    this.check(email, password)
    const e = email.trim().toLowerCase()
    const users = load<Record<string, { hash: string; user: AppUser }>>(USERS_KEY, {})
    if (users[e]) throw new AuthError('That email already has an account. Sign in instead.')
    // A guest who creates an account keeps their uid (live: linking an anonymous account).
    const base = this.current?.anonymous ? this.current : null
    const u: AppUser = { uid: base?.uid ?? uidFor(e), email: e, anonymous: false, admin: ADMINS.has(e), createdAt: base?.createdAt ?? new Date().toISOString() }
    users[e] = { hash: uidFor(`${e}:${password}`), user: u }
    save(USERS_KEY, users)
    this.set(u)
    return u
  }
  async signIn(email: string, password: string): Promise<AppUser> {
    const e = email.trim().toLowerCase()
    const users = load<Record<string, { hash: string; user: AppUser }>>(USERS_KEY, {})
    const rec = users[e]
    if (!rec || rec.hash !== uidFor(`${e}:${password}`)) throw new AuthError('Wrong email or password.')
    this.set(rec.user)
    return rec.user
  }
  async signInWithGoogle(): Promise<AppUser> {
    const u: AppUser = { uid: uidFor('google-lab'), email: 'player@gmail.example', displayName: 'Lab Player', anonymous: false, admin: false, createdAt: new Date().toISOString() }
    this.set(u)
    return u
  }
  async sendPasswordReset(email: string): Promise<void> {
    if (!EMAIL_RE.test(email.trim())) throw new AuthError('Enter a valid email address.')
  }
  signOut() {
    this.set(null)
  }
  async deleteAccount(): Promise<void> {
    const u = this.current
    if (!u) return
    if (u.email) {
      const users = load<Record<string, unknown>>(USERS_KEY, {})
      delete users[u.email]
      save(USERS_KEY, users)
    }
    save(PLAN_KEY(u.uid), null)
    this.onDelete(u.uid)
    this.set(null)
  }
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)
}

const emptyPlan = (uid: string): PlanState => ({ products: [], trial: null, exportCredits: 0, adFreeUntil: null, referralCode: uid.slice(2, 8).toUpperCase().padEnd(6, 'X'), friendsJoined: 0 })

/** The Lab's "everything included" switch (Settings); get() true unlocks every plan. */
export interface AllAccessSwitch {
  get(): boolean
  subscribe(fn: () => void): () => void
}

/** The signed-in account's complimentary plan (users/{uid}.compPlan with the backend on). */
export interface CompSource { get(): unknown; subscribe(fn: () => void): () => void }

/** A pretend RevenueCat: purchases are granted at once and kept per account in this browser. */
export class LocalSubscriptionService implements SubscriptionService {
  private listeners = new Listeners()
  private plan: PlanState
  private readonly auth: AuthService
  private readonly clock: () => number
  private readonly allAccess?: AllAccessSwitch
  private testerCache: { base: PlanState; plan: PlanState } | null = null
  private readonly comp?: CompSource
  constructor(auth: AuthService, opts: { clock?: () => number; allAccess?: AllAccessSwitch; comp?: CompSource } = {}) {
    this.auth = auth
    this.clock = opts.clock ?? Date.now
    this.allAccess = opts.allAccess
    this.plan = this.read()
    auth.subscribe(() => {
      this.plan = this.read()
      this.listeners.notify()
    })
    opts.allAccess?.subscribe(() => this.listeners.notify())
    this.comp = opts.comp
    opts.comp?.subscribe(() => this.listeners.notify())
  }
  /** Lab tester mode: every plan included, signed in or not (the Lab's own switch; never in the real app). */
  private tester = () => !!this.allAccess?.get()
  private uid = () => this.auth.user()?.uid ?? null
  private read(): PlanState {
    const uid = this.uid()
    return uid ? { ...emptyPlan(uid), ...load<Partial<PlanState>>(PLAN_KEY(uid), {}) } : emptyPlan('u_none')
  }
  private write(p: PlanState) {
    const uid = this.uid()
    if (!uid) return
    this.plan = p
    save(PLAN_KEY(uid), p)
    this.listeners.notify()
  }
  state = (): PlanState => {
    if (!this.tester()) return this.plan
    // Same object until the plan changes, so React's external store stays stable.
    if (this.testerCache?.base !== this.plan) {
      const products = ['mtgac_procoach_yearly']
      this.testerCache = { base: this.plan, plan: { ...this.plan, products, exportCredits: Math.max(this.plan.exportCredits, 999) } }
    }
    return this.testerCache.plan
  }
  trialActive = () => !!this.plan.trial && Date.parse(this.plan.trial.endsAt) > this.clock()
  entitlements(): Set<Entitlement> {
    const out = new Set<Entitlement>()
    if (this.tester()) {
      for (const p of PRODUCTS) for (const e of p.entitlements) out.add(e)
      return out
    }
    if (!this.uid()) return out // fail closed
    for (const id of this.plan.products) for (const e of productById(id)?.entitlements ?? []) out.add(e)
    if (this.plan.adFreeUntil && Date.parse(this.plan.adFreeUntil) > this.clock()) out.add('ad_free')
    // The free trial is "try everything": Pro, the overlay and no ads (Coach has its own daily trial allowance).
    if (this.trialActive()) for (const e of ['pro', 'limited_overlay', 'ad_free'] as const) out.add(e)
    // A complimentary plan an admin granted (users/{uid}.compPlan); any other value grants nothing.
    for (const e of compEntitlements(this.compPlan())) out.add(e)
    if (this.auth.user()?.admin) for (const p of PRODUCTS) for (const e of p.entitlements) out.add(e) // admins get everything
    return out
  }
  has = (e: Entitlement) => this.entitlements().has(e)
  /** The complimentary plan on the signed-in account, if any (fails closed). */
  compPlan = (): 'pro' | 'pro_coach' | undefined => {
    if (!this.uid()) return undefined
    const v = this.comp?.get()
    return v === 'pro' || v === 'pro_coach' ? v : undefined
  }
  offersPurchases = () => !!this.uid()
  /** Once per account, and not alongside a plan (a one-time unlock such as Remove ads doesn't count). */
  canStartTrial = () => this.offersPurchases() && !this.plan.trial && !this.plan.products.some((id) => productById(id)?.period !== 'once')
  startTrial() {
    if (!this.canStartTrial()) return
    const start = this.clock()
    this.write({ ...this.plan, trial: { startedAt: new Date(start).toISOString(), endsAt: new Date(start + TRIAL.days * 86_400_000).toISOString() }, exportCredits: this.plan.exportCredits + TRIAL.exports })
  }
  async purchase(productId: string) {
    if (!this.uid()) return 'signed-out' as const
    const p = productById(productId)
    if (!p) return 'unknown' as const
    // A data export is used up (its credit is what's kept); plans and one-time unlocks are kept, once.
    const products = p.consumable || this.plan.products.includes(p.id) ? this.plan.products : [...this.plan.products, p.id]
    this.write({ ...this.plan, products, exportCredits: this.plan.exportCredits + p.exportCredits })
    return 'ok' as const
  }
  cancel(productId: string) {
    this.write({ ...this.plan, products: this.plan.products.filter((x) => x !== productId) })
  }
  async restore() {
    this.plan = this.read()
    this.listeners.notify()
    return this.plan.products.length
  }
  useExportCredit(): boolean {
    if (this.tester()) return true
    if (!this.uid()) return false
    if (this.plan.exportCredits <= 0) return false
    this.write({ ...this.plan, exportCredits: this.plan.exportCredits - 1 })
    return true
  }
  planLabel(): string {
    if (this.tester()) return 'Lab tester: everything included'
    if (!this.uid()) return 'Signed out'
    if (this.auth.user()?.admin) return 'Admin (everything included)'
    const comp = this.compPlan()
    if (comp) return `Complimentary ${comp === 'pro' ? 'Pro' : 'Pro + Coach'} (granted by an admin)`
    const names = this.plan.products.map((id) => productById(id)).filter((p) => p && p.period !== 'once').map((p) => p!.name)
    if (names.length) return names.join(' + ')
    if (this.trialActive()) return 'Free trial'
    return this.has('ad_free') ? 'Free, no ads' : 'Free'
  }
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)
}
