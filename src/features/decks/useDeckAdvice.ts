import { useMemo } from 'react'
import { deckCardStats, type DeckCardStat } from '../../core/analysis/deckCards'
import { deckStrategy, type DeckStrategy } from '../../core/analysis/deckStrategy'
import { cardTips, deckSwaps, dismissedSwaps, pickIdea, swapKey, visibleSwaps, type CardTip, type DeckSwap, type ShownSwap } from '../../core/analysis/deckSwaps'
import type { CardEntry, Deck, MatchResult } from '../../core/models'
import { useCards, useDeckPrefs, useServices } from '../../core/services/appServices'

export interface DeckAdvice {
  /** Games with card detail, and each card's numbers in them. */
  stats: { games: number; cards: DeckCardStat[] }
  byCard: Map<string, DeckCardStat>
  plan: DeckStrategy
  tips: CardTip[]
  /** Every swap the deck could make, and the ones showing now. */
  swaps: DeckSwap[]
  shown: ShownSwap[]
  dismissed: { cut: string; add?: string }[]
  setKeep(card: string, on: boolean): void
  dismiss(cut: string, add?: string): void
  restore(cut: string, add?: string): void
  use(swap: DeckSwap, name: string): void
}

/**
 * A deck's card numbers, plan, tips and swaps from `games` (the page's filtered games), with the
 * player's kept cards and dismissed swaps. `allGames` and `allDecks`: where swap ideas come from
 * (the player's other decks of the same format, under the same filter).
 */
export function useDeckAdvice(deck: Deck, games: readonly MatchResult[], allGames: readonly MatchResult[], allDecks: readonly Deck[]): DeckAdvice {
  const cards = useCards()
  const version = cards.version()
  const prefs = useDeckPrefs(deck.id)
  const { deckPrefs } = useServices()
  const stats = useMemo(() => deckCardStats(games), [games])
  const plan = useMemo(() => {
    const info = (c: CardEntry) => (c.grpId != null ? cards.byId(c.grpId) : undefined) ?? cards.byName(c.name)
    return deckStrategy(deck, { stats: stats.cards, games: stats.games, keep: prefs.keep, typeLine: (c) => info(c)?.typeLine, manaValue: (c) => info(c)?.manaValue })
    // `version`: the card list loaded (type lines arrive with it).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deck, stats, prefs.keep, cards, version])
  const others = useMemo(
    () => allDecks.filter((d) => d.id !== deck.id && d.format === deck.format && !d.hidden).map((d) => ({ deck: d, games: allGames.filter((g) => g.deckId === d.id) })),
    [allDecks, allGames, deck.id, deck.format],
  )
  const swaps = useMemo(() => deckSwaps(deck, games, plan, others), [deck, games, plan, others])
  const tips = useMemo(() => cardTips(deck, games, plan), [deck, games, plan])
  const out = useMemo(() => new Set(prefs.dismissed), [prefs.dismissed])
  return {
    stats,
    byCard: useMemo(() => new Map(stats.cards.map((c) => [c.card, c])), [stats]),
    plan, tips, swaps,
    shown: visibleSwaps(swaps, out),
    dismissed: dismissedSwaps(swaps, out),
    setKeep: (card, on) => deckPrefs.setKeep(deck.id, card, on),
    dismiss: (cut, add) => deckPrefs.setDismissed(deck.id, [...out, swapKey(cut, add)]),
    restore: (cut, add) => deckPrefs.setDismissed(deck.id, [...out].filter((k) => k !== swapKey(cut, add))),
    use: (swap, name) => deckPrefs.setDismissed(deck.id, pickIdea(swap, name, out)),
  }
}
