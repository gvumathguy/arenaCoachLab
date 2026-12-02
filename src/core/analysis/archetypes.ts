import { MANA_ORDER, type Format, type ManaColor, type MatchResult } from '../models'
import { deckTypeName, type DeckStyle } from '../deckType'
import { inferStyle, type CardFacts } from './playStyle'

/** A deck archetype as MTGTop8 names it, with nonland cards found in at least half of its recent lists. */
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

/** Signature cards needed before one off-color card is overlooked (a splash, a hybrid card, a stolen card), and before the colors shown break a tie. */
export const MIN_MATCHED_OFF_COLOR = 3

/**
 * A tie goes to the archetype that is exactly the colors shown only when each
 * other tied archetype had at most this chance of showing nothing but cards
 * the two share (so no card of its extra color). Three-color decks list most
 * of a two-color deck's staples: without this, three of a deck's own
 * signature cards gave another deck's name 3% of the time on the bundled
 * lists (0.3% with it).
 */
export const MAX_SHARED_ONLY_CHANCE = 0.05

/**
 * The deck is named after this card ("Arclight Phoenix"; "Creativity" for
 * Indomitable Creativity): seeing it alone names the deck. The whole card
 * name counts, not a part of it: "Niv-Mizzet, Supreme" doesn't name
 * "Niv-Mizzet Reborn".
 */
function namesake(card: string, archetype: string): boolean {
  const name = archetype.toLowerCase()
  return (card.length >= 5 && name.includes(card)) || (name.length >= 5 && card.includes(name))
}

/**
 * The archetype whose signature cards the opponent showed most, or null: fewer
 * than MIN_MATCHED matches (one is enough when it is the card the deck is
 * named after), a tie for best, or no list for the format (Limited never has
 * one). `colors`, the colors the opponent showed, rules out archetypes that
 * can't hold them (a red card seen: not Golgari); with `cardOf` (card facts by
 * name), one color that a single card shown has is overlooked when
 * MIN_MATCHED_OFF_COLOR signature cards were seen (a card the list doesn't
 * know counts against it too). A tie goes to the archetype that holds every
 * color, then the one named after a card shown, then, from
 * MIN_MATCHED_OFF_COLOR matches up, the one that is exactly the colors shown,
 * unless another tied archetype shares so much of its list that it could well
 * have shown only those cards (MAX_SHARED_ONLY_CHANCE): staples several
 * archetypes share never name a deck.
 */
export function classifyOpponent(seen: readonly string[], format: Format | undefined, index: ArchetypeIndex | undefined, colors: readonly ManaColor[] = [], cardOf?: (name: string) => CardFacts | undefined): Archetype | null {
  if (!format || format === 'Limited' || !index) return null
  const list = index.formats[format]
  if (!list?.length || !seen.length) return null
  const shown = new Set(seen.map(key))
  let best: { a: Archetype; rank: number[]; exact: boolean }[] = []
  for (const a of list) {
    const off = a.colors.length ? colors.filter((c) => !a.colors.includes(c)) : []
    const matched = [...new Set(a.cards.map(key).filter((c) => shown.has(c)))]
    const named = matched.some((c) => namesake(c, a.name))
    if (matched.length < (off.length ? MIN_MATCHED_OFF_COLOR : named ? 1 : MIN_MATCHED)) continue
    if (off.length) {
      if (off.length > 1 || !cardOf) continue
      const strays = [...shown].filter((c) => { const f = cardOf(c); return !f?.colors || f.colors.some((x) => off.includes(x)) })
      if (strays.length > 1) continue
    }
    const exact = a.colors.length === colors.length && !off.length
    // Compared in order: cards matched, then the tie-breakers.
    const rank = [matched.length, off.length ? 0 : 1, named ? 1 : 0]
    const d = best.length ? cmp(rank, best[0].rank) : 1
    if (d > 0) best = [{ a, rank, exact }]
    else if (d === 0) best.push({ a, rank, exact })
  }
  if (best.length < 2) return best[0]?.a ?? null
  // Still tied: the one archetype that is exactly the colors shown, when the others would have shown theirs by now.
  const matched = best[0].rank[0]
  const exact = best.filter((b) => b.exact)
  if (matched < MIN_MATCHED_OFF_COLOR || exact.length !== 1) return null
  const own = new Set(exact[0].a.cards.map(key))
  return best.every((b) => b.exact || sharedOnlyChance(b.a, own, matched) <= MAX_SHARED_ONLY_CHANCE) ? exact[0].a : null
}

/**
 * How likely a deck of archetype `a` shows `n` signature cards that are all on
 * another archetype's list (`other`) too, taking them as drawn evenly from
 * `a`'s list. High when the two share most of their cards: then the shared
 * ones say little about which deck it is.
 */
function sharedOnlyChance(a: Archetype, other: ReadonlySet<string>, n: number): number {
  const cards = [...new Set(a.cards.map(key))]
  const shared = cards.filter((c) => other.has(c)).length
  let p = 1
  for (let i = 0; i < n; i++) p *= Math.max(shared - i, 0) / Math.max(cards.length - i, 1)
  return p
}
const cmp = (x: number[], y: number[]) => x.reduce((d, v, i) => d || v - y[i], 0)

/**
 * Games with the opponent's deck labelled from the cards shown: where they
 * match an archetype, `opponentArchetype` is its name and `opponentDeckType`
 * its generic type; where they don't (and the game has no label yet),
 * `opponentDeckType` alone is the colors plus the style the cards point to
 * (`inferStyle`, needs `cardOf`). A Bo3 match is judged on every card its
 * games showed, so its games agree. Other games (no cards kept, too few to
 * say, Limited and Brawl decks, which aren't built like constructed ones)
 * keep their label and their object.
 */
export function labelOpponents(games: MatchResult[], index: ArchetypeIndex | undefined, formatOf: (g: MatchResult) => Format | undefined, cardOf?: (name: string) => CardFacts | undefined): MatchResult[] {
  if (!index) return games
  const seenByMatch = new Map<string, string[]>()
  const colorsByMatch = new Map<string, Set<ManaColor>>()
  for (const g of games) if (g.opponentCards?.length) {
    const k = g.matchId ?? g.id
    seenByMatch.set(k, [...(seenByMatch.get(k) ?? []), ...g.opponentCards])
    colorsByMatch.set(k, new Set([...(colorsByMatch.get(k) ?? []), ...g.opponentColors]))
  }
  if (!seenByMatch.size) return games
  const byMatch = new Map<string, Pick<MatchResult, 'opponentArchetype' | 'opponentDeckType'> | null>()
  return games.map((g) => {
    const k = g.matchId ?? g.id
    const seen = seenByMatch.get(k)
    if (!seen) return g
    if (!byMatch.has(k)) {
      const format = formatOf(g)
      const colors = MANA_ORDER.filter((c) => colorsByMatch.get(k)?.has(c))
      const a = classifyOpponent(seen, format, index, colors, cardOf)
      const style = !a && cardOf && format !== 'Limited' && format !== 'Brawl' && colors.length ? inferStyle(seen, cardOf) : null
      byMatch.set(k, a ? { opponentArchetype: a.name, opponentDeckType: deckTypeName(a.colors, a.style) } : style ? { opponentDeckType: deckTypeName(colors, style) } : null)
    }
    const label = byMatch.get(k)
    return label && (label.opponentArchetype || !g.opponentArchetype) ? { ...g, ...label } : g
  })
}
