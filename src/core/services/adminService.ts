import { int, mulberry32, pick } from '../rand'
import {
  ACCOUNTS_PAGE, BROADCAST_MAX, DEFAULT_MONITORING, onlineFromStatus,
  type AbuseRow, type AccessAttempt, type AccountRow, type AdminData, type BlockedInfo, type Broadcast, type ErrorAlertTargets, type ErrorMonitoring,
  type CompInfo, type CompPlan, type ErrorReport, type FoundPlayer, type LadderWebhooks, type LiveIssue, type OnlineUser, type PlayerSummaries, type StatData, type UserBrief,
} from '../admin/model'
import { HEALTH_MAX_PAGE, crashFingerprint, rangeContains, type CrashIssueDoc, type HealthPage, type HealthRange } from '../admin/health'
import type { IssueTicket } from '../tickets'
import type { AuthService } from './accountService'
import { Listeners } from './listeners'
import type { TicketService, Unwatch } from './ticketService'

/**
 * The Admin page's data and actions (live AdminService, BlockedUsers and PresenceService's
 * admin side). Every call is for admins only (the real one: live's rules and callables refuse
 * anyone else; the fake checks the account's admin flag), except the broadcast, which every
 * signed-in player watches. Tickets are the ticket service's (services.tickets).
 */
export interface AdminService {
  /** Everything on the Operations tab: the count() queries and adminStats/* (one load; Refresh loads again). */
  load(): Promise<AdminData>
  /** broadcast/current, live; null when none. */
  watchBroadcast(on: (b: Broadcast | null) => void): Unwatch
  /** Replaces the message to everyone signed in (one write). */
  sendBroadcast(message: string): Promise<void>
  clearBroadcast(): Promise<void>
  /** Online now › Sign out: users/{uid}.forceSignOutAt = server time; the player's app signs out on every device. */
  forceSignOut(uid: string): Promise<void>
  /** New tickets, crash reports and safety flags while the page shows (the first answers are the baseline). */
  watchIssues(on: (i: LiveIssue) => void): Unwatch
  /** Who is online (Realtime Database status/), live. */
  watchOnline(on: (people: OnlineUser[]) => void, onError?: (e: Error) => void): Unwatch
  /** count() of the crash reports and flagged accounts in a range (undefined: couldn't be read). */
  countHealth(range: HealthRange): Promise<{ crashes?: number; flagged?: number }>
  /** Crash reports in a range, newest first, a page at a time (at most 200). */
  crashPage(range: HealthRange, limit?: number, cursor?: unknown): Promise<HealthPage<ErrorReport>>
  /** Accounts whose last abusive-prompt flag is in the range, newest first. */
  flaggedPage(range: HealthRange, limit?: number, cursor?: unknown): Promise<HealthPage<AbuseRow>>
  /** Tickets created in the range (at most 200; partial when there were more). */
  ticketsInRange(range: HealthRange): Promise<{ tickets: IssueTicket[]; partial: boolean }>
  /** accessAttempts/{uid} last seen in the range. */
  accessAttempts(range: HealthRange): Promise<AccessAttempt[]>
  /** The profiles of these accounts (missing ones left out). */
  userBriefs(uids: string[]): Promise<Record<string, UserBrief>>
  /** crashIssues/{fp} for these fingerprints (none: Open). */
  crashIssues(fingerprints: string[]): Promise<Record<string, CrashIssueDoc>>
  saveCrashIssues(docs: Record<string, CrashIssueDoc>): Promise<void>
  /** appSettings/errorMonitoring and adminSettings/errorAlerts (stored only: the Lab never posts or emails). */
  errorMonitoring(): Promise<{ settings: ErrorMonitoring; targets: ErrorAlertTargets }>
  saveErrorMonitoring(settings: ErrorMonitoring, targets: ErrorAlertTargets): Promise<void>
  /** adminSettings/ladderResults (stored only: posting waits for the owner's go-ahead). */
  ladderWebhooks(): Promise<LadderWebhooks>
  saveLadderWebhooks(hooks: LadderWebhooks): Promise<void>
  /** Every player's stats summary (users/*\/stats/summary), for All players. */
  playerSummaries(): Promise<PlayerSummaries>
  /** Every player's overlay draft summaries (users/*\/overlayDrafts), as [uid, fields]. */
  overlayDrafts(): Promise<[string, Record<string, unknown>][]>
  /** blocked/*, newest first. */
  blockedList(): Promise<BlockedInfo[]>
  /** live's setBlocked callable: a block also disables the sign-in, ends the sessions and takes the shared profile down. */
  setBlocked(uid: string, blocked: boolean, reason?: string): Promise<void>
  /** live's findPlayer callable: the account with exactly this email, or null. */
  findPlayer(email: string): Promise<FoundPlayer | null>
  /** live's listUsers callable: every Auth account, a page at a time. */
  listAccounts(pageToken?: string, limit?: number): Promise<{ accounts: AccountRow[]; next?: string }>
  /** These accounts' complimentary plans (users/{uid}.compPlan; missing: free). */
  compPlans(uids: string[]): Promise<Record<string, CompInfo>>
  /** Every account with a complimentary plan. */
  compAccounts(): Promise<Record<string, CompInfo>>
  /** Grants a complimentary plan (null: back to free): users/{uid}.compPlan, compBy (this admin), compAt (server time). Pending live's rules change. */
  setCompPlan(uid: string, plan: CompPlan | null): Promise<void>
}

