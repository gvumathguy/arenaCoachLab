/**
 * The Admin page's data, ported from the live app's core/services/admin_service.dart
 * (docs/ADMIN.md there). Pure: no React, no Firebase. Times are ISO 8601 strings.
 */
import { sanitize } from '../coachQuota'

/** Text a player wrote, made safe to show (one line, no control or bidi characters, capped). */
export const safe = (v: unknown, max = 80): string => (typeof v === 'string' ? sanitize(v).replace(/\s+/g, ' ').trim().slice(0, max) : '')

/** One adminStats/{id} document, read defensively (the pipeline may be older or newer). */
export type StatData = Record<string, unknown>

function at(d: StatData | undefined, path: string): unknown {
  let v: unknown = d
  for (const k of path.split('.')) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined
    v = (v as Record<string, unknown>)[k]
  }
  return v
}
/** The number at `path` ("week.visitors"); undefined when missing. */
export function statN(d: StatData | undefined, path: string): number | undefined {
  const v = at(d, path)
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined
}
export function statFlag(d: StatData | undefined, path: string): boolean | undefined {
  const v = at(d, path)
  return typeof v === 'boolean' ? v : undefined
}
/** The name → number map at `path`, largest first. */
export function statCounts(d: StatData | undefined, path: string): [string, number][] {
  const v = at(d, path)
  if (!v || typeof v !== 'object' || Array.isArray(v)) return []
  return Object.entries(v as Record<string, unknown>).filter((e): e is [string, number] => typeof e[1] === 'number').sort((a, b) => b[1] - a[1])
}
export function statStrings(d: StatData | undefined, path: string): string[] {
  const v = at(d, path)
  return Array.isArray(v) ? v.map(String) : []
}
export interface StatPoint { day: string; n: number; extra: number }
/** `series: [{day, n, <extra>}]`. */
export function statSeries(d: StatData | undefined, extra?: string, path = 'series'): StatPoint[] {
  const v = at(d, path)
  if (!Array.isArray(v)) return []
  return v.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object' && typeof (r as Record<string, unknown>).day === 'string')
    .map((r) => ({ day: r.day as string, n: typeof r.n === 'number' ? r.n : 0, extra: extra && typeof r[extra] === 'number' ? (r[extra] as number) : 0 }))
}
/** When the pipeline last wrote the document. */
export const statUpdatedAt = (d: StatData | undefined): string | undefined => {
  const ms = statN(d, 'updatedAtMs')
  return ms == null ? undefined : new Date(ms).toISOString()
}

/** One crash report (errorReports/{id}). */
export interface ErrorReport { id: string; uid: string; message: string; stack: string; source: string; platform: string; appVersion: string; section: string; createdAt?: string }
/** A Coach safety doc with a recent flag (users/{uid}/coachUsage/safety): the account, the category and the time. Never the text. */
export interface AbuseRow { uid: string; category: string; source: string; at?: string; flags: number }
/** accessAttempts/{uid}: tries at something the account may not do, counted by the functions. */
export interface AccessAttempt { uid: string; count: number; lastAt?: string; what: string }

/** What the Admin page shows of an account (users/{uid}): Arena name, display name, an email when the profile carries one. */
export interface UserBrief { uid: string; arena: string; display: string; email: string }
export function userBrief(uid: string, d: Record<string, unknown>): UserBrief {
  const display = safe(d.displayName, 80)
  const email = safe(d.email, 254)
  return { uid, arena: safe(d.arenaPlayerName, 40), display, email: email || (display.includes('@') ? display : '') }
}
/** The gamer tag: the Arena name if known, else the display name ('' if neither). */
export const briefTag = (b: UserBrief | undefined) => (b ? b.arena || b.display : '')

/**
 * The counts the Admin page reads with count() queries (admins only, no function needed). Keys:
 * users: onlineNow, today, week, month, everSeen, registered, newThisMonth, withGames;
 * games: gamesHour, gamesToday, gamesWeek, gamesMonth, gamesAll; crashes: errorsHour, errors24h, errorsWeek;
 * plans: subsAdFree, subsOverlay, subsCoach, subsYearly, cancelAdFree…; trialsStarted, trialsActive;
 * abuse: abuse24h, abuse7d, abuse30d; traffic: visitorsWeek, visitorsMonth, visitorDaysWeek, visitorDaysMonth, visitorDaysAll.
 * A missing key: that count couldn't be read.
 */
