/**
 * The player's compact stats summary (users/{uid}/stats/summary), read by the
 * live app's Admin › All players with one query. Ported from the live app's
 * core/analysis/player_summary.dart (schema version 1); see that file for the
 * schema. Built from the Lab's game records:
 *
 * - `d` / `mo`: counts per UTC day (last 91) and per month before that, per
 *   bucket `<format label>|<Bo1|Bo3>`, as one comma-separated string in live's
 *   field order.
 * - `t`: leaderboards per window (`all`, `30d`): decks (`k`), commanders
 *   (`c`) and cards seen in the opening hand or drawn (`cd`).
 *
 * Not built (the Lab has no classifier for the player's own deck yet): the
 * player's archetypes (`a`) and archetype-vs-archetype matchups (`x`). The
 * old app's are kept when the Lab writes over its summary (`keepLiveBoards`):
 * live's Coach, Admin and draft ratings read them.
 *
 * Anonymous by construction: no uid, name, email or opponent.
 */
import type { Deck, Format, MatchResult } from '../../models'
import type { Doc } from './liveShape'

export const PLAYER_SUMMARY_VERSION = 1
const SUMMARY_DAYS = 91
const SUMMARY_MONTHS = 60
/** The most a summary may take (Firestore bytes, estimated by `summaryBytes`). */
export const SUMMARY_MAX_BYTES = 20_000
const FIELDS = 11
const Ix = { matches: 0, matchWins: 1, games: 2, wins: 3, playGames: 4, playWins: 5, drawGames: 6, drawWins: 7, mulligans: 8, timed: 9, seconds: 10 } as const

interface Caps { days: number; decks: number; commanders: number; cards: number }
/** Each step smaller than the last until a summary fits (live `SummaryCaps.steps`, without the boards the Lab doesn't build). */
const STEPS: Caps[] = [
  { days: SUMMARY_DAYS, decks: 6, commanders: 6, cards: 20 },
  { days: SUMMARY_DAYS, decks: 5, commanders: 5, cards: 12 },
  { days: SUMMARY_DAYS, decks: 4, commanders: 4, cards: 8 },
  { days: SUMMARY_DAYS, decks: 3, commanders: 3, cards: 5 },
  { days: 63, decks: 3, commanders: 3, cards: 5 },
  { days: 35, decks: 2, commanders: 2, cards: 3 },
  { days: 14, decks: 2, commanders: 2, cards: 3 },
]

const utf8 = (s: string) => new TextEncoder().encode(s).length
/** Firestore's size of a value (live `valueBytes`). */
function valueBytes(v: unknown): number {
  if (v == null || typeof v === 'boolean') return 1
  if (typeof v === 'number') return 8
  if (typeof v === 'string') return utf8(v) + 1
  if (Array.isArray(v)) return v.reduce((a: number, e) => a + valueBytes(e), 0)
  if (typeof v === 'object') return Object.entries(v).reduce((a, [k, e]) => a + valueBytes(k) + valueBytes(e), 0)
  return 16
}
/** A summary document's storage size, as live estimates it. */
export const summaryBytes = (s: Doc) => valueBytes(s) + valueBytes('updatedAt') + 8 + 16 + valueBytes('users/0123456789abcdefghijklmnopqr/stats/summary')

const day = (t: number) => new Date(t).toISOString().slice(0, 10)
/** A name as a map key: one line, at most 40 characters ('' to skip it). */
// oxlint-disable-next-line no-control-regex -- control characters are what it removes
const key = (s: unknown) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40).trim() : '')

/** Live's `GameFormat.label` for a Lab game. */
function formatLabel(g: MatchResult, deck: Deck | undefined): string {
  const f: Format | undefined = g.format ?? deck?.format
  switch (f) {
    case 'Brawl': return g.brawlVariant ?? 'Standard Brawl'
    case 'Other': return 'Other constructed'
    case undefined: return 'Unknown'
    default: return f
  }
}
const bucketOf = (g: MatchResult, deck: Deck | undefined) => `${formatLabel(g, deck)}|${g.bo === 'Bo3' ? 'Bo3' : 'Bo1'}`

/** The match's result: Arena's own, else the game score, else a Bo1 game's result; undefined for a draw or unknown. */
function matchWon(gs: MatchResult[]): boolean | undefined {
  const o = gs.find((g) => g.matchOutcome)?.matchOutcome
  if (o) return o === 'draw' ? undefined : o === 'win'
  const s = gs.find((g) => g.gameWins != null && g.gameLosses != null)
  if (s && s.gameWins !== s.gameLosses) return s.gameWins! > s.gameLosses!
  if (gs.length === 1 && gs[0].bo !== 'Bo3' && !gs[0].draw) return gs[0].won
  return undefined
}