export const ADMINS_ONLY = 'Admins only.'
export const BROADCAST_KEY = 'acl-broadcast-v2'
export const blockedListLimit = 200

/** The blocked list, read once and kept current by the page's blocks (live `BlockedDirectory`). */
export class BlockedDirectory {
  private entries: Map<string, BlockedInfo> | null = null
  private loading: Promise<void> | null = null
  private listeners = new Listeners()
  error: string | null = null
  private readonly admin: AdminService
  private readonly me: () => string | undefined
  constructor(admin: AdminService, me: () => string | undefined) {
    this.admin = admin
    this.me = me
  }
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)
  version = 0
  private changed() { this.version++; this.listeners.notify() }
  get loaded() { return this.entries != null }
  all = () => [...(this.entries?.values() ?? [])]
  isBlocked = (uid: string) => this.entries?.has(uid) ?? false
  get(uid: string) { return this.entries?.get(uid) }
  ensureLoaded(force = false): Promise<void> {
    if (this.loading && !force) return this.loading
    this.loading = this.admin.blockedList().then((list) => { this.entries = new Map(list.map((b) => [b.uid, b])); this.error = null }, (e: unknown) => { this.entries ??= new Map(); this.error = e instanceof Error ? e.message : String(e) }).finally(() => this.changed())
    return this.loading
  }
  async block(uid: string, reason: string) {
    if (uid === this.me()) throw new Error('An admin can’t block their own account.')
    await this.admin.setBlocked(uid, true, reason)
    ;(this.entries ??= new Map()).set(uid, { uid, blockedAt: new Date().toISOString(), blockedBy: this.me() ?? '', reason: reason.trim() })
    this.changed()
  }
  async unblock(uid: string) {
    await this.admin.setBlocked(uid, false)
    this.entries?.delete(uid)
    this.changed()
  }
}

/** Complimentary plans, read once (every account that has one) and kept current by the page's grants. */
export class CompDirectory {
  private entries: Map<string, CompInfo> | null = null
  private loading: Promise<void> | null = null
  private listeners = new Listeners()
  private readonly admin: AdminService
  private readonly me: () => string | undefined
  error: string | null = null
  version = 0
  constructor(admin: AdminService, me: () => string | undefined) {
    this.admin = admin
    this.me = me
  }
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)
  private changed() { this.version++; this.listeners.notify() }
  get loaded() { return this.entries != null }
  get = (uid: string) => this.entries?.get(uid)
  all = () => [...(this.entries?.entries() ?? [])]
  ensureLoaded(): Promise<void> {
    this.loading ??= this.admin.compAccounts().then((m) => { this.entries = new Map(Object.entries(m)); this.error = null }, (e: unknown) => { this.entries ??= new Map(); this.error = e instanceof Error ? e.message : String(e) }).finally(() => this.changed())
    return this.loading
  }
  async set(uid: string, plan: CompPlan | null) {
    await this.admin.setCompPlan(uid, plan)
    const m = (this.entries ??= new Map())
    if (plan) m.set(uid, { plan, by: this.me() ?? '', at: new Date().toISOString() })
    else m.delete(uid)
    this.changed()
  }
}

