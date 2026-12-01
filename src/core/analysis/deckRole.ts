import type { Deck } from '../models'

/** A deck's job (Level One, "Aggro/Control/Midrange Decks", "Role Assignment"). */
export type DeckRole = 'aggro' | 'midrange' | 'control'

/**
 * Reads a deck's role from its list: aggro is cheap and creature-heavy,
 * control is light on creatures and heavy on instants and sorceries, midrange
 * is everything between. A rough guide: roles can switch within a game.
 */
export function deckRole(deck: Pick<Deck, 'cards'>): DeckRole {
  const spells = deck.cards.filter((c) => c.type !== 'land')
  const n = spells.reduce((k, c) => k + c.count, 0)
  if (!n) return 'midrange'
  const creatures = spells.filter((c) => c.type === 'creature').reduce((k, c) => k + c.count, 0) / n
  const instantsSorceries = spells.filter((c) => c.kind === 'instant' || c.kind === 'sorcery').reduce((k, c) => k + c.count, 0) / n
  const mv = spells.reduce((k, c) => k + (c.manaValue ?? 0) * c.count, 0) / n
  if (mv <= 2.6 && creatures >= 0.5) return 'aggro'
  if (creatures <= 0.3 || instantsSorceries >= 0.5) return 'control'
  return 'midrange'
}