type Board = { decks: Map<string, number[]>; commanders: Map<string, number[]>; cards: Map<string, number[]> }
const newBoard = (): Board => ({ decks: new Map(), commanders: new Map(), cards: new Map() })
function add(m: Map<string, number[]>, k: string, won: boolean) {
  if (!k) return
  const c = m.get(k) ?? [0, 0]
  c[0]++
  if (won) c[1]++
  m.set(k, c)
}
function top(m: Map<string, number[]>, n: number): Record<string, number[]> {
  return Object.fromEntries([...m].sort((a, b) => b[1][0] - a[1][0] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).slice(0, n))
}
const boardMap = (b: Board, c: Caps): Doc => ({
  ...(b.decks.size ? { k: top(b.decks, c.decks) } : {}),
  ...(b.commanders.size ? { c: top(b.commanders, c.commanders) } : {}),
  ...(b.cards.size ? { cd: top(b.cards, c.cards) } : {}),
})

const encode = (m: Map<string, Map<string, number[]>>) => Object.fromEntries([...m].map(([k, b]) => [k, Object.fromEntries([...b].map(([bk, c]) => [bk, c.join(',')]))]))

/** A stored counts value ('2,1,3,…') as numbers; anything unreadable is 0. */
export function decodeCounts(v: unknown): number[] {
  const parts: unknown[] = typeof v === 'string' ? v.split(',') : Array.isArray(v) ? v : []
  return Array.from({ length: FIELDS }, (_, i) => {
    const p = parts[i]
    const n = typeof p === 'number' ? p : typeof p === 'string' ? Number.parseInt(p, 10) : 0
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
  })
}

/** The summary of these games (without `updatedAt`: the store stamps it). `now` fixes the day windows. */
export function buildPlayerSummary(games: readonly MatchResult[], deckOf: (id: string) => Deck | undefined, now: Date): Doc {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  const last30 = today - 29 * 86_400_000
  const days = new Map<string, Map<string, number[]>>()
  const boards: Record<'all' | '30d', Map<string, Board>> = { all: new Map(), '30d': new Map() }
  const counts = (t: number, bucket: string) => {
    const d = days.get(day(t)) ?? new Map<string, number[]>()
    days.set(day(t), d)
    const c = d.get(bucket) ?? Array<number>(FIELDS).fill(0)
    d.set(bucket, c)
    return c
  }
  const byMatch = new Map<string, MatchResult[]>()
  for (const g of games) {
    const t = Date.parse(g.playedAt)
    if (Number.isNaN(t)) continue
    const deck = deckOf(g.deckId)
    const bucket = bucketOf(g, deck)
    const won = g.won && !g.draw
    const c = counts(t, bucket)
    c[Ix.games]++
    if (won) c[Ix.wins]++
    if (g.onPlay === true) {
      c[Ix.playGames]++
      if (won) c[Ix.playWins]++
    } else if (g.onPlay === false) {
      c[Ix.drawGames]++
      if (won) c[Ix.drawWins]++
    }
    if (g.keptCards != null && g.keptCards < 7) c[Ix.mulligans]++
    if (g.minutes != null && g.minutes > 0) {
      c[Ix.timed]++
      c[Ix.seconds] += Math.round(g.minutes * 60)
    }
    const m = g.matchId ?? g.id
    byMatch.set(m, [...(byMatch.get(m) ?? []), g])
    const deckName = key(deck?.name)
    const commander = (g.format ?? deck?.format) === 'Brawl' ? key(g.commander) : ''
    const seen = new Set([...(g.opening ?? []), ...(g.drawn ?? [])].map(key).filter(Boolean))
    for (const w of (t >= last30 ? ['all', '30d'] : ['all']) as ('all' | '30d')[]) {
      const b = boards[w].get(bucket) ?? newBoard()
      boards[w].set(bucket, b)
      add(b.decks, deckName, won)
      add(b.commanders, commander, won)
      for (const n of seen) add(b.cards, n, won)
    }
  }
  // Matches: counted once, on the day and in the bucket of their last game.
  for (const gs of byMatch.values()) {
    const last = gs.reduce((a, b) => ((a.gameNo ?? 0) >= (b.gameNo ?? 0) ? a : b))
    const result = matchWon(gs)
    if (result === undefined) continue
    const c = counts(Date.parse(last.playedAt), bucketOf(last, deckOf(last.deckId)))
    c[Ix.matches]++
    if (result) c[Ix.matchWins]++
  }

  const shape = (caps: Caps): Doc => {
    const first = day(today - (caps.days - 1) * 86_400_000)
    const d = new Map<string, Map<string, number[]>>()
    const months = new Map<string, Map<string, number[]>>()
    for (const [k, b] of days) {
      if (k >= first) {
        d.set(k, b)
        continue
      }
      const m = months.get(k.slice(0, 7)) ?? new Map<string, number[]>()
      months.set(k.slice(0, 7), m)
      for (const [bk, c] of b) {
        const sum = m.get(bk) ?? Array<number>(FIELDS).fill(0)
        c.forEach((v, i) => { sum[i] += v })
        m.set(bk, sum)
      }
    }
    const monthKeys = [...months.keys()].sort()
    for (const k of monthKeys.slice(0, Math.max(0, monthKeys.length - SUMMARY_MONTHS))) months.delete(k)
    const t: Doc = {}
    for (const w of ['all', '30d'] as const) if (boards[w].size) t[w] = Object.fromEntries([...boards[w]].map(([bk, b]) => [bk, boardMap(b, caps)]))
    return { v: PLAYER_SUMMARY_VERSION, asOf: day(today), d: encode(d), mo: encode(months), t }
  }
  for (const caps of STEPS) {
    const s = shape(caps)
    if (summaryBytes(s) <= SUMMARY_MAX_BYTES) return s
  }
  // Still too big: months go first, then the 30-day boards.
  const s = shape(STEPS[STEPS.length - 1])
  const mo = s.mo as Doc
  const keys = Object.keys(mo).sort()
  while (summaryBytes(s) > SUMMARY_MAX_BYTES && keys.length) delete mo[keys.shift()!]
  if (summaryBytes(s) > SUMMARY_MAX_BYTES) delete (s.t as Doc)['30d']
  return s
}