// ---- The fake (flag off, tests, demo) ----

const H = 3_600_000
const D = 24 * H
const FIRST = ['Ash', 'Bryn', 'Cole', 'Dara', 'Eli', 'Finn', 'Gale', 'Hana', 'Ivo', 'Jun', 'Kai', 'Lena', 'Milo', 'Nia', 'Omar', 'Pia', 'Quinn', 'Rae', 'Sol', 'Tess']
const SECTIONS = ['dashboard', 'decks', 'coach', 'limited', 'constructed', 'settings']
const CRASHES: [string, string, string][] = [
  ['TypeError: Cannot read properties of undefined (reading \'deckId\')', 'at mergeMatches (assets/index-4f2a.js:1:20431)\nat LogSyncService.run (assets/index-4f2a.js:1:18822)', 'decks'],
  ['NotReadableError: The requested file could not be read', 'at BrowserLogSource.read (assets/index-4f2a.js:1:9921)', 'dashboard'],
  ['QuotaExceededError: localStorage is full', 'at LocalSettingsStore.save (assets/index-4f2a.js:1:3310)', 'settings'],
  ['RangeError: Maximum call stack size exceeded', 'at scanBlocks (assets/index-4f2a.js:1:44120)', 'limited'],
]

/** The demo dashboard's adminStats docs (live `FakeAdminService.sample`). */
function sampleStats(now: number): Record<string, StatData> {
  const series = (base: number, extra?: string) => Array.from({ length: 30 }, (_, k) => { const i = 29 - k; return { day: new Date(now - i * D).toISOString().slice(0, 10), n: base + ((i * 7) % 11), ...(extra ? { [extra]: (i * 3) % 4 } : {}) } })
  const ms = now
  return {
    users: { updatedAtMs: ms, registered: 412, newThisMonth: 37, withGames: 288, activeNow: 6, today: 41, week: 133, month: 201, everSeen: 377, series: series(30) },
    games: { updatedAtMs: ms, lastHour: 18, today: 164, syncsToday: 75, week: 1180, month: 4630, allTime: 58210, series: series(140) },
    health: { updatedAtMs: ms, hosting: { ok: true, status: 200, latencyMs: 84 }, functionsOk: true, errorsHour: 0, errorsDay: 3, errorsWeek: 11, series: series(1).slice(16), problems: [] },
    abuse: { updatedAtMs: ms, attempts24h: 2, attempts7d: 5, attempts30d: 9, users30d: 4, byCategory: { abusive: 5, injection: 3, off_topic: 1 } },
    subscriptions: {
      updatedAtMs: ms, active: { adFree: 21, limitedOverlay: 0, coach: 9, yearly: 6 }, activeTotal: 36, canceling: 3, everSubscribed: 58, trials: { started: 140, started30d: 44, active: 12 },
      purchases30d: 17, renewals30d: 30, canceled30d: 2, expired30d: 1, byProduct30d: { adFree: 5, limitedOverlay: 0, coach: 2, yearly: 2, export: 8 }, exports: { sold30d: 8, allTime: 31 },
      allTime: { purchases: 71, cancellations: 19, expirations: 14, renewals: 240 }, series: series(0, 'canceled'),
      sandbox: { everSubscribed: 3, purchases30d: 4, renewals30d: 0, canceled30d: 1, exports30d: 2, byProduct30d: { adFree: 1, coach: 1, export: 2 }, allTime: { purchases: 9, exports: 3 } },
    },
    coach: {
      updatedAtMs: ms, today: { answers: 52, blocked: 1, tokens: 310000, costUsd: 1.42 }, week: { answers: 340, blocked: 4, tokens: 2100000, costUsd: 9.8 },
      month: { answers: 1290, blocked: 9, tokens: 8000000, costUsd: 37.1 }, allTime: { answers: 5100, blocked: 31, tokens: 30000000, costUsd: 140.2 }, series: series(40, 'blocked'),
    },
    traffic: {
      updatedAtMs: ms,
      week: { visitors: 133, visitorDays: 410, sessions: 620, views: 3100, clicks: 2050, events: 480 },
      month: { visitors: 201, visitorDays: 1500, sessions: 2400, views: 12100, clicks: 8000, events: 1900 },
      allTime: { visitors: 377, visitorDays: 5100, sessions: 8800, views: 45000, clicks: 30100, events: 7000 },
      sections: { week: { dashboard: 1200, decks: 700, analysis: 500, coach: 300, settings: 100 }, month: { dashboard: 4600, decks: 2900, analysis: 2100, coach: 1500, settings: 400 }, allTime: { dashboard: 17000, decks: 11000, analysis: 8000, coach: 6000, settings: 1500 } },
      clickAreas: { week: { dashboard: 900, analysis: 600, decks: 400, coach: 150 }, month: { dashboard: 3500, analysis: 2200, decks: 1600, coach: 700 }, allTime: { dashboard: 13000, analysis: 8200, decks: 6100, coach: 2800 } },
      eventNames: { week: { coach_ask: 340, paywall_open: 60, checkout_pro: 9, support_email: 4 }, month: { coach_ask: 1290, paywall_open: 230, checkout_pro: 31, support_email: 15 }, allTime: { coach_ask: 5100, paywall_open: 800, checkout_pro: 90, support_email: 50 } },
      platforms: { week: { web: 300, windows: 90, macOS: 20 }, month: { web: 1100, windows: 320, macOS: 80 }, allTime: { web: 3900, windows: 900, macOS: 300 } },
      series: series(35, 'views'),
    },
  }
}

