/**
 * How sure the overlay can be about a Limited set before you draft it (port of
 * the live app's set_confidence.dart), from what the Lab already holds:
 *  - game results: how many of the set's cards have enough 17Lands games
 *    behind their win rate in the bundled ratings file;
 *  - how long the set has been out (the format is still being worked out in
 *    its first weeks);
 *  - card details: whether the bundled card facts cover the set;
 *  - your own games in the set (a small weight).
 * The weights add up to 100. Pure: nothing is fetched.
 */
import type { LimitedRun } from '../models'
import type { CardRating } from './ratingsAggregate'

export const WEIGHTS = { results: 45, age: 30, cardData: 15, yours: 10 } as const
/** Games behind a card's win rate for it to count fully. */
export const FULL_GAMES = 2000
export const CUBE_PREFIX = 'special:'
/** Arena's standing cubes, always offered. */
export const ARENA_CUBES = ['Arena Cube', 'Power Cube']

export type ConfidenceLevel = 'High' | 'Good' | 'Fair' | 'Early'

/** A set as the bundled list (public/data/sets.json) has it. */
export interface SetInfo {
  code: string
  name: string
  released?: string | null
  type?: string
}

/** A set (or cube) the picker offers. */
export interface SetChoice {
  /** The set code (`DSK`), or for a cube `special:Power Cube`. */
  code: string
  name: string
  released?: string | null
  cube?: boolean
}

