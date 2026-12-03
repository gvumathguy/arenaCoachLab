/**
 * Admin › Health and crashes: the time range (live health_range.dart), crash issues grouped by
 * fingerprint with their states (crash_issues.dart) and the Export (health_export.dart). Pure.
 */
import type { AbuseRow, ErrorReport } from './model'
import type { TroubleReport } from './trouble'

// ---- The range ----

export type RangePreset = 'lastHour' | 'last24h' | 'last7d' | 'last30d' | 'thisMonth' | 'allTime' | 'custom'
export const RANGE_PRESETS: { id: RangePreset; label: string }[] = [
  { id: 'lastHour', label: 'Last hour' }, { id: 'last24h', label: 'Last 24 hours' }, { id: 'last7d', label: 'Last 7 days' },
  { id: 'last30d', label: 'Last 30 days' }, { id: 'thisMonth', label: 'This month' }, { id: 'allTime', label: 'All time' }, { id: 'custom', label: 'Custom' },
]
/** A UTC time range: start inclusive, end exclusive (ms); undefined: open. */
export interface HealthRange { preset: RangePreset; start?: number; end?: number }
const H = 3_600_000
const D = 24 * H
const utcDay = (ms: number) => { const d = new Date(ms); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) }
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10)

export function presetRange(preset: RangePreset, now: number): HealthRange {
  switch (preset) {
    case 'lastHour': return { preset, start: now - H }
    case 'last24h': return { preset, start: now - D }
    case 'last7d': return { preset, start: now - 7 * D }
    case 'last30d': return { preset, start: now - 30 * D }
    case 'thisMonth': { const d = new Date(now); return { preset, start: Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) } }
    case 'allTime': return { preset }
    case 'custom': return customRange(now - 6 * D, now)
  }
}
/** Whole UTC days from `first` to `last` (either order). */
export function customRange(first: number, last: number): HealthRange {
  let a = utcDay(first), b = utcDay(last)
  if (b < a) [a, b] = [b, a]
  return { preset: 'custom', start: a, end: b + D }
}
export function rangeContains(r: HealthRange, t?: string): boolean {
  if (!t) return false
  const ms = Date.parse(t)
  return Number.isFinite(ms) && (r.start == null || ms >= r.start) && (r.end == null || ms < r.end)
}
export const rangeLabel = (r: HealthRange) => (r.preset === 'custom' ? `${isoDay(r.start!)} – ${isoDay(r.end! - D)} (UTC)` : RANGE_PRESETS.find((p) => p.id === r.preset)!.label)
export const rangeSlug = (r: HealthRange) => (r.preset === 'custom' ? `${isoDay(r.start!)}_${isoDay(r.end! - D)}` : r.preset)
export const rangeJson = (r: HealthRange) => ({ preset: r.preset, label: rangeLabel(r), startUtc: r.start == null ? null : new Date(r.start).toISOString(), endUtc: r.end == null ? null : new Date(r.end).toISOString() })

/** One page of a newest-first list; `cursor` continues it (undefined: the end). */
export interface HealthPage<T> { items: T[]; cursor?: unknown }
export const HEALTH_MAX_PAGE = 200

// ---- SHA-1 (live fingerprints are the first 16 hex digits of a SHA-1) ----

export function sha1Hex(text: string): string {
  const bytes = new TextEncoder().encode(text)
  const len = bytes.length
  const words = new Uint32Array((((len + 8) >> 6) + 1) * 16)
  for (let i = 0; i < len; i++) words[i >> 2] |= bytes[i] << (24 - (i % 4) * 8)
  words[len >> 2] |= 0x80 << (24 - (len % 4) * 8)
  words[words.length - 1] = len * 8
  let [a, b, c, d, e] = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0]
  const w = new Uint32Array(80)
  const rol = (x: number, n: number) => (x << n) | (x >>> (32 - n))
  for (let i = 0; i < words.length; i += 16) {
    for (let t = 0; t < 80; t++) w[t] = t < 16 ? words[i + t] : rol(w[t - 3] ^ w[t - 8] ^ w[t - 14] ^ w[t - 16], 1)
    let [A, B, C, Dd, E] = [a, b, c, d, e]
    for (let t = 0; t < 80; t++) {
      const f = t < 20 ? (B & C) | (~B & Dd) : t < 40 ? B ^ C ^ Dd : t < 60 ? (B & C) | (B & Dd) | (C & Dd) : B ^ C ^ Dd
      const k = t < 20 ? 0x5a827999 : t < 40 ? 0x6ed9eba1 : t < 60 ? 0x8f1bbcdc : 0xca62c1d6
      const tmp = (rol(A, 5) + f + E + k + w[t]) >>> 0
      E = Dd; Dd = C; C = rol(B, 30) >>> 0; B = A; A = tmp
    }
    a = (a + A) >>> 0; b = (b + B) >>> 0; c = (c + C) >>> 0; d = (d + Dd) >>> 0; e = (e + E) >>> 0
  }
  return [a, b, c, d, e].map((x) => x.toString(16).padStart(8, '0')).join('')
}