/** Made-up player summaries in live's v1 shape (playerSummary.ts), for All players. */
function sampleSummaries(now: number, players = 14): Record<string, unknown>[] {
  const r = mulberry32(77)
  const formats = ['Standard|Bo1', 'Standard|Bo3', 'Historic|Bo1', 'Pioneer|Bo3', 'Standard Brawl|Bo1', 'Quick Draft|Bo1']
  const decks = ['Mono-Red Aggro', 'Azorius Control', 'Golgari Midrange', 'Izzet Prowess', 'Boros Tokens']
  const arch = ['Mono-Red Aggro', 'Azorius Control', 'Golgari Midrange', 'Domain Ramp', 'Esper Pixie']
  const cards = ['Lightning Strike', 'Monastery Swiftspear', 'Sheoldred, the Apocalypse', 'Fable of the Mirror-Breaker', 'Go for the Throat', 'Up the Beanstalk']
  const out: Record<string, unknown>[] = []
  for (let p = 0; p < players; p++) {
    const mine = formats.filter(() => r() < 0.55)
    if (!mine.length) mine.push('Standard|Bo1')
    const d: Record<string, Record<string, string>> = {}
    for (let i = 0; i < 60; i++) {
      if (r() < 0.55) continue
      const day = new Date(now - i * D).toISOString().slice(0, 10)
      d[day] = {}
      for (const f of mine) {
        if (r() < 0.4) continue
        const bo3 = f.endsWith('|Bo3')
        const m = int(r, 1, 6), mw = int(r, 0, m), g = bo3 ? m * 2 + int(r, 0, m) : m, w = Math.min(g, bo3 ? mw * 2 + int(r, 0, m - mw) : mw)
        const pg = Math.round(g / 2), pw = Math.min(pg, Math.round(w / 2))
        d[day][f] = [m, mw, g, w, pg, pw, g - pg, w - pw, int(r, 0, g), g, g * int(r, 420, 900)].join(',')
      }
    }
    const board = () => {
      const k: Record<string, [number, number]> = {}, a: Record<string, [number, number]> = {}, x: Record<string, [number, number]> = {}, cd: Record<string, [number, number]> = {}
      const dk = pick(r, decks), ak = pick(r, arch)
      k[dk] = [int(r, 10, 60), 0]; k[dk][1] = int(r, 3, k[dk][0])
      a[ak] = [int(r, 10, 60), 0]; a[ak][1] = int(r, 3, a[ak][0])
      for (const o of arch.slice(0, 3)) { const g = int(r, 3, 15); x[`${ak} vs ${o}`] = [g, int(r, 0, g)] }
      for (const c of cards) { const g = int(r, 8, 25); cd[c] = [g, int(r, 2, g)] }
      return { k, a, x, cd }
    }
    out.push({ v: 1, asOf: new Date(now).toISOString().slice(0, 10), d, mo: {}, t: { all: Object.fromEntries(mine.slice(0, 2).map((f) => [f, board()])), '30d': Object.fromEntries(mine.slice(0, 2).map((f) => [f, board()])) } })
  }
  return out
}