export interface SetConfidence {
  set: string
  /** Each factor from 0 to 1. */
  results: number
  age: number
  cardData: number
  yours: number
  /** 0 to 100. */
  score: number
  level: ConfidenceLevel
  /** Whether the picks (or, in Sealed, the deck builds) will be good, in one line. */
  verdict: string
  resultsLine: string
  formatLine: string
  cardDataLine: string
  yoursLine: string
  ratedCards: number
  totalCards: number
  daysOut: number | null
  cube: boolean
  sealed: boolean
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n))
const short = (v: number) => (v >= 10000 ? `${Math.round(v / 1000)}k` : v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${v}`)
/** Calendar days between two dates (the release date has no time or zone): the same answer in any time zone. */
function daysBetween(released: string, now: Date): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(released)
  if (!m) return null
  return Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(+m[1], +m[2] - 1, +m[3])) / 86_400_000)
}

export interface ConfidenceInputs {
  set: string
  /** The set's bundled ratings (null or undefined: none). */
  ratings?: { cards: Record<string, CardRating> } | null
  released?: string | null
  /** When the bundled card facts were built (YYYY-MM-DD); undefined: no facts file. */
  factsBuiltAt?: string
  yourGames: number
  now: Date
  cube?: boolean
  sealed?: boolean
}

export function setConfidence(i: ConfidenceInputs): SetConfidence {
  const cube = !!i.cube
  const sealed = !!i.sealed
  const yours = clamp01(i.yourGames / 30)
  const cards = cube ? [] : Object.values(i.ratings?.cards ?? {})
  let rated = 0
  let games = 0
  let weight = 0
  for (const r of cards) {
    if (r.gih == null) continue
    // A file from before per-card game counts were kept: the win rate stands as it is.
    const g = r.gihGames ?? FULL_GAMES
    if (g <= 0) continue
    rated++
    games += r.gihGames ?? 0
    weight += clamp01(g / FULL_GAMES)
  }
  const results = cards.length ? clamp01(weight / cards.length) : 0
  const days = cube || !i.released ? null : daysBetween(i.released, i.now)
  // 0 at release, 0.5 at three weeks, full at two months.
  const age = cube ? 1 : days == null ? 0.3 : days < 0 ? 0 : days < 21 ? days / 42 : days < 60 ? 0.5 + (days - 21) / 78 : 1
  const covered = !!i.factsBuiltAt && (cube || !i.released || i.released <= i.factsBuiltAt)
  const cardData = covered ? 1 : i.factsBuiltAt ? 0.5 : 0
  const score = Math.max(0, Math.min(100, Math.round(results * WEIGHTS.results + age * WEIGHTS.age + cardData * WEIGHTS.cardData + yours * WEIGHTS.yours)))
  // A cube's cards are judged on paper only: never past Fair.
  const level: ConfidenceLevel = cube && score >= 30 ? 'Fair' : score >= 75 ? 'High' : score >= 50 ? 'Good' : score >= 30 ? 'Fair' : 'Early'

  const verdict = cube
    ? sealed
      ? 'Use the suggested build as a starting point. Cube cards are judged on paper, with no cube game results.'
      : 'Use the picks as a guide. Cube cards are judged on paper, with no cube game results, so power and synergy calls are rough.'
    : sealed
      ? {
          High: 'Deck builds from your pool should be reliable. The ratings rest on lots of real games.',
          Good: 'Deck builds are mostly reliable. Check the last few cards in and out yourself.',
          Fair: 'Use the suggested build as a guide. Game results are thin, so it leans on card quality.',
          Early: 'Treat the suggested build as a starting point. Few games are in, so cards are judged on paper.',
        }[level]
      : {
          High: 'Picks should be reliable. The ratings rest on lots of real games.',
          Good: 'Picks are mostly reliable. Trust the top picks; close calls could go either way.',
          Fair: 'Use the picks as a guide. Game results are thin, so ratings lean on card quality.',
          Early: 'Treat picks as a rough guide. Few games are in, so the overlay is judging cards on paper.',
        }[level]

  const out = (d: number) => (d === 0 ? 'Out today' : `Out ${d} day${d === 1 ? '' : 's'}`)
  const formatLine = cube
    ? 'Cube cards are well known, but how they play in this cube isn’t measured.'
    : days == null
      ? 'Release date unknown.'
      : days < 0
        ? `Not out yet (${-days} day${days === -1 ? '' : 's'} to go). Nobody has played it.`
        : days < 7
          ? `${out(days)}. Players are still working the format out.`
          : days < 21
            ? `${out(days)}. The format is taking shape.`
            : days < 60
              ? `${out(days)}. The format is mostly settled.`
              : `${out(days)}. The format is well understood.`
  const resultsLine = cube
    ? 'No game results for cubes. Picks come from card quality alone.'
    : !i.ratings
      ? 'No game results for this set here yet. Cards are ranked by an estimate from their own facts.'
      : rated === 0
        ? 'Pick order only so far: no win rates yet. Cards are ranked by an estimate, nudged by how early players take them.'
        : `${rated} of ${cards.length} cards have game results${games ? ` (${short(games)} card games)` : ''}.`
  const cardDataLine = covered
    ? 'Every card’s rarity, stats and what its rules text does are loaded.'
    : i.factsBuiltAt
      ? 'This set is newer than the card details here. New cards are judged on type, cost and colours.'
      : 'Card details aren’t loaded. Cards are judged on type, cost and colours.'
  const yoursLine = i.yourGames === 0 ? 'You haven’t played this set yet.' : `You’ve played ${i.yourGames} match${i.yourGames === 1 ? '' : 'es'} of it.`

  return { set: i.set, results, age: clamp01(age), cardData, yours, score, level, verdict, resultsLine, formatLine, cardDataLine, yoursLine, ratedCards: rated, totalCards: cards.length, daysOut: days, cube, sealed }
}

/** Your Limited matches in a set (its code) or a cube (`special:Name`). */
export function yourGamesIn(key: string, runs: readonly Pick<LimitedRun, 'setName' | 'wins' | 'losses'>[]): number {
  const name = key.startsWith(CUBE_PREFIX) ? key.slice(CUBE_PREFIX.length) : key
  return runs.filter((r) => r.setName === name).reduce((n, r) => n + r.wins + r.losses, 0)
}

/**
 * The picker's sets: `featured` (recent sets newest first, then Arena's cubes
 * and what you've drafted lately) and `all` (every Arena set newest first,
 * every cube or event you've played, and Arena's cubes).
 */
export function setChoices(catalog: readonly SetInfo[], runs: readonly Pick<LimitedRun, 'setName' | 'startedAt'>[], now: Date, opts: { days?: number; maxRecent?: number } = {}): { featured: SetChoice[]; all: SetChoice[] } {
  const days = opts.days ?? 150
  const maxRecent = opts.maxRecent ?? 6
  const iso = (d: Date) => d.toISOString().slice(0, 10)
  const until = iso(new Date(now.getTime() + 7 * 86_400_000))
  const from = iso(new Date(now.getTime() - days * 86_400_000))
  const dated = catalog.filter((s) => s.released && s.released <= until).sort((a, b) => b.released!.localeCompare(a.released!))
  const arena = new Map<string, SetChoice>()
  for (const s of dated) if (!arena.has(s.code)) arena.set(s.code, { code: s.code, name: s.name, released: s.released })
  const byCode = new Map(catalog.map((s) => [s.code, s]))
  // What you've played, most recent first.
  const yours = [...new Set([...runs].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).map((r) => r.setName))]
  const mine = (name: string): SetChoice => {
    const known = arena.get(name) ?? byCode.get(name)
    if (known) return { code: known.code, name: known.name, released: known.released }
    // A set code Arena's log gave that the list doesn't have, or an event with no set (a cube).
    return /^[A-Z0-9]{2,6}$/.test(name) ? { code: name, name } : { code: `${CUBE_PREFIX}${name}`, name, cube: true }
  }
  const cubes = ARENA_CUBES.map((n): SetChoice => ({ code: `${CUBE_PREFIX}${n}`, name: n, cube: true }))
  const featured = new Map<string, SetChoice>()
  for (const s of dated) {
    if (featured.size >= maxRecent || s.released! < from) break
    featured.set(s.code, arena.get(s.code)!)
  }
  if (!featured.size) for (const c of yours.map(mine).filter((c) => !c.cube).slice(0, maxRecent)) featured.set(c.code, c)
  for (const c of cubes) featured.set(c.code, c)
  for (const c of yours.slice(0, 3).map(mine)) if (!featured.has(c.code)) featured.set(c.code, c)
  const all = new Map(arena)
  for (const c of yours.map(mine)) if (!all.has(c.code)) all.set(c.code, c)
  for (const c of cubes) all.set(c.code, c)
  return { featured: [...featured.values()], all: [...all.values()] }
}