// ---- Crash issues ----

export const CRASH_SCAN_CAP = 600
export const CRASH_ISSUE_CAP = 100
export const CRASH_OCCURRENCES = 20
export const CRASH_NOTE_MAX = 1000
export type CrashState = 'open' | 'in_works' | 'closed'
export const CRASH_STATES: { id: CrashState; label: string }[] = [{ id: 'open', label: 'Open' }, { id: 'in_works', label: 'In works' }, { id: 'closed', label: 'Closed' }]
export const crashStateLabel = (s: CrashState) => CRASH_STATES.find((x) => x.id === s)!.label
/** crashIssues/{fingerprint} as stored (no doc: Open). */
export interface CrashIssueDoc { state: CrashState; note: string; closedBuild: string; regressed: boolean; updatedAt?: string; updatedBy?: string }
export const OPEN_ISSUE: CrashIssueDoc = { state: 'open', note: '', closedBuild: '', regressed: false }
export function crashIssueFrom(d: Record<string, unknown>, time: (v: unknown) => string | undefined): CrashIssueDoc {
  const state = d.state === 'in_works' || d.state === 'closed' ? d.state : 'open'
  return { state, note: typeof d.note === 'string' ? d.note : '', closedBuild: typeof d.closedBuild === 'string' ? d.closedBuild : '', regressed: d.regressed === true, updatedAt: time(d.updatedAt), updatedBy: typeof d.updatedBy === 'string' ? d.updatedBy : '' }
}

