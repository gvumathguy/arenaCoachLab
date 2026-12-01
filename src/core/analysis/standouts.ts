import type { CardEntry, Deck, MatchResult } from '../models'

export interface Standout {
  card: CardEntry
  /** "61% when drawn · 18 games", or "4 copies" for a staple. */
  why: string
}

/**
 * A deck's standout cards (2–4): the spells you win with most when you draw
 * them (at least `minGames` games drawn, ranked with a small-sample correction,
 * and above the deck's own win rate), then its staples (most copies, then the
 * costlier card) to fill. Only cards with an Arena id (they have art to trace).
 */
export function standoutCards(deck: Deck, games: readonly MatchResult[], n = 3, minGames = 4): Standout[] {
  const spells = deck.cards.filter((c) => c.grpId != null && c.type !== 'land')
  const overall = games.length ? games.filter((g) => g.won).length / games.length : 0.5
  const scored = spells
    .map((card) => {
      const drawn = games.filter((g) => g.drawn?.includes(card.name))
      const wins = drawn.filter((g) => g.won).length
      return { card, games: drawn.length, rate: drawn.length ? wins / drawn.length : 0, score: (wins + 1) / (drawn.length + 2) }
    })
    .filter((x) => x.games >= minGames && x.rate > overall)
    .sort((a, b) => b.score - a.score)
  const out: Standout[] = scored.slice(0, n).map((x) => ({ card: x.card, why: `${Math.round(x.rate * 100)}% when drawn · ${x.games} games` }))
  const staples = [...spells].sort((a, b) => b.count - a.count || (b.manaValue ?? 0) - (a.manaValue ?? 0) || a.name.localeCompare(b.name))
  for (const card of staples) {
    if (out.length >= n) break
    if (!out.some((o) => o.card.name === card.name)) out.push({ card, why: `${card.count} ${card.count === 1 ? 'copy' : 'copies'}` })
  }
  return out
}
