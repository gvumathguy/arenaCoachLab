// A play style guessed from the cards an opponent showed, for decks no
// archetype list names. Only what the bundled card list knows is used: type
// lines and mana values (no rules text, so Ramp and Combo are never guessed).
import type { DeckStyle } from '../deckType'
import type { ManaColor } from '../models'

/** What labelling an opponent needs to know about a card (the bundled list has it). */
export interface CardFacts { typeLine?: string; manaValue?: number; colors?: readonly ManaColor[] }

/** Distinct known nonland cards needed before a style is named; below this the deck stays colors only. */
export const MIN_STYLE_CARDS = 4

const front = (c: CardFacts) => (c.typeLine ?? '').split(' // ')[0]
const avg = (cs: CardFacts[]) => (cs.length ? cs.reduce((s, c) => s + Math.min(c.manaValue ?? 0, 8), 0) / cs.length : 0)

/**
 * The style the cards point to, or null when fewer than MIN_STYLE_CARDS are known:
 * - half or more are creatures: Aggro when they average under 2.5 mana, else Midrange;
 * - 30–50% creatures: Midrange, unless everything averages 2 mana or less: then
 *   Tempo when most of the other cards are instants, else Aggro;
 * - fewer creatures: Control, or Aggro (burn) when everything averages under 2 mana.
 */
export function inferStyle(seen: readonly string[], cardOf: (name: string) => CardFacts | undefined): DeckStyle | null {
  const known = [...new Set(seen.map((n) => n.trim().toLowerCase()))]
    .map((n) => cardOf(n))
    .filter((c): c is CardFacts => !!c?.typeLine && !/\bLand\b/.test(front(c)))
  if (known.length < MIN_STYLE_CARDS) return null
  const creatures = known.filter((c) => /\bCreature\b/.test(front(c)))
  const others = known.filter((c) => !creatures.includes(c))
  const share = creatures.length / known.length
  const cheap = avg(known)
  if (share >= 0.5) return avg(creatures) < 2.5 ? 'Aggro' : 'Midrange'
  if (share >= 0.3) {
    if (cheap > 2) return 'Midrange'
    return others.filter((c) => /\bInstant\b/.test(front(c))).length * 2 >= others.length ? 'Tempo' : 'Aggro'
  }
  return cheap < 2 ? 'Aggro' : 'Control'
}