/** Without what changes from build to build: URLs, ?v= hashes, line:column, hex addresses, digits; whitespace collapsed. */
const normalize = (s: string) => s.replace(/https?:\/\/\S+/g, '<url>').replace(/\?v=[^\s:)]*/g, '').replace(/:\d+(:\d+)?/g, '').replace(/0x[0-9a-fA-F]+/g, '0x').replace(/\d+/g, '#').replace(/\s+/g, ' ').trim()
export const topFrames = (stack: string, n = 3) => stack.split('\n').filter((l) => l.trim()).map((l) => normalize(l.trim().replace(/^(#\d+\s+|at\s+)/, ''))).slice(0, n)
/** Whether the frames name source files that mean the same from build to build (live: Dart source; a minified web build's don't). */
export const stableFrames = (stack: string) => /\.dart\b/.test(stack) && !stack.includes('main.dart.js')
/** 16 hex digits of the SHA-1 of the normalized message (and the top three frames when stable), as live. */
export const crashFingerprint = (message: string, stack: string) => sha1Hex([normalize(message), ...(stableFrames(stack) ? topFrames(stack) : [])].join('\n')).slice(0, 16)

export interface CrashIssue {
  fingerprint: string
  /** Newest first. */
  reports: ErrorReport[]
  message: string
  count: number
  firstSeen?: string
  lastSeen?: string
  users: number
  /** Most recently seen first. */
  builds: string[]
  sections: string[]
}
const ms = (t?: string) => (t ? Date.parse(t) || 0 : 0)
const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))]
/** Reports grouped by fingerprint: most reports first, then the most recent. */
export function groupCrashes(reports: ErrorReport[]): CrashIssue[] {
  const by = new Map<string, ErrorReport[]>()
  for (const r of reports) {
    const fp = crashFingerprint(r.message, r.stack)
    by.set(fp, [...(by.get(fp) ?? []), r])
  }
  return [...by.entries()].map(([fingerprint, rs]) => {
    const list = [...rs].sort((a, b) => ms(b.createdAt) - ms(a.createdAt))
    return { fingerprint, reports: list, message: list[0].message, count: list.length, firstSeen: list[list.length - 1].createdAt, lastSeen: list[0].createdAt, users: uniq(list.map((r) => r.uid)).length, builds: uniq(list.map((r) => r.appVersion)), sections: uniq(list.map((r) => r.section)) }
  }).sort((a, b) => b.count - a.count || ms(b.lastSeen) - ms(a.lastSeen))
}
/** Crashes fixed in a live deploy: Closed with a note until an admin sets a state (live `knownFixes`). */
export const KNOWN_FIXES = [{ message: 'Cannot modify unmodifiable map', note: 'Fixed in f5db566 (filter URL map copy)', fixedAt: '2026-11-07T20:50:00Z' }]
/** What an issue shows: its stored doc (or a known fix), unless a Closed issue recurred after it was closed on a build it hadn't been seen on: then Open and regressed. */
export function effectiveIssue(issue: CrashIssue, stored?: CrashIssueDoc): CrashIssueDoc {
  let d = stored ?? OPEN_ISSUE
  let closedAt = d.updatedAt
  if (!stored) for (const k of KNOWN_FIXES) if (issue.message.includes(k.message)) { d = { ...OPEN_ISSUE, state: 'closed', note: k.note }; closedAt = k.fixedAt }
  if (d.state === 'closed' && closedAt) {
    const c = ms(closedAt)
    const before = new Set(issue.reports.filter((r) => r.createdAt && ms(r.createdAt) <= c).map((r) => r.appVersion))
    if (issue.reports.some((r) => r.createdAt && ms(r.createdAt) > c && !before.has(r.appVersion))) return { ...d, state: 'open', regressed: true }
  }
  return d
}
/** After an admin sets `state`: closing records the newest build seen; any change clears "regressed". */
export const withState = (issue: CrashIssue, stored: CrashIssueDoc | undefined, state: CrashState, now: number): CrashIssueDoc => ({
  ...(stored ?? OPEN_ISSUE), state, closedBuild: state === 'closed' ? issue.builds[0] ?? '' : stored?.closedBuild ?? '', regressed: false, updatedAt: new Date(now).toISOString(),
})

// ---- Export ----

export const EXPORT_CAP = 5000
const REDACTED = '[REDACTED]'
const SECRETS: [RegExp, (...m: string[]) => string][] = [
  [/\b((?:proxy-)?authorization|x-api-key|x-goog-api-key|cookie|set-cookie)(["']?\s*[:=]\s*)[^\r\n]*/gi, (_, a, b) => `${a}${b}${REDACTED}`],
  [/\b(Bearer|Basic|Token)\s+[A-Za-z0-9\-._~+/]{8,}=*/gi, (_, a) => `${a} ${REDACTED}`],
  [/\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}/g, () => REDACTED],
  [/\b(?:AIza[0-9A-Za-z_-]{35}|sk-(?:ant-)?[A-Za-z0-9_-]{16,}|(?:sk|rk|pk)_(?:live|test)_[0-9A-Za-z]{10,}|gh[pousr]_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|ya29\.[0-9A-Za-z_-]{10,})/g, () => REDACTED],
  [/\b((?:api[_-]?key|apikey|access[_-]?token|refresh[_-]?token|id[_-]?token|auth[_-]?token|client[_-]?secret|token|secret|password|passwd|pwd|session[_-]?id|signature|sig)["']?\s*[:=]\s*["']?)[^\s"'&,;}\]]+/gi, (_, a) => `${a}${REDACTED}`],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g, () => '[email]'],
]
/** Text with secrets, tokens and email addresses replaced (live `redactSecrets`). */
export function redactSecrets(text: string): string {
  return SECRETS.reduce((s, [re, f]) => s.replace(re, f as (sub: string, ...args: string[]) => string), text)
}
export type ExportFormat = 'csv' | 'json'
export const CSV_COLUMNS = ['kind', 'id', 'timestamp_utc', 'uid', 'platform', 'app_version', 'section', 'source', 'category', 'flags', 'message', 'stack', 'gamer_tag', 'email', 'tickets_open', 'tickets_total', 'issue', 'issue_state', 'issue_note', 'issue_regressed'] as const

export interface HealthExport {
  range: HealthRange
  exportedAt: number
  crashes: ErrorReport[]
  flagged: AbuseRow[]
  crashTotal?: number
  flaggedTotal?: number
  truncated: boolean
  trouble?: TroubleReport
  /** Crash issues' states as shown (regressions reopened), by fingerprint. */
  issueStates?: Record<string, CrashIssueDoc>
}
const iso = (t?: string) => (t ? new Date(t).toISOString() : null)
/** e.g. health-export_last7d_20261107T1030Z.csv */
export function exportFileName(x: HealthExport, f: ExportFormat): string {
  const t = new Date(x.exportedAt).toISOString()
  return `health-export_${rangeSlug(x.range)}_${t.slice(0, 4)}${t.slice(5, 7)}${t.slice(8, 10)}T${t.slice(11, 13)}${t.slice(14, 16)}Z.${f}`
}
function issueCells(x: HealthExport, fp: string) {
  const d = x.issueStates?.[fp]
  return { issue: fp, issue_state: x.issueStates ? (d?.state ?? 'open') : null, issue_note: redactSecrets(d?.note ?? ''), issue_regressed: d?.regressed ?? null }
}
const crashRows = (x: HealthExport) => x.crashes.map((r) => ({
  kind: 'crash', id: r.id, timestamp_utc: iso(r.createdAt), uid: r.uid, platform: redactSecrets(r.platform), app_version: redactSecrets(r.appVersion), section: redactSecrets(r.section),
  source: redactSecrets(r.source), message: redactSecrets(r.message), stack: redactSecrets(r.stack), ...issueCells(x, crashFingerprint(r.message, r.stack)),
}))
const flaggedRows = (x: HealthExport) => x.flagged.map((r) => ({ kind: 'abuse_flag', id: r.uid, timestamp_utc: iso(r.at), uid: r.uid, source: redactSecrets(r.source), category: redactSecrets(r.category), flags: r.flags }))
const troubleRows = (x: HealthExport) => (x.trouble?.rows ?? []).map((r) => ({
  kind: 'trouble_maker', id: r.uid, timestamp_utc: iso(r.lastTicketAt), uid: r.uid, category: redactSecrets(r.flagCategory), flags: r.flags, gamer_tag: redactSecrets(r.tag),
  // The account's own address, on purpose (not free text).
  email: r.email, tickets_open: r.ticketsOpen, tickets_total: r.tickets, last_flag_utc: iso(r.lastFlagAt),
}))
/** RFC 4180: one header row, crash reports, flagged accounts, then trouble makers. Cells a spreadsheet would run as a formula get a leading apostrophe. */
export function exportCsv(x: HealthExport): string {
  const cell = (v: unknown) => {
    let s = v == null ? '' : String(v)
    if (s && '=+-@\t\r'.includes(s[0])) s = `'${s}`
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const rows: Record<string, unknown>[] = [...crashRows(x), ...flaggedRows(x), ...troubleRows(x)]
  return [CSV_COLUMNS.join(','), ...rows.map((r) => CSV_COLUMNS.map((c) => cell(r[c])).join(','))].join('\r\n') + '\r\n'
}
export function exportJson(x: HealthExport): string {
  return JSON.stringify({
    exportedAtUtc: new Date(x.exportedAt).toISOString(),
    range: rangeJson(x.range),
    counts: { crashReports: x.crashes.length, flaggedAccounts: x.flagged.length, crashReportsInRange: x.crashTotal ?? null, flaggedAccountsInRange: x.flaggedTotal ?? null },
    truncated: x.truncated,
    crashReports: crashRows(x),
    flaggedAccounts: flaggedRows(x),
    crashIssues: groupCrashes(x.crashes).map((i) => ({ ...issueCells(x, i.fingerprint), message: redactSecrets(i.message), reports: i.count, accounts: i.users, first_seen_utc: iso(i.firstSeen), last_seen_utc: iso(i.lastSeen), builds: i.builds.map(redactSecrets) })),
    ...(x.trouble ? { troubleMakers: { threshold: x.trouble.threshold, partial: x.trouble.partial, rows: troubleRows(x) } } : {}),
  }, null, 2)
}