function seed(now: number) {
  const r = mulberry32(4242)
  const accounts: AccountRow[] = Array.from({ length: 140 }, (_, i) => {
    const f = FIRST[i % FIRST.length]
    const created = now - int(r, 1, 400) * D
    return { uid: `u${String(i + 1).padStart(3, '0')}`, email: `${f.toLowerCase()}${i}@example.com`, name: `${f}${int(r, 1, 99)}`, created: new Date(created).toISOString(), lastSignIn: new Date(Math.min(now, created + int(r, 0, 400) * D)).toISOString(), providers: [r() < 0.6 ? 'google.com' : 'password'], disabled: false }
  })
  const briefs: Record<string, UserBrief> = Object.fromEntries(accounts.map((a) => [a.uid, { uid: a.uid, arena: `${a.name}#${int(r, 10000, 99999)}`, display: a.name, email: a.email }]))
  const builds = ['Lab 1.4.0', 'Lab 1.4.1', 'Lab 1.5.0']
  const errors: ErrorReport[] = []
  CRASHES.forEach(([message, stack, section], k) => {
    const n = [14, 6, 3, 2][k]
    for (let j = 0; j < n; j++) {
      const ago = k === 0 ? j * 9 * H + 40 * 60_000 : int(r, 1, 20 * 24) * H
      errors.push({ id: `e${k}-${j}`, uid: accounts[int(r, 0, 30)].uid, message, stack, source: 'zone', platform: pick(r, ['web · Chrome', 'web · Edge', 'web · Firefox']), appVersion: k === 2 && j === 0 ? builds[2] : pick(r, builds.slice(0, 2)), section, createdAt: new Date(now - ago).toISOString() })
    }
  })
  errors.sort((a, b) => Date.parse(b.createdAt!) - Date.parse(a.createdAt!))
  // The quota crash was closed on 1.4.1 two days ago, then seen again on 1.5.0: it shows as Regressed.
  const crashIssues: Record<string, CrashIssueDoc> = {
    [crashFingerprint(CRASHES[2][0], CRASHES[2][1])]: { state: 'closed', note: 'Settings write now catches a full storage.', closedBuild: 'Lab 1.4.1', regressed: false, updatedAt: new Date(now - 30 * D).toISOString(), updatedBy: 'admin' },
    [crashFingerprint(CRASHES[1][0], CRASHES[1][1])]: { state: 'in_works', note: 'Happens when Arena holds the log open; retrying the read.', closedBuild: '', regressed: false, updatedAt: new Date(now - 3 * D).toISOString(), updatedBy: 'admin' },
  }
  // the regression needs a report after the close on a new build
  errors.unshift({ id: 'e2-new', uid: 'u022', message: CRASHES[2][0], stack: CRASHES[2][1], source: 'zone', platform: 'web · Chrome', appVersion: 'Lab 1.5.0', section: 'settings', createdAt: new Date(now - 5 * H).toISOString() })
  const abuse: AbuseRow[] = [
    { uid: 'u008', category: 'abusive', source: 'coach', flags: 3, at: new Date(now - 1 * H).toISOString() },
    { uid: 'u017', category: 'injection', source: 'support', flags: 2, at: new Date(now - 5 * H).toISOString() },
    { uid: 'u031', category: 'off_topic', source: 'coach', flags: 1, at: new Date(now - 4 * D).toISOString() },
  ]
  const attempts: AccessAttempt[] = [{ uid: 'u044', count: 3, lastAt: new Date(now - 2 * H).toISOString(), what: 'listUsers' }]
  const status: Record<string, Record<string, unknown>> = {}
  for (const i of [1, 4, 7, 12, 18, 25, 33]) {
    const a = accounts[i]
    const since = now - int(r, 2, 180) * 60_000
    status[a.uid] = { [`tab${i}aaaaaaaa`]: { state: 'online', since, at: now - int(r, 0, 60) * 1000, email: a.email, name: a.name, tag: briefs[a.uid].arena, wizardsId: `WIZ${int(r, 100000, 999999)}`, section: pick(r, SECTIONS) } }
  }
  const blocked = new Map<string, BlockedInfo>([['u019', { uid: 'u019', blockedAt: new Date(now - 6 * D).toISOString(), blockedBy: 'admin', reason: 'Repeated abusive messages to support.', emailStatus: 'sent' }]])
  accounts[18].disabled = true
  const comp = new Map<string, CompInfo>([['u003', { plan: 'pro', by: 'admin', at: new Date(now - 12 * D).toISOString() }], ['u006', { plan: 'pro_coach', by: 'admin', at: new Date(now - 2 * D).toISOString() }]])
  const overlay: [string, Record<string, unknown>][] = Array.from({ length: 34 }, (_, i) => [accounts[i % 17].uid, { v: 1, event: 'QuickDraft_FDN', set: 'FDN', opens: int(r, 1, 6), packs: 3, picks: 42, top: int(r, 10, 30), strong: int(r, 5, 20), completedAt: new Date(now - int(r, 0, 60) * D - int(r, 0, 20) * H).toISOString() }])
  return { accounts, briefs, errors, crashIssues, abuse, attempts, status, blocked, overlay, comp }
}

