import { useMemo } from 'react'
import { deckCardStats, type DeckCardStat, type DeckStats } from '../../core/analysis/deckCards'
import { deckStrategy, type DeckStrategy } from '../../core/analysis/deckStrategy'
import { cardTips, deckSwaps, dismissedSwaps, pickIdea, swapKey, visibleSwaps, type CardTip, type DeckSwap, type ShownSwap } from '../../core/analysis/deckSwaps'
import type { CardEntry, Deck, MatchResult } from '../../core/models'
import { useCards, useDeckPrefs, useServices } from '../../core/services/appServices'
import type { CardService } from '../../core/services/cardService'

/**
 * A list entry's card name: the deck's own cards first (they carry their Arena id), then the card
 * list; an id neither knows (the card list may still be loading) reads `Card #id`.
 */
export function listNameOf(deck: Pick<Deck, 'cards' | 'sideboard'>, cards: CardService) {
  const own = new Map([...deck.cards, ...(deck.sideboard ?? [])].filter((c) => c.grpId != null).map((c) => [c.grpId!, c.name]))
  return (id: number | string): string => {
    if (typeof id === 'string') return id
    return own.get(id) ?? cards.byId(id)?.name ?? `Card #${id}`
  }
}

export interface DeckAdvice {
  /** The deck's card numbers over its decided games with card detail. */
  stats: DeckStats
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
  // `version`: the card list loaded (names and type lines arrive with it).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stats = useMemo(() => deckCardStats(games, listNameOf(deck, cards)), [games, deck, cards, version])
  const plan = useMemo(() => {
    const info = (c: CardEntry) => (c.grpId != null ? cards.byId(c.grpId) : undefined) ?? cards.byName(c.name)
    // "Cast in half the games" is counted over the games that recorded casts.
    return deckStrategy(deck, { stats: stats.cards, games: stats.castKnown, keep: prefs.keep, typeLine: (c) => info(c)?.typeLine, manaValue: (c) => info(c)?.manaValue })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deck, stats, prefs.keep, cards, version])
  // The other decks' numbers, worked out once per change (not once per swap).
  const others = useMemo(
    () => allDecks.filter((d) => d.id !== deck.id && d.format === deck.format && !d.hidden).map((d) => ({ deck: d, stats: deckCardStats(allGames.filter((g) => g.deckId === d.id), listNameOf(d, cards)) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allDecks, allGames, deck.id, deck.format, cards, version],
  )
  const swaps = useMemo(() => deckSwaps(deck, stats, plan, others), [deck, stats, plan, others])
  const tips = useMemo(() => cardTips(deck, stats, plan), [deck, stats, plan])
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
