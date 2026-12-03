/**
 * Admin › All players (live core/analysis/all_players.dart): every player's stats summary
 * (users/{uid}/stats/summary, see services/backend/playerSummary.ts) added up for a period, a
 * format and Bo1 / Bo3. Pure: the summaries are read once and every filter is worked out here.
 */
export type PlayersPeriod = 'week' | 'month' | 'allTime'
export const PLAYERS_PERIODS: { id: PlayersPeriod; label: string; days?: number }[] = [
  { id: 'week', label: 'Last 7 days', days: 7 }, { id: 'month', label: 'Last 30 days', days: 30 }, { id: 'allTime', label: 'All time' },
]
export type PlayersBestOf = 'all' | 'Bo1' | 'Bo3'
export interface PlayersFilter { period: PlayersPeriod; format?: string; bestOf: PlayersBestOf }
export const DEFAULT_PLAYERS_FILTER: PlayersFilter = { period: 'allTime', bestOf: 'all' }
/** A deck name shows when at least this many players share it; others are "Other". */
export const DECK_MIN_PLAYERS = 3
/** A card is ranked once drawn in at least this many games (all players). */
export const CARD_MIN_GAMES = 30
export const ARCHETYPES_PER_FORMAT = 5
export const MATCHUP_GROUPS = ['Standard', 'Timeless', 'Pioneer', 'Historic', 'Brawl', 'Competitive Brawl', 'Direct games'] as const

const FIELDS = 11
const Ix = { matches: 0, matchWins: 1, games: 2, wins: 3, playGames: 4, playWins: 5, drawGames: 6, drawWins: 7, mulligans: 8, timed: 9, seconds: 10 } as const
/** A stored counts value ('2,1,3,…' or a list of numbers) as numbers; anything unreadable is 0. */
export function decodeCounts(v: unknown): number[] {
  const parts: unknown[] = typeof v === 'string' ? v.split(',') : Array.isArray(v) ? v : []
  return Array.from({ length: FIELDS }, (_, i) => {
    const p = parts[i]
    if (typeof p === 'number') return Number.isFinite(p) && p >= 0 ? Math.floor(p) : 0
    if (typeof p === 'string') return Math.max(0, parseInt(p, 10) || 0)
    return 0
  })
}
export class SumCounts {
  readonly v = new Array<number>(FIELDS).fill(0)
  add(c: unknown) { const d = Array.isArray(c) && c.length === FIELDS && c.every((x) => typeof x === 'number') ? (c as number[]) : decodeCounts(c); d.forEach((x, i) => (this.v[i] += x)) }
  get matches() { return this.v[Ix.matches] }
  get games() { return this.v[Ix.games] }
  get wins() { return this.v[Ix.wins] }
  get seconds() { return this.v[Ix.seconds] }
  private r(a: number, b: number) { return b === 0 ? null : a / b }
  get winRate() { return this.r(this.wins, this.games) }
  get matchWinRate() { return this.r(this.v[Ix.matchWins], this.matches) }
  get playWinRate() { return this.r(this.v[Ix.playWins], this.v[Ix.playGames]) }
  get drawWinRate() { return this.r(this.v[Ix.drawWins], this.v[Ix.drawGames]) }
  get mulliganRate() { return this.r(this.v[Ix.mulligans], this.games) }
  /** Seconds per timed game. */
  get averageGame() { return this.v[Ix.timed] === 0 ? null : Math.floor(this.seconds / this.v[Ix.timed]) }
}
export interface BoardRow { name: string; games: number; wins: number; players: number }
export const boardRate = (r: BoardRow) => (r.games ? r.wins / r.games : null)
export interface FormatRow { format: string; counts: SumCounts; players: number }
export interface ActivityPoint { key: string; games: number; players: number }
export interface MatchupMatrix { rows: string[]; cols: string[]; cells: Record<string, BoardRow> }
export interface PlayersOverview {
  filter: PlayersFilter
  summaries: number
  players: number
  totals: SumCounts
  bo1Matches: number
  bo3Matches: number
  formats: FormatRow[]
  archetypesByFormat: [string, BoardRow[]][]
  decks: BoardRow[]
  commanders: BoardRow[]
  cards: BoardRow[]
  matchups: MatchupMatrix
  matchupsByGroup: Record<string, MatchupMatrix>
  daily: ActivityPoint[]
  weekly: ActivityPoint[]
  monthly: ActivityPoint[]
}

