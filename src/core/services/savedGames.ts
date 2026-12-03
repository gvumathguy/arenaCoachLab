import type { DeckSnapshot, MatchResult } from '../models'
import { hashSeed } from '../rand'

/**
 * The games as they are saved (the repository's own business: screens only ever see `MatchResult`).
 * A deck list is the same for match after match, so it is stored once in a table and each match
 * carries a short key to it; the casts are a tally and the opening hand a count, both pointing
 * into `drawn` where they can, so no card name is written twice per game.
 */
export type CastEntry = number | string | [number | string, number]

export type SavedMatch = Omit<MatchResult, 'list' | 'cast' | 'opening'> & {
  /** Key into `lists`. */
  listRef?: string
  /** Casts as a tally in order of first cast: a position in `drawn` (or the name when it was never drawn), with the count when cast more than once. */
  castT?: CastEntry[]
  /** The opening hand is the first `openK` cards of `drawn` (how the importer builds it). */
  openK?: number
  /** Else, positions in `drawn`. */
  openI?: number[]
  /** Else (a card not among those drawn), the names as they are. Also what older saves hold, with `list` and `cast`. */
  opening?: string[]
  list?: DeckSnapshot
  cast?: string[]
}

export interface PackedGames {
  matches: SavedMatch[]
  lists: Record<string, DeckSnapshot>
}

const listHash = (text: string) => hashSeed(text).toString(36)

export function packGames(matches: readonly MatchResult[], hash: (text: string) => string = listHash): PackedGames {
  const lists: Record<string, DeckSnapshot> = {}
  const texts = new Map<string, string>()
  const keyOf = new Map<string, string>()
  const refOf = (list: DeckSnapshot): string => {
    const text = JSON.stringify(list)
    const known = keyOf.get(text)
    if (known) return known
    let key = hash(text)
    // Two lists with one hash: the later one gets a suffix.
    for (let n = 1; texts.has(key); n++) key = `${hash(text)}~${n}`
    texts.set(key, text)
    keyOf.set(text, key)
    lists[key] = list
    return key
  }
  const out = matches.map((m): SavedMatch => {
    const { list, cast, opening, ...rest } = m
    const s: SavedMatch = rest
    if (list) s.listRef = refOf(list)
    const drawn = m.drawn ?? []
    if (cast) {
      const tally = new Map<string, number>()
      for (const c of cast) tally.set(c, (tally.get(c) ?? 0) + 1)
      s.castT = [...tally].map(([name, n]): CastEntry => {
        const at = drawn.indexOf(name)
        const ref = at >= 0 ? at : name
        return n === 1 ? ref : [ref, n]
      })
    }
    if (opening) {
      const at = opening.map((c) => drawn.indexOf(c))
      if (at.every((i, k) => i === k)) s.openK = opening.length
      else if (at.every((i) => i >= 0)) s.openI = at
      else s.opening = opening
    }
    return s
  })
  return { matches: out, lists }
}

/** Saved games back as the app reads them. Records saved before the table existed (list, casts and opening hand inline) pass through. */
export function unpackGames(saved: { matches?: readonly SavedMatch[]; lists?: Record<string, DeckSnapshot> }): MatchResult[] {
  const lists = saved.lists ?? {}
  return (saved.matches ?? []).map((s): MatchResult => {
    const { listRef, castT, openK, openI, ...rest } = s
    const m: MatchResult = rest
    const drawn = m.drawn ?? []
    const name = (ref: number | string) => (typeof ref === 'number' ? drawn[ref] : ref)
    if (listRef != null && lists[listRef]) m.list = lists[listRef]
    if (castT) m.cast = castT.flatMap((e) => (Array.isArray(e) ? Array<string>(e[1]).fill(name(e[0])) : [name(e)])).filter((c) => c != null)
    if (openK != null) m.opening = drawn.slice(0, openK)
    else if (openI) m.opening = openI.map((i) => drawn[i]).filter((c) => c != null)
    return m
  })
}

/** Whether any saved record still carries its list, casts or opening hand inline. */
export const hasInlineDetail = (matches: readonly SavedMatch[] | undefined) => !!matches?.some((m) => m.list || m.cast)
