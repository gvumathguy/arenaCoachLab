import type { Format, ManaColor, MatchResult } from '../models'
import { deckTypeName, type DeckStyle } from '../deckType'

/** A deck archetype as MTGTop8 names it, with nonland cards found in most of its recent lists. */
export interface Archetype {
  name: string
  colors: ManaColor[]
  /** Play style: from the name, else MTGTop8's Aggro/Control/Combo heading refined by the curve (see the build script). */
  style: DeckStyle | null
  cards: string[]
  /** MTGTop8's format code the name came from (PI, EXP, HI...). */
  from?: string
}

/** public/data/archetypes.json, built by scripts/build-archetypes.mts. */
export interface ArchetypeIndex {
  source: string
  url: string
  builtAt: string
  formats: Partial<Record<Format, Archetype[]>>
}

/**
 * Signature cards an opponent must show before their deck gets an archetype
 * name. One card isn't enough: staples (Fatal Push, Thoughtseize) sit in
 * several archetypes' signatures; two of one archetype's cards rarely do.
 */
export const MIN_MATCHED = 2

/** Lowercase front face: MTGO and Arena write split, room and double-faced cards differently. */
const key = (name: string) => name.split(/\s*\/\/?\s*/)[0].trim().toLowerCase()

/**
 * The archetype whose signature cards the opponent showed most, or null: fewer
 * than MIN_MATCHED matches, a tie for best, or no list for the format (Limited
 * never has one). `colors`, the colors the opponent showed, rules out
 * archetypes that can't hold them (a red card seen: not Golgari).
 */
export function classifyOpponent(seen: readonly string[], format: Format | undefined, index: ArchetypeIndex | undefined, colors: readonly ManaColor[] = []): Archetype | null {
  if (!format || format === 'Limited' || !index) return null
  const list = index.formats[format]
  if (!list?.length || !seen.length) return null
  const shown = new Set(seen.map(key))
  let best: Archetype | null = null
  let bestScore = 0
  let tied = false
  for (const a of list) {
    if (a.colors.length && !colors.every((c) => a.colors.includes(c))) continue
    const score = new Set(a.cards.map(key).filter((c) => shown.has(c))).size
    if (score > bestScore) { best = a; bestScore = score; tied = false }
    else if (score === bestScore && score > 0) tied = true
  }
  return bestScore >= MIN_MATCHED && !tied ? best : null
}

/**
 * Games with `opponentArchetype` set to the archetype name (and
 * `opponentDeckType` to its generic type) where the cards
 * shown match one. A Bo3 match is judged on every card its games showed, so
 * its games agree. Games that don't match keep their label and their object.
 */
export function labelOpponents(games: MatchResult[], index: ArchetypeIndex | undefined, formatOf: (g: MatchResult) => Format | undefined): MatchResult[] {
  if (!index) return games
  const seenByMatch = new Map<string, string[]>()
  const colorsByMatch = new Map<string, Set<ManaColor>>()
  for (const g of games) if (g.opponentCards?.length) {
    const k = g.matchId ?? g.id
    seenByMatch.set(k, [...(seenByMatch.get(k) ?? []), ...g.opponentCards])
    colorsByMatch.set(k, new Set([...(colorsByMatch.get(k) ?? []), ...g.opponentColors]))
  }
  if (!seenByMatch.size) return games
  const byMatch = new Map<string, Archetype | null>()
  return games.map((g) => {
    const k = g.matchId ?? g.id
    const seen = seenByMatch.get(k)
    if (!seen) return g
    if (!byMatch.has(k)) byMatch.set(k, classifyOpponent(seen, formatOf(g), index, [...(colorsByMatch.get(k) ?? [])]))
    const a = byMatch.get(k)
    return a ? { ...g, opponentArchetype: a.name, opponentDeckType: deckTypeName(a.colors, a.style) } : g
  })
}