/** A stable fingerprint of a summary's content (live `summaryFingerprint`): without `updatedAt` and `asOf`. */
export function summaryFingerprint(s: Doc): string {
  const sorted = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(sorted)
    if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().filter((k) => k !== 'updatedAt' && k !== 'asOf').map((k) => [k, sorted((v as Doc)[k])]))
    return v
  }
  const json = JSON.stringify(sorted(s))
  let h = 0x811c9dc5
  for (let i = 0; i < json.length; i++) h = Math.imul(h ^ json.charCodeAt(i), 0x01000193) >>> 0
  return `${json.length}-${h.toString(16)}`
}

const isMap = (v: unknown): v is Doc => typeof v === 'object' && v !== null && !Array.isArray(v)
/** The boards only the old app builds: the player's archetypes and archetype matchups. */
const LIVE_ONLY = ['a', 'x'] as const
/** The rules take at most this many buckets per window. */
const MAX_BUCKETS = 30

/**
 * The Lab's summary with the old app's `a` and `x` boards carried over from the summary
 * already stored (same window, same bucket; the Lab's own days, months and boards win), so
 * a player using both apps keeps them. Still within the size and the rules' caps: months
 * go first, then the matchups, then the archetypes.
 */
export function keepLiveBoards(next: Doc, existing: Doc | undefined): Doc {
  const old = existing?.t
  if (!isMap(old)) return next
  const t: Doc = { ...(isMap(next.t) ? next.t : {}) }
  for (const w of ['all', '30d'] as const) {
    const from = old[w]
    if (!isMap(from)) continue
    const to: Doc = { ...(isMap(t[w]) ? t[w] : {}) }
    for (const [bucket, b] of Object.entries(from)) {
      if (!isMap(b)) continue
      const kept = LIVE_ONLY.filter((k) => isMap(b[k]))
      if (!kept.length || (!(bucket in to) && Object.keys(to).length >= MAX_BUCKETS)) continue
      to[bucket] = { ...(isMap(to[bucket]) ? to[bucket] : {}), ...Object.fromEntries(kept.map((k) => [k, b[k]])) }
    }
    if (Object.keys(to).length) t[w] = to
  }
  const out: Doc = { ...next, t, mo: { ...(isMap(next.mo) ? next.mo : {}) } }
  const mo = out.mo as Doc
  const months = Object.keys(mo).sort()
  while (summaryBytes(out) > SUMMARY_MAX_BYTES && months.length) delete mo[months.shift()!]
  for (const k of ['x', 'a'] as const) {
    if (summaryBytes(out) <= SUMMARY_MAX_BYTES) break
    for (const w of Object.values(t)) {
      if (!isMap(w)) continue
      for (const [bucket, b] of Object.entries(w)) {
        if (!isMap(b) || !(k in b)) continue
        const { [k]: _gone, ...rest } = b
        if (Object.keys(rest).length) w[bucket] = rest
        else delete w[bucket]
      }
    }
  }
  return out
}