/** A bucket key's format (`Pioneer|Bo3` → `Pioneer`); Arena's Explorer queue counts as Pioneer. */
export function bucketFormat(bucket: string): string {
  const i = bucket.lastIndexOf('|')
  const raw = i < 0 ? bucket : bucket.slice(0, i)
  return raw === 'Explorer' ? 'Pioneer' : raw
}
const takes = (f: PlayersFilter, bucket: string) => {
  const i = bucket.lastIndexOf('|')
  const bo = i < 0 ? '' : bucket.slice(i + 1)
  return (!f.format || f.format === bucketFormat(bucket)) && (f.bestOf === 'all' || f.bestOf === bo)
}
export function matchupGroupOf(format: string): string | undefined {
  if (['Standard', 'Timeless', 'Pioneer', 'Historic', 'Competitive Brawl', 'Direct games'].includes(format)) return format
  return format === 'Standard Brawl' || format === 'Historic Brawl' ? 'Brawl' : undefined
}
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10)
/** The Monday of `day`'s week. */
export function weekOf(day: string): string {
  const t = Date.parse(`${day}T00:00:00Z`)
  if (!Number.isFinite(t)) return day
  const wd = (new Date(t).getUTCDay() + 6) % 7
  return isoDay(t - wd * 86_400_000)
}
const ranked = (m: Map<string, BoardRow>) => [...m.values()].sort((a, b) => b.games - a.games || a.name.localeCompare(b.name))
function matrix(x: Map<string, BoardRow>, size = 6): MatchupMatrix {
  const rowG = new Map<string, number>(), colG = new Map<string, number>()
  for (const r of x.values()) {
    const i = r.name.indexOf(' vs ')
    if (i < 0) continue
    rowG.set(r.name.slice(0, i), (rowG.get(r.name.slice(0, i)) ?? 0) + r.games)
    colG.set(r.name.slice(i + 4), (colG.get(r.name.slice(i + 4)) ?? 0) + r.games)
  }
  const top = (m: Map<string, number>) => [...m.keys()].sort((a, b) => m.get(b)! - m.get(a)! || a.localeCompare(b)).slice(0, size)
  const rows = top(rowG), cols = top(colG)
  const cells: Record<string, BoardRow> = {}
  for (const a of rows) for (const b of cols) { const c = x.get(`${a} vs ${b}`); if (c) cells[`${a} vs ${b}`] = c }
  return { rows, cols, cells }
}
const isMap = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** Every summary added up for `filter`, as of `now` (live `aggregateSummaries`). */
export function aggregateSummaries(summaries: Record<string, unknown>[], filter: PlayersFilter, now: number): PlayersOverview {
  const today = Date.parse(`${isoDay(now)}T00:00:00Z`)
  const days = PLAYERS_PERIODS.find((p) => p.id === filter.period)?.days
  const from = days == null ? undefined : isoDay(today - (days - 1) * 86_400_000)
  const chartFrom = isoDay(today - ((days ?? 30) - 1) * 86_400_000)
  const weeksFrom = weekOf(isoDay(today - 7 * 12 * 86_400_000))
  const totals = new SumCounts()
  let players = 0, bo1 = 0, bo3 = 0
  const formats = new Map<string, FormatRow>()
  const daily = new Map<string, [number, number]>(), weekly = new Map<string, [number, number]>(), monthly = new Map<string, [number, number]>()
  const bump = (m: Map<string, [number, number]>, k: string, games: number, seen: Set<string>) => { const o = m.get(k) ?? [0, 0]; m.set(k, [o[0] + games, o[1] + (seen.has(k) ? 0 : (seen.add(k), 1))]) }
  const boards: Record<'a' | 'k' | 'c' | 'x' | 'cd', Map<string, BoardRow>> = { a: new Map(), k: new Map(), c: new Map(), x: new Map(), cd: new Map() }
  const archByFormat = new Map<string, Map<string, BoardRow>>()
  const xByGroup = new Map<string, Map<string, BoardRow>>()
  const addRow = (m: Map<string, BoardRow>, name: string, [g, w]: [number, number]) => {
    const row = m.get(name) ?? { name, games: 0, wins: 0, players: 0 }
    row.games += g; row.wins += Math.min(w, g); row.players++
    m.set(name, row)
  }
  const window = filter.period === 'allTime' ? 'all' : '30d'
  for (const s of summaries) {
    const mine = new SumCounts()
    const myFormats = new Set<string>()
    const seenD = new Set<string>(), seenW = new Set<string>(), seenM = new Set<string>()
    const take = (period: string, buckets: unknown, isDay: boolean) => {
      if (!isMap(buckets)) return
      for (const [key, val] of Object.entries(buckets)) {
        if (!takes(filter, key)) continue
        const c = new SumCounts(); c.add(val)
        if (c.games === 0 && c.matches === 0) continue
        mine.add(c.v)
        const f = bucketFormat(key)
        const fr = formats.get(f) ?? { format: f, counts: new SumCounts(), players: 0 }
        fr.counts.add(c.v); formats.set(f, fr); myFormats.add(f)
        if (key.endsWith('|Bo3')) bo3 += c.matches; else bo1 += c.matches
        if (isDay) {
          if (period >= chartFrom) bump(daily, period, c.games, seenD)
          if (period >= weeksFrom) bump(weekly, weekOf(period), c.games, seenW)
        }
        bump(monthly, isDay ? period.slice(0, 7) : period, c.games, seenM)
      }
    }
    if (isMap(s.d)) for (const [day, v] of Object.entries(s.d)) if (!from || day >= from) take(day, v, true)
    if (!from && isMap(s.mo)) for (const [mo, v] of Object.entries(s.mo)) take(mo, v, false)
    if (mine.games === 0 && mine.matches === 0) continue
    players++
    totals.add(mine.v)
    for (const f of myFormats) formats.get(f)!.players++
    const w = isMap(s.t) ? s.t[window] : undefined
    if (!isMap(w)) continue
    const mineRows: Record<string, Map<string, [number, number]>> = { a: new Map(), k: new Map(), c: new Map(), x: new Map(), cd: new Map() }
    const mineArch = new Map<string, Map<string, [number, number]>>(), mineX = new Map<string, Map<string, [number, number]>>()
    const acc = (m: Map<string, [number, number]>, k: string, g: number, wn: number) => { const o = m.get(k) ?? [0, 0]; m.set(k, [o[0] + g, o[1] + wn]) }
    for (const [bucket, b] of Object.entries(w)) {
      if (!takes(filter, bucket) || !isMap(b)) continue
      const format = bucketFormat(bucket)
      for (const k of Object.keys(boards)) {
        const rows = b[k]
        if (!isMap(rows)) continue
        for (const [name, v] of Object.entries(rows)) {
          if (!Array.isArray(v) || v.length < 2 || typeof v[0] !== 'number' || typeof v[1] !== 'number') continue
          const group = matchupGroupOf(format)
          const ownGrid = k === 'x' && (group === 'Brawl' || group === 'Competitive Brawl' || group === 'Direct games')
          if (!ownGrid) acc(mineRows[k], name, v[0], v[1])
          if (k === 'a') { const m = mineArch.get(format) ?? new Map(); acc(m, name, v[0], v[1]); mineArch.set(format, m) }
          if (k === 'x' && group) { const m = mineX.get(group) ?? new Map(); acc(m, name, v[0], v[1]); mineX.set(group, m) }
        }
      }
    }
    for (const [g, rows] of mineX) { const m = xByGroup.get(g) ?? new Map(); for (const [n, v] of rows) addRow(m, n, v); xByGroup.set(g, m) }
    for (const [f, rows] of mineArch) { const m = archByFormat.get(f) ?? new Map(); for (const [n, v] of rows) addRow(m, n, v); archByFormat.set(f, m) }
    for (const k of Object.keys(boards) as (keyof typeof boards)[]) for (const [n, v] of mineRows[k]) addRow(boards[k], n, v)
  }
  const other: BoardRow = { name: 'Other', games: 0, wins: 0, players: 0 }
  const decks: BoardRow[] = []
  for (const r of ranked(boards.k)) {
    if (r.players >= DECK_MIN_PLAYERS) decks.push(r)
    else { other.games += r.games; other.wins += r.wins; other.players += r.players }
  }
  if (other.games > 0) decks.push(other)
  const cards = [...boards.cd.values()].filter((r) => r.games >= CARD_MIN_GAMES).sort((a, b) => boardRate(b)! - boardRate(a)! || b.games - a.games)
  const points = (m: Map<string, [number, number]>) => [...m.keys()].sort().map((key) => ({ key, games: m.get(key)![0], players: m.get(key)![1] }))
  const fmts = [...formats.values()].sort((a, b) => b.counts.matches - a.counts.matches)
  const fGames = (f: string) => formats.get(f)?.counts.games ?? 0
  return {
    filter, summaries: summaries.length, players, totals, bo1Matches: bo1, bo3Matches: bo3, formats: fmts,
    archetypesByFormat: [...archByFormat.keys()].sort((a, b) => fGames(b) - fGames(a)).map((f) => [f, ranked(archByFormat.get(f)!).slice(0, ARCHETYPES_PER_FORMAT)]),
    decks: decks.slice(0, 10), commanders: ranked(boards.c).slice(0, 10), cards: cards.slice(0, 15),
    matchups: matrix(boards.x), matchupsByGroup: Object.fromEntries(MATCHUP_GROUPS.map((g) => [g, matrix(xByGroup.get(g) ?? new Map())])),
    daily: points(daily), weekly: points(weekly), monthly: points(monthly),
  }
}
/** The formats in the summaries (the Format filter), most games first. */
export function summaryFormats(summaries: Record<string, unknown>[]): string[] {
  const n = new Map<string, number>()
  for (const s of summaries) for (const part of [s.d, s.mo]) {
    if (!isMap(part)) continue
    for (const buckets of Object.values(part)) {
      if (!isMap(buckets)) continue
      for (const [k, v] of Object.entries(buckets)) { const c = new SumCounts(); c.add(v); n.set(bucketFormat(k), (n.get(bucketFormat(k)) ?? 0) + c.games) }
    }
  }
  return [...n.keys()].sort((a, b) => n.get(b)! - n.get(a)!)
}

/** Overlay usage across players (live `OverlayAdminTotals`): from users/*\/overlayDrafts. */
export interface OverlayTotals { users: number; sessions: number; drafts: number }
export function overlayTotals(docs: [string, Record<string, unknown>][], from?: number): OverlayTotals {
  const users = new Set<string>()
  let sessions = 0, drafts = 0
  for (const [uid, d] of docs) {
    const at = Date.parse(String(d.completedAt ?? ''))
    if (!Number.isFinite(at) || typeof d.event !== 'string') continue
    if (from != null && at < from) continue
    users.add(uid)
    sessions += typeof d.opens === 'number' ? d.opens : 0
    drafts++
  }
  return { users: users.size, sessions, drafts }
}