/**
 * Made-up admin data for the Lab without a backend: blocks, crash states, settings and the
 * broadcast change in memory (the broadcast is kept in this browser). Admin calls need an admin
 * account. Tickets are the ticket service's demo set.
 */
export class FakeAdminService implements AdminService {
  private readonly now: () => number
  private readonly auth: AuthService
  private readonly tickets?: TicketService
  private readonly store?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
  private data: ReturnType<typeof seed>
  private broadcastListeners = new Listeners()
  private issueListeners = new Set<(i: LiveIssue) => void>()
  private onlineListeners = new Set<(p: OnlineUser[]) => void>()
  private settings: { settings: ErrorMonitoring; targets: ErrorAlertTargets } = { settings: { ...DEFAULT_MONITORING }, targets: { discordWebhook: '', email: '' } }
  private hooks: LadderWebhooks = { results: '', created: '' }
  private note: Broadcast | null = null
  /** Accounts an admin signed out (tests). */
  readonly signedOut: string[] = []
  private readonly seededAt: number

  constructor(opts: { auth: AuthService; tickets?: TicketService; now?: () => number; store?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> }) {
    this.auth = opts.auth
    this.tickets = opts.tickets
    this.now = opts.now ?? Date.now
    this.store = opts.store
    this.seededAt = this.now()
    this.data = seed(this.seededAt)
    try {
      const raw = this.store?.getItem(BROADCAST_KEY)
      this.note = raw ? (JSON.parse(raw) as Broadcast) : null
    } catch {
      this.note = null
    }
  }

  private gate(): { uid: string; email: string } {
    const u = this.auth.user()
    if (!u?.admin) throw new Error(ADMINS_ONLY)
    return { uid: u.uid, email: u.email ?? '' }
  }
  private async ok<T>(f: () => T): Promise<T> {
    this.gate()
    return f()
  }