export type LiveCounts = Record<string, number>

/** Everything the Operations tab loads at once (the tickets come from the ticket service). */
export interface AdminData {
  /** adminStats/{id} (written by live's adminRollup): users, games, health, abuse, subscriptions, traffic, coach. */
  stats: Record<string, StatData>
  live: LiveCounts
  loadedAt: string
}
/** A live count, else the pipeline's value. */
export const pickCount = (d: AdminData, live: string, doc: string, stat: string) => d.live[live] ?? statN(d.stats[doc], stat)

/** An admin's message to everyone signed in (broadcast/current). One at a time; shows for 24 hours. */
export interface Broadcast { id: string; message: string; sentAt: string }
export const BROADCAST_MAX = 280
export const BROADCAST_SHOW_MS = 24 * 3_600_000
export const broadcastLive = (b: Broadcast, now: number) => now - Date.parse(b.sentAt) < BROADCAST_SHOW_MS

/** A new issue while the Admin page is open. */
export interface LiveIssue { kind: 'ticket' | 'crash' | 'flag'; id: string; label: string }

/** The Admin list document (John's form): `Names` lists admin emails. Must match firestore.rules. */
export const ADMIN_LIST_DOC = 'Admins/UROaVjVFusA60yPL0jQA'
/** Whether `names` (a list of emails, or one email) includes `email`, ignoring case and spaces. */
export function adminNamesMatch(names: unknown, email: string | undefined): boolean {
  const have = email?.trim().toLowerCase()
  if (!have) return false
  const same = (n: unknown) => typeof n === 'string' && n.trim().toLowerCase() === have
  return Array.isArray(names) ? names.some(same) : same(names)
}
/** Whether an admins/{uid} document lets the account in: its `email` is the account's. */
export function adminDocMatches(data: Record<string, unknown> | undefined, email: string | undefined): boolean {
  const want = data?.email
  return typeof want === 'string' && !!email && want.trim().toLowerCase() === email.trim().toLowerCase()
}
/** The Realtime Database key for an email in adminEmails (live adminMirror.ts): lowercase, every "." as ",". */
export const adminEmailKey = (email: string) => email.trim().toLowerCase().split('.').join(',')

/** Section ids as the nav labels them (live `_sectionLabels`). */
export const SECTION_LABELS: Record<string, string> = {
  dashboard: 'Dashboard', constructed: 'Constructed', limited: 'Limited', brawl: 'Brawl', decks: 'Decks', analysis: 'Analysis (retired)',
  coach: 'Coach', settings: 'Settings', admin: 'Admin', other: 'Other',
}
export const EVENT_LABELS: Record<string, string> = {
  coach_ask: 'Coach questions', paywall_open: 'Plans page opened', checkout_pro: 'Checkout clicked (Ad-free, yearly, export, overlay)',
  checkout_coach: 'Coach checkout clicked', support_email: 'Support emails', bug_report: 'Bug reports', support_transcript: 'Chats sent to support', support_chat: 'Support chat opened',
}
export const PRODUCT_LABELS: Record<string, string> = { adFree: 'Ad-free', limitedOverlay: 'Limited Overlay', coach: 'AI Coach', yearly: 'All access yearly', export: 'Data export', legacy: 'Retired plans' }
/**
 * RevenueCat product ids the page counts subscriptions by: users/{uid} mirrors each entitlement (`is<Prefix>`,
 * `<prefix>ProductId`, `<prefix>WillRenew`). Yearly also grants ad_free and coach, so those count their monthly
 * product only; yearly is counted by export_pack, which only it grants.
 */
export const PLAN_PRODUCTS = { adFree: 'mtgac_adfree_monthly', limitedOverlay: 'mtgac_limited_overlay_monthly', coach: 'mtgac_coach_monthly', yearly: 'mtgac_all_yearly' } as const

// ---- Online now (Realtime Database status/{uid}/{tab}) ----

