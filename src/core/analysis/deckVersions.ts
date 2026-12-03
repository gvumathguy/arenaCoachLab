import type { DeckSnapshot, MatchResult } from '../models'
import { groupMatches, matchOutcome } from './util'

/**
 * A deck's versions and the changes between them, worked out from its games (port of the live
 * app's deck_versions.dart). Arena sends the list again when a match starts, and the importer
 * keeps it on game 1 (`MatchResult.list`), so each match is a snapshot of the deck as saved then.
 * A change is a different saved 75 between one match and the next:
 *
 * - Only game 1 counts, so sideboarding between games never does.
 * - The 75 is main deck and sideboard together: moving a card between them is not a change.
 *   Cards compare by name, so another printing of a card isn't either.
 * - A snapshot without a sideboard (the log gave none) compares main decks only.
 * - Brawl: the commander isn't one of the cards, but swapping it is a change.
 * - Limited games are left out, as in the live app.
 * - Each match is compared with the one before it, as in the live app: A, B, then A again is three
 *   versions, the third a change back.
 * - Matches are ordered by their time (parsed: the text of two timestamps needn't sort the same way).
 */
export interface DeckVersion {
  /** 1 for the first list played. */
  n: number
  /** When this list was first played (ISO). */
  at: string
  /** The 75 by card name. */
  cards: Record<string, number>
  commander?: string
  /** Every match played with it, oldest first. */
  matchIds: string[]
  /** How many of those are counted (all of them, or those in `counted`). */
  counted: number
  /** The counted matches' results where decided (true: won), oldest first. */
  results: boolean[]
  winRate: number | null
}

export interface DeckVersionChange {
  before: DeckVersion
  after: DeckVersion
  added: { name: string; count: number }[]
  removed: { name: string; count: number }[]
  commanderFrom?: string
  commanderTo?: string
}

export interface DeckHistory {
  /** Oldest first. */
  versions: DeckVersion[]
  /** changes[i] leads from versions[i] to versions[i + 1]. */
  changes: DeckVersionChange[]
  /** Matches that carry no list (synced before lists were kept): what changed around them isn't known. Limited aside. */
  unlisted: number
}

/** Decided matches needed on each side before win rates are compared (the live app's number). */
export const MIN_VERSION_MATCHES = 3
export const enoughToCompare = (c: DeckVersionChange) => c.before.results.length >= MIN_VERSION_MATCHES && c.after.results.length >= MIN_VERSION_MATCHES

type Counts = Map<string, number>

function tally(list: DeckSnapshot['main'] | undefined, nameOf: (id: number | string) => string, commander: string[]): Counts {
  const out: Counts = new Map()
  for (const [id, n] of list ?? []) out.set(nameOf(id), (out.get(nameOf(id)) ?? 0) + n)
  // A list that carries the commander: one copy of it isn't part of the cards.
  for (const c of commander) {
    const k = out.get(c)
    if (!k) continue
    if (k > 1) out.set(c, k - 1)
    else out.delete(c)
  }
  return out
}
const merge = (a: Counts, b: Counts): Counts => {
  const out = new Map(a)
  for (const [k, v] of b) out.set(k, (out.get(k) ?? 0) + v)
  return out
}
const same = (a: Counts, b: Counts) => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v)

/**
 * `games`: one deck's games, any order. `nameOf`: a card id's name. `counted`: the matches whose
 * results count (the page's filter); the versions themselves always come from every game, so a
 * filter never renumbers them.
 */
export function deckHistory(games: readonly MatchResult[], nameOf: (id: number | string) => string, counted?: ReadonlySet<string>): DeckHistory {
  const versions: DeckVersion[] = []
  const changes: DeckVersionChange[] = []
  let prevMain: Counts | undefined
  let prevFull: Counts | undefined
  let prevHadSide = false
  let unlisted = 0
  const time = (m: MatchResult) => Date.parse(m.playedAt) || 0
  const matches = groupMatches(games)
    .map((gs) => ({ gs, first: [...gs].sort((a, b) => (a.gameNo ?? 1) - (b.gameNo ?? 1))[0] }))
    .sort((a, b) => time(a.first) - time(b.first))
  for (const { gs, first } of matches) {
    if (first.format === 'Limited') continue
    if (!first.list?.main.length) {
      unlisted++
      continue
    }
    const id = first.matchId ?? first.id
    const commander = first.commander
    const main = tally(first.list.main, nameOf, commander?.split(' + ') ?? [])
    const hasSide = !!first.list.side?.length
    const full = merge(main, tally(first.list.side, nameOf, []))
    const cur = versions[versions.length - 1]
    if (!cur) {
      versions.push({ n: 1, at: first.playedAt, cards: Object.fromEntries(full), commander, matchIds: [], counted: 0, results: [], winRate: null })
    } else {
      const both = prevHadSide && hasSide
      const [from, to] = both ? [prevFull!, full] : [prevMain!, main]
      const sameCommander = !cur.commander || !commander || cur.commander === commander
      if (!same(from, to) || !sameCommander) {
        const next: DeckVersion = { n: cur.n + 1, at: first.playedAt, cards: Object.fromEntries(full), commander: commander ?? cur.commander, matchIds: [], counted: 0, results: [], winRate: null }
        const added: DeckVersionChange['added'] = []
        const removed: DeckVersionChange['removed'] = []
        for (const name of new Set([...from.keys(), ...to.keys()])) {
          const d = (to.get(name) ?? 0) - (from.get(name) ?? 0)
          if (d > 0) added.push({ name, count: d })
          if (d < 0) removed.push({ name, count: -d })
        }
        const swapped = !sameCommander
        changes.push({ before: cur, after: next, added, removed, ...(swapped ? { commanderFrom: cur.commander, commanderTo: commander } : {}) })
        versions.push(next)
      }
    }
    prevMain = main
    prevFull = full
    prevHadSide = hasSide
    const v = versions[versions.length - 1]
    v.matchIds.push(id)
    if (counted && !counted.has(id)) continue
    v.counted++
    const r = matchOutcome(gs)
    if (r !== 'draw') v.results.push(r === 'win')
  }
  for (const v of versions) v.winRate = v.results.length ? v.results.filter(Boolean).length / v.results.length : null
  return { versions, changes, unlisted }
}