  load(): Promise<AdminData> {
    return this.ok(() => {
      const online = onlineFromStatus(this.data.status, this.now()).length
      const live: Record<string, number> = {
        onlineNow: online, today: 41, week: 133, month: 201, everSeen: 377, registered: this.data.accounts.length, newThisMonth: 37, withGames: 96,
        gamesHour: 18, gamesToday: 164, gamesWeek: 1180, gamesMonth: 4630, gamesAll: 58210,
        errorsHour: this.data.errors.filter((e) => Date.parse(e.createdAt!) > this.now() - H).length,
        errors24h: this.data.errors.filter((e) => Date.parse(e.createdAt!) > this.now() - D).length,
        errorsWeek: this.data.errors.filter((e) => Date.parse(e.createdAt!) > this.now() - 7 * D).length,
        subsAdFree: 21, subsOverlay: 0, subsCoach: 9, subsYearly: 6, cancelAdFree: 2, cancelOverlay: 0, cancelCoach: 1, cancelYearly: 0, trialsStarted: 140, trialsActive: 12,
        abuse24h: 2, abuse7d: 3, abuse30d: 3, visitorsWeek: 133, visitorsMonth: 201, visitorDaysWeek: 410, visitorDaysMonth: 1500, visitorDaysAll: 5100,
      }
      return { stats: sampleStats(this.seededAt), live, loadedAt: new Date(this.now()).toISOString() }
    })
  }

  watchBroadcast(on: (b: Broadcast | null) => void): Unwatch {
    on(this.note)
    return this.broadcastListeners.subscribe(() => on(this.note))
  }
  private setNote(b: Broadcast | null) {
    this.note = b
    try {
      if (b) this.store?.setItem(BROADCAST_KEY, JSON.stringify(b))
      else this.store?.removeItem(BROADCAST_KEY)
    } catch {
      /* kept in memory only */
    }
    this.broadcastListeners.notify()
  }
  sendBroadcast(message: string) {
    return this.ok(() => {
      const m = message.trim().slice(0, BROADCAST_MAX)
      if (!m) throw new Error('Write a message first.')
      this.setNote({ id: String(this.now() * 1000 + Math.floor(Math.random() * 1000)), message: m, sentAt: new Date(this.now()).toISOString() })
    })
  }
  clearBroadcast() {
    return this.ok(() => this.setNote(null))
  }
  forceSignOut(uid: string) {
    return this.ok(() => {
      if (uid === this.auth.user()?.uid) throw new Error('That’s your own account.')
      this.signedOut.push(uid)
    })
  }

  watchIssues(on: (i: LiveIssue) => void): Unwatch {
    this.issueListeners.add(on)
    return () => this.issueListeners.delete(on)
  }
  /** Tests and the demo: a new issue arrives while the page is open. */
  pushIssue(i: LiveIssue, report?: ErrorReport) {
    if (report) this.data.errors.unshift(report)
    for (const fn of this.issueListeners) fn(i)
  }
  watchOnline(on: (people: OnlineUser[]) => void, onError?: (e: Error) => void): Unwatch {
    try {
      this.gate()
    } catch (e) {
      onError?.(e as Error)
      return () => {}
    }
    const send = () => on(onlineFromStatus(this.data.status, this.now()))
    send()
    this.onlineListeners.add(send)
    return () => this.onlineListeners.delete(send)
  }