export const PRESENCE_MAX = { id: 64, tag: 64, section: 40, email: 254, name: 80 } as const
export interface OnlineUser { uid: string; email?: string; name?: string; wizardsId?: string; tag?: string; section?: string; since?: number; at?: number; tabs: number }
/** Who this is: the Arena name#tag, else the account's display name, else "Unknown player". */
export const onlineLabel = (u: OnlineUser) => u.tag ?? u.name ?? 'Unknown player'
/** `query` (any case) is part of the name, tag, Wizards ID or email. */
export function onlineMatches(u: OnlineUser, query: string): boolean {
  const q = query.trim().toLowerCase()
  return !q || [u.name, u.tag, u.wizardsId, u.email].some((v) => v != null && v.toLowerCase().includes(q))
}
/** A tab with no heartbeat for this long is gone (its disconnect handler never ran). */
export const ONLINE_STALE_MS = 2 * 60_000
/**
 * The `status` node as one row per person with a live tab, most recently active first; fields from the tab
 * written last; rows sharing an email or tag merged (live `OnlineUser.fromStatus`).
 */
export function onlineFromStatus(value: unknown, now = Date.now()): OnlineUser[] {
  if (!value || typeof value !== 'object') return []
  const cutoff = now - ONLINE_STALE_MS
  const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined)
  const out: OnlineUser[] = []
  for (const [uid, tabs] of Object.entries(value as Record<string, unknown>)) {
    if (!tabs || typeof tabs !== 'object') continue
    let latest: Record<string, unknown> | undefined
    let latestAt = 0
    let since: number | undefined
    let n = 0
    for (const t of Object.values(tabs as Record<string, unknown>)) {
      if (!t || typeof t !== 'object') continue
      const tab = t as Record<string, unknown>
      const a = typeof tab.at === 'number' ? tab.at : undefined
      if (a == null || a < cutoff) continue
      n++
      const s = typeof tab.since === 'number' ? tab.since : a
      if (since == null || s < since) since = s
      if (!latest || a > latestAt) { latest = tab; latestAt = a }
    }
    if (!n || !latest) continue
    out.push({ uid, email: str(latest.email), name: str(latest.name), wizardsId: str(latest.wizardsId), tag: str(latest.tag), section: str(latest.section), since, at: latestAt, tabs: n })
  }
  out.sort((a, b) => (b.at ?? 0) - (a.at ?? 0))
  const seen = new Set<string>()
  return out.filter((u) => {
    const keys = [u.email && `e:${u.email.toLowerCase()}`, u.tag && `t:${u.tag.toLowerCase()}`].filter(Boolean) as string[]
    if (keys.some((k) => seen.has(k))) return false
    keys.forEach((k) => seen.add(k))
    return true
  })
}

// ---- Accounts (listUsers), blocks (setBlocked), Find a player (findPlayer) ----

/** One account in the Registered pop-out (from Firebase Auth, live `ListedUser`). */
export interface AccountRow { uid: string; email: string; name: string; created?: string; lastSignIn?: string; providers: string[]; disabled: boolean }
export const ACCOUNTS_PAGE = 100
export type AccountSort = 'lastSignIn' | 'newest' | 'oldest' | 'email'
export const ACCOUNT_SORTS: { id: AccountSort; label: string }[] = [
  { id: 'lastSignIn', label: 'Last sign-in' }, { id: 'newest', label: 'Newest account' }, { id: 'oldest', label: 'Oldest account' }, { id: 'email', label: 'Email A–Z' },
]
const t0 = (s?: string) => (s ? Date.parse(s) || 0 : 0)
/** `rows` matching `query` (email or name), in `sort` order. */
export function sortedAccounts(rows: AccountRow[], query: string, sort: AccountSort): AccountRow[] {
  const q = query.trim().toLowerCase()
  const out = rows.filter((a) => !q || a.email.toLowerCase().includes(q) || a.name.toLowerCase().includes(q))
  const byEmail = (a: AccountRow, b: AccountRow) => a.email.toLowerCase().localeCompare(b.email.toLowerCase())
  return out.sort((a, b) => {
    switch (sort) {
      case 'lastSignIn': return t0(b.lastSignIn || b.created) - t0(a.lastSignIn || a.created) || byEmail(a, b)
      case 'newest': return t0(b.created) - t0(a.created) || byEmail(a, b)
      case 'oldest': return t0(a.created) - t0(b.created) || byEmail(a, b)
      default: return byEmail(a, b)
    }
  })
}
/** How the account signs in, in words. */
export function signInWith(providers: string[]): string {
  const names = providers.map((p) => (p === 'google.com' ? 'Google' : p === 'password' ? 'Email and password' : p === 'apple.com' ? 'Apple' : p))
  return names.length ? names.join(', ') : 'no sign-in method'
}

