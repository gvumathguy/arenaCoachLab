import { brawlVariantOf } from '../log/eventFormat'
import { BRAWL_VARIANTS, type BrawlVariant, type Commander, type Deck, type MatchResult } from '../models'
import { sortColors } from '../mana'
import { deckSize, gameFormat } from '../stats'

/**
 * Brawl from the player's own decks and games: commanders (the live app's brawl_stats.dart
 * `commanderStats`), Brawl decks and each game's variant. Pure.
 */

export { deckSize }

/** A deck's commander card (Arena's command zone), when the log gave one. */
export const commanderOf = (d: Pick<Deck, 'cards'>) => d.cards.find((c) => c.commander)

/** Decks that are Brawl decks: built for it, or played in it. In the order given. */
export function brawlDecks(decks: readonly Deck[], games: readonly MatchResult[]): Deck[] {
  const byId = new Map(decks.map((d) => [d.id, d]))
  const played = new Set(games.filter((g) => gameFormat(g, (id) => byId.get(id)) === 'Brawl').map((g) => g.deckId))
  return decks.filter((d) => d.format === 'Brawl' || played.has(d.id))
}

/** `Atraxa, Grand Unifier` → `cmd-atraxa-grand-unifier`: stable, and safe in a URL. */
const commanderId = (name: string) => `cmd-${name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`

/**
 * One commander per commander among the Brawl decks, most played first (then by name). A
 * deck's commander is its commander card (Arena's command zone); a list without one (an
 * old-app import) goes by the commander its games name most. Decks sharing a commander are
 * one commander. A Brawl deck with neither makes none: it is still in `brawlDecks`.
 */
export function buildCommanders(decks: readonly Deck[], games: readonly MatchResult[]): Commander[] {
  const gamesOf = new Map<string, MatchResult[]>()
  for (const g of games) gamesOf.set(g.deckId, [...(gamesOf.get(g.deckId) ?? []), g])
  const played = (d: Deck) => gamesOf.get(d.id)?.length ?? 0
  const named = (d: Deck) => {
    const n = new Map<string, number>()
    for (const g of gamesOf.get(d.id) ?? []) if (g.commander) n.set(g.commander, (n.get(g.commander) ?? 0) + 1)
    return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0]
  }
  const by = new Map<string, Deck[]>()
  for (const d of brawlDecks(decks, games)) {
    const name = commanderOf(d)?.name ?? named(d)
    if (name) by.set(name, [...(by.get(name) ?? []), d])
  }
  const n = (ds: Deck[]) => ds.reduce((sum, d) => sum + played(d), 0)
  return [...by.entries()]
    .sort(([a, x], [b, y]) => n(y) - n(x) || a.localeCompare(b))
    .map(([name, ds]) => {
      const ranked = [...ds].sort((a, b) => played(b) - played(a))
      // The commander's own colors (its color identity leads the deck); without the card, the deck's.
      const colors = sortColors(ranked.map(commanderOf).find((c) => c)?.colors ?? ranked[0].colors)
      return { id: commanderId(name), name, colors, deckId: ranked[0].id, deckIds: ranked.map((d) => d.id) }
    })
}

/** A commander's games: those of its decks. */
export function gamesOfCommander(c: Pick<Commander, 'deckId' | 'deckIds'>, games: readonly MatchResult[]): MatchResult[] {
  const ids = c.deckIds ?? [c.deckId]
  return games.filter((g) => ids.includes(g.deckId))
}

/** A Brawl game's variant: what the import kept, else from its event and the deck's size. */
export function gameVariant(g: Pick<MatchResult, 'brawlVariant' | 'eventId'>, deck?: Pick<Deck, 'cards'>): BrawlVariant {
  return g.brawlVariant ?? brawlVariantOf(g.eventId, { deckSize: deck ? deckSize(deck) : undefined })
}

/** The variants among `games`, in display order. */
export function variantsPlayed(games: readonly MatchResult[], deckOf: (id: string) => Pick<Deck, 'cards'> | undefined): BrawlVariant[] {
  const seen = new Set(games.map((g) => gameVariant(g, deckOf(g.deckId))))
  return BRAWL_VARIANTS.filter((v) => seen.has(v))
}