  countHealth(range: HealthRange) {
    return this.ok(() => ({ crashes: this.data.errors.filter((e) => rangeContains(range, e.createdAt)).length, flagged: this.data.abuse.filter((a) => rangeContains(range, a.at)).length }))
  }
  private page<T>(all: T[], limit = 50, cursor?: unknown): HealthPage<T> {
    const n = Math.min(Math.max(1, limit), HEALTH_MAX_PAGE)
    const start = typeof cursor === 'number' ? cursor : 0
    const items = all.slice(start, start + n)
    return { items, cursor: start + n < all.length ? start + n : undefined }
  }
  crashPage(range: HealthRange, limit?: number, cursor?: unknown) {
    return this.ok(() => this.page(this.data.errors.filter((e) => rangeContains(range, e.createdAt)), limit, cursor))
  }
  flaggedPage(range: HealthRange, limit?: number, cursor?: unknown) {
    return this.ok(() => this.page(this.data.abuse.filter((a) => rangeContains(range, a.at)), limit, cursor))
  }
  async ticketsInRange(range: HealthRange) {
    this.gate()
    const all = this.tickets ? await this.tickets.adminList() : []
    return { tickets: all.filter((t) => rangeContains(range, t.createdAt)), partial: false }
  }
  accessAttempts(range: HealthRange) {
    return this.ok(() => this.data.attempts.filter((a) => rangeContains(range, a.lastAt)))
  }
  userBriefs(uids: string[]) {
    return this.ok(() => Object.fromEntries(uids.filter((u) => this.data.briefs[u]).map((u) => [u, this.data.briefs[u]])))
  }
  crashIssues(fingerprints: string[]) {
    return this.ok(() => Object.fromEntries(fingerprints.filter((f) => this.data.crashIssues[f]).map((f) => [f, this.data.crashIssues[f]])))
  }
  saveCrashIssues(docs: Record<string, CrashIssueDoc>) {
    return this.ok(() => {
      const by = this.gate().uid
      for (const [fp, d] of Object.entries(docs)) this.data.crashIssues[fp] = { ...d, note: d.note.slice(0, 1000), updatedAt: new Date(this.now()).toISOString(), updatedBy: by }
    })
  }
  errorMonitoring() {
    return this.ok(() => structuredClone(this.settings))
  }
  saveErrorMonitoring(settings: ErrorMonitoring, targets: ErrorAlertTargets) {
    return this.ok(() => {
      this.settings = { settings: { ...settings, updatedAt: new Date(this.now()).toISOString(), updatedBy: this.gate().uid }, targets: { discordWebhook: targets.discordWebhook.trim(), email: targets.email.trim() } }
    })
  }
  ladderWebhooks() {
    return this.ok(() => ({ ...this.hooks }))
  }
  saveLadderWebhooks(hooks: LadderWebhooks) {
    return this.ok(() => void (this.hooks = { results: hooks.results.trim(), created: hooks.created.trim() }))
  }
  playerSummaries() {
    return this.ok(() => { const docs = sampleSummaries(this.seededAt); return { docs, reads: docs.length, truncated: false, uids: docs.map((_, i) => this.data.accounts[i].uid) } })
  }
  overlayDrafts() {
    return this.ok(() => this.data.overlay)
  }
  blockedList() {
    return this.ok(() => [...this.data.blocked.values()].sort((a, b) => Date.parse(b.blockedAt ?? '') - Date.parse(a.blockedAt ?? '')))
  }
  setBlocked(uid: string, blocked: boolean, reason = '') {
    return this.ok(() => {
      const me = this.gate().uid
      if (uid === me) throw new Error('An admin can’t block their own account.')
      const acc = this.data.accounts.find((a) => a.uid === uid)
      if (acc) acc.disabled = blocked
      if (blocked) this.data.blocked.set(uid, { uid, blockedAt: new Date(this.now()).toISOString(), blockedBy: me, reason: reason.trim().slice(0, 500), emailStatus: 'skipped', emailReason: 'the Lab sends no email' })
      else this.data.blocked.delete(uid)
    })
  }
  findPlayer(email: string) {
    return this.ok(() => {
      const e = email.trim().toLowerCase()
      if (e.length < 3 || !/^[^\s@]+@[^\s@]+$/.test(e)) throw new Error('Enter a full email address.')
      const a = this.data.accounts.find((x) => x.email === e)
      return a ? { uid: a.uid, email: a.email, name: a.name, disabled: a.disabled } : null
    })
  }
  compPlans(uids: string[]) {
    return this.ok(() => Object.fromEntries(uids.filter((u) => this.data.comp.has(u)).map((u) => [u, this.data.comp.get(u)!])))
  }
  compAccounts() {
    return this.ok(() => Object.fromEntries(this.data.comp))
  }
  setCompPlan(uid: string, plan: CompPlan | null) {
    return this.ok(() => {
      const by = this.gate().uid
      if (plan !== null && plan !== 'pro' && plan !== 'pro_coach') throw new Error('Unknown plan.')
      if (plan) this.data.comp.set(uid, { plan, by, at: new Date(this.now()).toISOString() })
      else this.data.comp.delete(uid)
    })
  }
  listAccounts(pageToken?: string, limit = ACCOUNTS_PAGE) {
    return this.ok(() => {
      const start = pageToken ? Number(pageToken) || 0 : 0
      const accounts = this.data.accounts.slice(start, start + limit).map((a) => ({ ...a }))
      return { accounts, next: start + limit < this.data.accounts.length ? String(start + limit) : undefined }
    })
  }
}