/** blocked/{uid}, as the setBlocked function writes it. */
export interface BlockedInfo { uid: string; blockedAt?: string; blockedBy: string; reason: string; emailStatus?: string; emailReason?: string }
export const BLOCK_REASON_MAX = 500
/** The block email's result, in words ('' when none was tried). */
export function blockEmailSummary(b: BlockedInfo): string {
  if (!b.emailStatus) return ''
  if (b.emailStatus === 'sent') return 'emailed about the block'
  return `block email ${b.emailStatus}${b.emailReason ? `: ${b.emailReason}` : ''}`
}
/** What the admin is told after a block or unblock (live `blockedToast`). */
export const blockedToast = (name: string, blocked: boolean) => (blocked ? `Blocked ${name}: signed out, sign-in disabled, shared profile down` : `Unblocked ${name}`)
export interface FoundPlayer { uid: string; email: string; name: string; disabled: boolean }

// ---- Error monitoring (appSettings/errorMonitoring, adminSettings/errorAlerts) ----

export interface ErrorMonitoring { enabled: boolean; sampleRate: number; alertDiscord: boolean; alertEmail: boolean; updatedAt?: string; updatedBy?: string }
export interface ErrorAlertTargets { discordWebhook: string; email: string }
export const DEFAULT_MONITORING: ErrorMonitoring = { enabled: true, sampleRate: 100, alertDiscord: false, alertEmail: false }
export const SAMPLE_RATES = [5, 10, 25, 50, 100] as const
export const clampRate = (r: number) => (r < 1 ? 1 : r > 100 ? 100 : Math.round(r))
export function monitoringFrom(d: Record<string, unknown> | undefined): ErrorMonitoring {
  if (!d) return { ...DEFAULT_MONITORING }
  return { enabled: d.enabled !== false, sampleRate: typeof d.sampleRate === 'number' ? clampRate(d.sampleRate) : 100, alertDiscord: d.alertDiscord === true, alertEmail: d.alertEmail === true, updatedBy: typeof d.updatedBy === 'string' ? d.updatedBy : '' }
}
const WEBHOOK = /^https:\/\/(discord\.com|discordapp\.com|ptb\.discord\.com|canary\.discord\.com)\/api\/webhooks\/\d+\/[\w-]+$/
/** Empty, or a Discord webhook URL (the rules and live's functions take only those). */
export const validWebhook = (s: string) => !s.trim() || WEBHOOK.test(s.trim())
export const validAlertEmail = (s: string) => !s.trim() || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.trim())

/** Discord webhooks for ladders: `results` (Ladder Results channel) and `created` (ladders channel). */
export interface LadderWebhooks { results: string; created: string }

/** What playerSummaries read (All players). */
export interface PlayerSummaries { docs: Record<string, unknown>[]; reads: number; truncated: boolean; /** Each doc's account (same order), for the Complimentary filter only; never shown. */ uids?: string[] }
export const MAX_SUMMARIES = 5000

// ---- Complimentary plans (users/{uid}.compPlan; pending live rules change) ----

/** A plan an admin grants without a purchase: users/{uid}.compPlan (absent: free), with compBy (admin uid) and compAt (server time). */
export type CompPlan = 'pro' | 'pro_coach'
export const COMP_PLANS: { id: CompPlan | ''; label: string }[] = [{ id: '', label: 'Free' }, { id: 'pro', label: 'Pro (complimentary)' }, { id: 'pro_coach', label: 'Pro + Coach (complimentary)' }]
export interface CompInfo { plan: CompPlan; by: string; at?: string }
/** A stored compPlan, failing closed: anything but the two plans is free. */
export const compPlanOf = (v: unknown): CompPlan | undefined => (v === 'pro' || v === 'pro_coach' ? v : undefined)
export const compPlanLabel = (p: CompPlan) => (p === 'pro' ? 'Pro' : 'Pro + Coach')
