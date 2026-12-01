import type { CardEntry, Deck } from './models'

/**
 * Arena's import format (port of deck_export.dart):
 *
 *     Deck
 *     4 Card Name
 *
 *     Sideboard
 *     2 Card Name
 *
 * Names only; Arena accepts them without set codes. Brawl puts the commander first.
 */
export function arenaDeckText(deck: Pick<Deck, 'cards' | 'sideboard' | 'format'>, commander?: string): string {
  const lines = (cards: CardEntry[] = []) =>
    cards.filter((c) => c.count > 0 && c.name.trim() && !c.name.startsWith('Unknown card #')).map((c) => `${c.count} ${c.name.trim()}`).join('\n')
  const main = lines(commander ? deck.cards.filter((c) => c.name !== commander) : deck.cards)
  const side = lines(deck.sideboard)
  const out = [...(commander ? ['Commander', `1 ${commander}`, ''] : []), 'Deck', ...(main ? [main] : [])]
  if (side) out.push('', 'Sideboard', side)
  return out.join('\n')
}

/** Letters, digits, spaces and dashes, then ".txt". */
export function deckFileName(name: string): string {
  const clean = name.replace(/[^A-Za-z0-9 -]/g, '').trim()
  return `${clean || 'deck'}.txt`
}
